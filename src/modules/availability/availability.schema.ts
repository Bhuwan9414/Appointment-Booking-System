import { z } from "zod";
import { toMinutes } from "../../utils/time.js";

export const availabilityParams = z.object({
  slug: z
    .string()
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
export const availabilityQuery = z.strictObject({
  serviceId: z.uuid(),
  date: z.iso.date().refine((date) => !date.startsWith("0000-"), "Enter a valid calendar year"),
});

const openingTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, such as 09:00");

// "24:00" is allowed for closing, meaning the business stays open until midnight.
const closingTime = z
  .string()
  .regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, "Use 24-hour time, such as 18:00");

// Each weekday has one opening block. A block must end on the same day or at midnight.
const workingDay = z
  .strictObject({
    weekday: z.int().min(0).max(6), // 0 = Sunday ... 6 = Saturday
    opensAt: openingTime,
    closesAt: closingTime,
  })
  .refine((day) => toMinutes(day.opensAt) < toMinutes(day.closesAt), {
    message: "Closing time must be after opening time",
    path: ["closesAt"],
  });

// A weekday that is left out is closed. An empty array closes the whole week.
export const workingHoursSchema = z.strictObject({
  workingHours: z
    .array(workingDay)
    .refine(
      (days) => new Set(days.map((day) => day.weekday)).size === days.length,
      "Each weekday can appear only once",
    ),
});

// Accept a local calendar date. The service checks whether it is in the past for this business.
export const reviewTimeOffSchema = z.strictObject({
  date: z.iso.date("Use a date such as 2027-01-26"),
});

export const createTimeOffSchema = reviewTimeOffSchema.extend({
  reason: z.string().trim().min(1).max(200).optional(),
  cancelAppointmentIds: z
    .array(z.uuid().toLowerCase())
    .default([])
    .refine((ids) => new Set(ids).size === ids.length, "Select each appointment only once"),
});

export const timeOffParams = z.object({ timeOffId: z.uuid() });

export type WorkingHoursInput = z.infer<typeof workingHoursSchema>;
export type CreateTimeOffInput = z.infer<typeof createTimeOffSchema>;
