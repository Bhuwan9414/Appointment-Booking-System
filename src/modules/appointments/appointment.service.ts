import { Temporal } from "@js-temporal/polyfill";
import { prisma } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { getDailyAvailability } from "../availability/public-availability.service.js";
import { getBusiness } from "../businesses/business.service.js";
import type { CreateAppointmentInput, UpdateStatusInput } from "./appointment.schema.js";

// The public confirmation contains no contact details or retry key.
const confirmationFields = {
  id: true,
  serviceId: true,
  startsAt: true,
  endsAt: true,
  status: true,
} as const;

export async function createAppointment(slug: string, input: CreateAppointmentInput) {
  const { serviceId, startsAt, idempotencyKey, customerName, customerEmail, customerPhone } = input;

  return prisma.$transaction(async (tx) => {
    // Working-hours edits and closures also lock this row. Other businesses can book in parallel.
    const [business] = await tx.$queryRaw<{ id: string; timeZone: string }[]>`
      SELECT id, time_zone AS "timeZone" FROM businesses WHERE slug = ${slug} FOR UPDATE
    `;
    if (!business) throw new AppError(404, "Business not found");
    const businessId = business.id;

    // Check retries first. The customer's own booking now occupies their chosen slot.
    const existing = await tx.appointment.findUnique({
      where: { businessId_idempotencyKey: { businessId, idempotencyKey } },
      select: {
        ...confirmationFields,
        customerName: true,
        customerEmail: true,
        customerPhone: true,
      },
    });
    if (existing) {
      const sameRequest =
        existing.serviceId === serviceId &&
        existing.startsAt.getTime() === startsAt.getTime() &&
        existing.customerName === customerName &&
        existing.customerEmail === customerEmail &&
        existing.customerPhone === (customerPhone ?? null);
      if (!sameRequest)
        throw new AppError(409, "This request key already belongs to a different booking");
      const { id, endsAt, status } = existing;
      return { created: false, appointment: { id, serviceId, startsAt, endsAt, status } };
    }

    // Keep the duration and active flag stable until we finish saving.
    await tx.$queryRaw`
      SELECT id FROM services WHERE id = ${serviceId}::uuid AND business_id = ${businessId}::uuid FOR SHARE
    `;
    const localDate = Temporal.Instant.fromEpochMilliseconds(startsAt.getTime())
      .toZonedDateTimeISO(business.timeZone)
      .toPlainDate()
      .toString();
    const { starts, durationMinutes } = await getDailyAvailability(tx, slug, serviceId, localDate);
    const slot = starts.find((start) => start.epochMilliseconds === startsAt.getTime());
    if (!slot) throw new AppError(409, "This time is no longer available");

    const endsAt = new Date(slot.add({ minutes: durationMinutes }).epochMilliseconds);

    // PostgreSQL's exclusion constraint is the final overlap check. skipDuplicates
    // uses ON CONFLICT DO NOTHING, so a conflicting insert returns an empty list.
    const [appointment] = await tx.appointment.createManyAndReturn({
      data: [
        {
          businessId,
          serviceId,
          startsAt,
          endsAt,
          customerName,
          customerEmail,
          customerPhone: customerPhone ?? null,
          idempotencyKey,
        },
      ],
      select: confirmationFields,
      skipDuplicates: true,
    });
    if (!appointment) throw new AppError(409, "This time is no longer available");
    return { created: true, appointment };
  });
}

export async function recordOutcome(
  ownerId: string,
  appointmentId: string,
  status: UpdateStatusInput["status"],
) {
  const business = await getBusiness(ownerId);
  const where = { id: appointmentId, businessId: business.id };
  const now = new Date();

  // A late customer can still arrive during their slot. Check the status and time
  // in the write itself so a concurrent closure cannot be overwritten.
  const [appointment] = await prisma.appointment.updateManyAndReturn({
    where: { ...where, status: "CONFIRMED", endsAt: { lte: now } },
    data: status === "NO_SHOW" ? { status, noShowAt: now } : { status, completedAt: now },
    select: { id: true, status: true, noShowAt: true, completedAt: true },
  });

  if (appointment) return appointment;
  const existing = await prisma.appointment.findFirst({ where, select: { status: true } });
  if (!existing) throw new AppError(404, "Appointment not found");
  if (existing.status !== "CONFIRMED")
    throw new AppError(409, "This appointment already has an outcome");
  throw new AppError(409, "Wait until the appointment has ended");
}
