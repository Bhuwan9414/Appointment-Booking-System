import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { updateStatus } from "./appointment.controller.js";
import { updateStatusSchema } from "./appointment.schema.js";

export const appointmentRoutes = Router();

appointmentRoutes.patch(
  "/:appointmentId/status",
  requireAuth,
  validateBody(updateStatusSchema),
  updateStatus,
);
