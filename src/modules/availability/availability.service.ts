import { prisma } from "../../config/db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import { todayIn, toMinutes, toTimeText } from "../../utils/time.js";
import { getBusiness } from "../businesses/business.service.js";
import type { CreateTimeOffInput, WorkingHoursInput } from "./availability.schema.js";

const timeOffFields = { id: true, date: true, reason: true } as const;

export async function getWorkingHours(ownerId: string) {
  const business = await getBusiness(ownerId);
  const days = await prisma.workingHours.findMany({
    where: { businessId: business.id },
    orderBy: { weekday: "asc" },
  });

  // Store times as minutes since local midnight and return them as HH:mm.
  return days.map((day) => ({
    weekday: day.weekday,
    opensAt: toTimeText(day.opensAtMinutes),
    closesAt: toTimeText(day.closesAtMinutes),
  }));
}

/** Replaces the whole weekly schedule. */
export async function setWorkingHours(ownerId: string, input: WorkingHoursInput) {
  const business = await getBusiness(ownerId);

  // Delete and insert together so a failed insert keeps the previous schedule.
  await prisma.$transaction(async (tx) => {
    // Lock the business row so saves for the same business run one at a time,
    // even when the business has no working-hours rows yet.
    await tx.$queryRaw`SELECT id FROM businesses WHERE id = ${business.id}::uuid FOR UPDATE`;
    await tx.workingHours.deleteMany({ where: { businessId: business.id } });
    await tx.workingHours.createMany({
      data: input.workingHours.map((day) => ({
        businessId: business.id,
        weekday: day.weekday,
        opensAtMinutes: toMinutes(day.opensAt),
        closesAtMinutes: toMinutes(day.closesAt),
      })),
    });
  });

  return getWorkingHours(ownerId);
}

export async function listTimeOff(ownerId: string) {
  const business = await getBusiness(ownerId);
  const days = await prisma.timeOff.findMany({
    where: { businessId: business.id },
    orderBy: { date: "asc" },
    select: timeOffFields,
  });
  return days.map(formatTimeOff);
}

// The preview and the write must agree on which bookings belong to the local date.
function confirmedOnDate(business: { id: string; timeZone: string }, date: string) {
  return Prisma.sql`
    business_id = ${business.id}::uuid AND status = 'CONFIRMED'
    AND (starts_at AT TIME ZONE ${business.timeZone})::date = ${date}::date
  `;
}

/** Let the owner identify earlier bookings that the business could not serve. */
export async function reviewTimeOff(ownerId: string, date: string) {
  const business = await getBusiness(ownerId);
  if (date !== todayIn(business.timeZone)) {
    throw new AppError(400, "Review is available only for today in the business time zone");
  }

  return prisma.$queryRaw<{ id: string; customerName: string; startsAt: Date; endsAt: Date }[]>`
    SELECT id, customer_name AS "customerName", starts_at AS "startsAt", ends_at AS "endsAt"
    FROM appointments
    WHERE ${confirmedOnDate(business, date)} AND starts_at <= now()
    ORDER BY starts_at
  `;
}

/** Close the day and cancel future bookings plus any earlier ones the owner selected. */
export async function createTimeOff(ownerId: string, input: CreateTimeOffInput) {
  const business = await getBusiness(ownerId);

  // Both are "YYYY-MM-DD", so comparing the text also compares the dates.
  if (input.date < todayIn(business.timeZone)) {
    throw new AppError(400, "Time off cannot be in the past");
  }

  try {
    // Save the day off and cancel affected appointments in the same transaction.
    return await prisma.$transaction(async (tx) => {
      // A closure and a new booking must see each other's committed changes.
      await tx.$queryRaw`SELECT id FROM businesses WHERE id = ${business.id}::uuid FOR UPDATE`;
      const timeOff = await tx.timeOff.create({
        data: {
          businessId: business.id,
          date: new Date(input.date), // a date-only text is read as midnight UTC
          reason: input.reason ?? null,
        },
        select: timeOffFields,
      });

      const day = confirmedOnDate(business, input.date);
      const cancelBookings = Prisma.sql`
        UPDATE appointments
        SET status = 'CANCELLED', cancellation_reason = 'BUSINESS_CLOSED',
            cancelled_at = now(), updated_at = now()
        WHERE ${day}
      `;
      const ids = input.cancelAppointmentIds;
      if (ids.length > 0) {
        // Recheck eligibility during the write. A stale selection rolls back the whole closure.
        const selectedIds = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
        const selected = await tx.$executeRaw`
          ${cancelBookings} AND starts_at <= now() AND id IN (${selectedIds})
        `;
        if (selected !== ids.length) {
          throw new AppError(409, "Review today's confirmed appointments and try again");
        }
      }

      const future = await tx.$executeRaw`${cancelBookings} AND starts_at > now()`;

      return { timeOff: formatTimeOff(timeOff), cancelledAppointments: future + ids.length };
    });
  } catch (error) {
    // P2002 = this business already has that date.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(409, "This date is already marked as time off");
    }
    throw error;
  }
}

/** Removes the exception so regular hours apply again. Cancelled appointments stay cancelled. */
export async function deleteTimeOff(ownerId: string, timeOffId: string) {
  const business = await getBusiness(ownerId);
  // Scope the delete to this business so an ID from another business returns the same 404.
  const { count } = await prisma.timeOff.deleteMany({
    where: { id: timeOffId, businessId: business.id },
  });
  if (count === 0) throw new AppError(404, "Time off not found");
}

function formatTimeOff(timeOff: { id: string; date: Date; reason: string | null }) {
  // Prisma represents the SQL DATE as a JavaScript Date. Send only its calendar date.
  return { ...timeOff, date: timeOff.date.toISOString().slice(0, 10) };
}
