import { z } from "zod";

const name = z.string().trim().min(1, "Business name is required").max(100);
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and single hyphens");

// A named zone carries the daylight-saving rules needed for local working hours.
const timeZone = z
  .string()
  .trim()
  .refine((value) => {
    if (!/^[A-Za-z]/.test(value)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid IANA time zone, such as Asia/Kolkata");

export const businessParams = z.object({ slug });

export const createBusinessSchema = z.strictObject({ name, slug, timeZone });

// Reject attempts to change the booking slug or supply another owner's ID.
export const updateBusinessSchema = z
  .strictObject({
    name: name.optional(),
    timeZone: timeZone.optional(),
  })
  .refine(
    (input) => input.name !== undefined || input.timeZone !== undefined,
    "Provide a name or timeZone to update",
  );

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;
