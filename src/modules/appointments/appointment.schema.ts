import { z } from "zod";

export const createAppointmentSchema = z.strictObject({
  serviceId: z.uuid().toLowerCase(),
  // Copy the full timestamp from availability, including its offset.
  startsAt: z.iso.datetime({ offset: true, precision: 0 }).transform((value) => new Date(value)),
  customerName: z.string().trim().min(1).max(100),
  customerEmail: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  customerPhone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\+?[\d ().-]+$/)
    .refine(
      (phone) => /^\d{7,15}$/.test(phone.replace(/\D/g, "")),
      "Enter a phone number with 7 to 15 digits",
    )
    .optional(),
  idempotencyKey: z.uuid().toLowerCase(),
});
export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const appointmentParams = z.object({ appointmentId: z.uuid() });
export const updateStatusSchema = z.strictObject({ status: z.enum(["NO_SHOW", "COMPLETED"]) });
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
