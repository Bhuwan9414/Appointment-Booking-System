import { Temporal } from "@js-temporal/polyfill";
import { prisma } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { calculateAvailableSlots } from "./available-slots.js";
import type { Prisma } from "../../generated/prisma/client.js";

const START_INTERVAL_MINUTES = 15;
const MINUTE_MS = 60_000;

/** Resolve the salon's wall clock before doing arithmetic on elapsed minutes. */
function workingBoundary(
  day: Temporal.PlainDate,
  minutes: number,
  timeZone: string,
  closing: boolean,
) {
  // Adding 1440 here means next local midnight, even on a 23- or 25-hour day.
  const local = day.toPlainDateTime().add({ minutes });
  const time = local.toZonedDateTime(timeZone, { disambiguation: "compatible" });

  // If clocks skip this boundary, use the first real instant after the jump.
  if (!time.toPlainDateTime().equals(local)) {
    return time.getTimeZoneTransition("previous") ?? time;
  }
  // When the clock repeats, open at the first occurrence and close at the second.
  return closing ? local.toZonedDateTime(timeZone, { disambiguation: "later" }) : time;
}

export async function getAvailableSlots(slug: string, serviceId: string, date: string) {
  const { timeZone, starts } = await getDailyAvailability(prisma, slug, serviceId, date);
  const slots = starts.map((start) =>
    start.toString({ timeZoneName: "never", smallestUnit: "second" }),
  );
  return { date, timeZone, slots };
}

// Use the same rules when displaying slots and when rechecking them inside a booking transaction.
export async function getDailyAvailability(
  db: Prisma.TransactionClient,
  slug: string,
  serviceId: string,
  date: string,
) {
  const day = Temporal.PlainDate.from(date);
  // Prisma represents a date-only column at UTC midnight. It is just a calendar label.
  const calendarDate = new Date(date);
  const service = await db.service.findFirst({
    where: { id: serviceId, isActive: true, business: { slug } },
    select: {
      durationMinutes: true,
      business: {
        select: {
          id: true,
          timeZone: true,
          // Temporal uses 7 for Sunday. Our working-hours table uses 0.
          workingHours: {
            where: { weekday: day.dayOfWeek % 7 },
            select: { opensAtMinutes: true, closesAtMinutes: true },
          },
          timeOff: { where: { date: calendarDate }, select: { id: true } },
        },
      },
    },
  });
  if (!service) throw new AppError(404, "Service not available for this business");

  const { business, durationMinutes } = service;
  const { timeZone } = business;
  const [hours] = business.workingHours;
  const empty = { timeZone, durationMinutes, starts: [] };
  if (!hours || business.timeOff.length > 0) return empty;

  const opening = workingBoundary(day, hours.opensAtMinutes, timeZone, false);
  const closing = workingBoundary(day, hours.closesAtMinutes, timeZone, true);
  if (closing.epochMilliseconds <= Date.now()) return empty;

  // Every service shares the same chair. Include bookings that started before opening.
  const bookings = await db.appointment.findMany({
    where: {
      businessId: business.id,
      status: { not: "CANCELLED" },
      startsAt: { lt: new Date(closing.epochMilliseconds) },
      endsAt: { gt: new Date(opening.epochMilliseconds) },
    },
    select: { startsAt: true, endsAt: true },
  });

  // Use opening as minute zero. Elapsed minutes keep repeated local hours distinct.
  const minutesFromOpening = (ms: number) => (ms - opening.epochMilliseconds) / MINUTE_MS;
  const minutes = calculateAvailableSlots({
    opensAtMinutes: 0,
    closesAtMinutes: minutesFromOpening(closing.epochMilliseconds),
    durationMinutes,
    intervalMinutes: START_INTERVAL_MINUTES,
    appointments: bookings.map((booking) => ({
      start: minutesFromOpening(booking.startsAt.getTime()),
      end: minutesFromOpening(booking.endsAt.getTime()),
    })),
  });

  // Filter after calculating so today's remaining starts stay aligned with opening.
  const now = minutesFromOpening(Date.now());
  const starts = minutes
    .filter((start) => start >= now)
    .map((start) => opening.add({ minutes: start }));
  return { timeZone, durationMinutes, starts };
}
