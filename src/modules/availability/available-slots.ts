interface Schedule {
  opensAtMinutes: number;
  closesAtMinutes: number;
  durationMinutes: number;
  intervalMinutes: number;
  appointments: { start: number; end: number }[];
}

/** Use minutes from the same starting point for working hours, bookings and returned starts. */
export function calculateAvailableSlots(schedule: Schedule): number[] {
  const { opensAtMinutes, closesAtMinutes, durationMinutes, intervalMinutes, appointments } =
    schedule;
  if (!Number.isInteger(intervalMinutes) || intervalMinutes <= 0) {
    throw new RangeError("The start interval must be a positive whole number of minutes");
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    throw new RangeError("The service duration must be a positive whole number of minutes");
  }

  // A 45-minute haircut can start at 17:15 and finish exactly at 18:00.
  const lastStart = closesAtMinutes - durationMinutes;
  const slots: number[] = [];

  // The interval controls how often we try a start. The duration tells us when it ends.
  for (let start = opensAtMinutes; start <= lastStart; start += intervalMinutes) {
    const end = start + durationMinutes;

    // Check the whole service. Finishing exactly when another booking starts is allowed.
    const overlaps = appointments.some((booking) => start < booking.end && end > booking.start);
    if (!overlaps) slots.push(start);
  }

  return slots;
  
}
