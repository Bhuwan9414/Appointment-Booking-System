import { z } from "zod";

export const appointmentParams = z.object({ appointmentId: z.uuid() });
export const updateStatusSchema = z.strictObject({ status: z.enum(["NO_SHOW", "COMPLETED"]) });
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
