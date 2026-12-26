import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import * as controller from "./availability.controller.js";
import { createTimeOffSchema, workingHoursSchema } from "./availability.schema.js";

export const availabilityRoutes = Router();
export const publicAvailabilityRoutes = Router();

// Customers can check a booking link without an owner account.
publicAvailabilityRoutes.get("/:slug/availability", controller.listSlots);

// Mounted under /api/businesses/me. PUT replaces the entire weekly schedule.
availabilityRoutes
  .route("/working-hours")
  .all(requireAuth)
  .get(controller.getWorkingHours)
  .put(validateBody(workingHoursSchema), controller.setWorkingHours);

// Time off is a full-day exception to the weekly schedule.
availabilityRoutes.get("/time-off/review", requireAuth, controller.reviewTimeOff);
availabilityRoutes
  .route("/time-off")
  .all(requireAuth)
  .get(controller.listTimeOff)
  .post(validateBody(createTimeOffSchema), controller.createTimeOff);

availabilityRoutes.delete("/time-off/:timeOffId", requireAuth, controller.deleteTimeOff);
