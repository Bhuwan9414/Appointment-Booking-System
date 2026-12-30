import { Router } from "express";
import {
  appointmentRoutes,
  publicAppointmentRoutes,
} from "../modules/appointments/appointment.routes.js";
import { authRoutes } from "../modules/auth/auth.routes.js";
import {
  availabilityRoutes,
  publicAvailabilityRoutes,
} from "../modules/availability/availability.routes.js";
import { businessRoutes, publicBusinessRoutes } from "../modules/businesses/business.routes.js";
import { serviceRoutes } from "../modules/services/service.routes.js";

/**
 * Every feature module's routes are connected here, so app.ts only mounts
 * this one router. Add one line per module as it is built.
 */
export const router = Router();

router.use("/auth", authRoutes);
router.use("/public/businesses", publicBusinessRoutes);
router.use("/public/businesses", publicAvailabilityRoutes);
router.use("/public/businesses", publicAppointmentRoutes);
router.use("/businesses", businessRoutes);
router.use("/businesses/me/services", serviceRoutes);
router.use("/businesses/me/appointments", appointmentRoutes);
router.use("/businesses/me", availabilityRoutes); // /working-hours and /time-off
