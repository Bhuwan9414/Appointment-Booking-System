import { z } from "zod";

export const serviceParams = z.object({ serviceId: z.uuid() });

export const createServiceSchema = z.strictObject({
  name: z.string().trim().min(1, "Service name is required").max(100),
  durationMinutes: z.int32().positive("Duration must be at least one minute"),
});

export const updateServiceSchema = createServiceSchema
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field to update");

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
