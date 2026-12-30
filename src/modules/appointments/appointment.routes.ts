import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { book, updateStatus } from "./appointment.controller.js";
import { createAppointmentSchema, updateStatusSchema } from "./appointment.schema.js";

export const publicAppointmentRoutes = Router();
publicAppointmentRoutes.post("/:slug/appointments", validateBody(createAppointmentSchema), book);

export const appointmentRoutes = Router();

appointmentRoutes.patch(
  "/:appointmentId/status",
  requireAuth,
  validateBody(updateStatusSchema),
  updateStatus,
);
