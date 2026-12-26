import { calculateAvailableSlots } from "../../src/modules/availability/available-slots.js";
import { toMinutes } from "../../src/utils/time.js";

const haircut = {
  opensAtMinutes: toMinutes("09:00"),
  closesAtMinutes: toMinutes("18:00"),
  durationMinutes: 45,
  intervalMinutes: 15,
  appointments: [],
};

test("an empty salon offers every 15 minutes from 09:00 through 17:15", () => {
  const slots = calculateAvailableSlots(haircut);

  expect(slots).toHaveLength(34);
  expect(slots.slice(0, 3)).toEqual([540, 555, 570]);
  expect(slots.at(-1)).toBe(toMinutes("17:15"));
  expect(slots).not.toContain(toMinutes("17:30"));
});

test("a haircut can touch either end of the 11:00–11:30 booking but cannot overlap it", () => {
  const slots = calculateAvailableSlots({
    ...haircut,
    appointments: [{ start: toMinutes("11:00"), end: toMinutes("11:30") }],
  });

  // 10:15 finishes exactly at 11:00. The next possible start is 11:30.
  const aroundBooking = slots.filter(
    (start) => start >= toMinutes("10:15") && start <= toMinutes("11:30"),
  );
  expect(aroundBooking).toEqual([toMinutes("10:15"), toMinutes("11:30")]);
});

test("a 15-minute gap fits a beard trim but is too short for a haircut", () => {
  const morning = {
    ...haircut,
    opensAtMinutes: toMinutes("11:15"),
    closesAtMinutes: toMinutes("12:30"),
    appointments: [
      { start: toMinutes("11:15"), end: toMinutes("11:45") },
      { start: toMinutes("12:00"), end: toMinutes("12:30") },
    ],
  };
  expect(calculateAvailableSlots({ ...morning, durationMinutes: 15 })).toEqual([
    toMinutes("11:45"),
  ]);
  expect(calculateAvailableSlots({ ...morning, durationMinutes: 30 })).toEqual([]);
});

test("a service longer than the entire opening window has no starts", () => {
  expect(calculateAvailableSlots({ ...haircut, closesAtMinutes: toMinutes("09:30") })).toEqual([]);
});

test("the start interval and duration must both be positive whole minutes", () => {
  expect(() => calculateAvailableSlots({ ...haircut, intervalMinutes: 0 })).toThrow(RangeError);
  expect(() => calculateAvailableSlots({ ...haircut, durationMinutes: -1 })).toThrow(RangeError);
});
