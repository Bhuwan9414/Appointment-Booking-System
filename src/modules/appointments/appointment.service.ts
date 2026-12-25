import { prisma } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { getBusiness } from "../businesses/business.service.js";
import type { UpdateStatusInput } from "./appointment.schema.js";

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
