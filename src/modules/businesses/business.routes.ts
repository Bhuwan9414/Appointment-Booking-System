import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import * as controller from "./business.controller.js";
import { createBusinessSchema, updateBusinessSchema } from "./business.schema.js";

export const businessRoutes = Router();

businessRoutes
  .route("/me")
  .all(requireAuth)
  .post(validateBody(createBusinessSchema), controller.create)
  .get(controller.get)
  .patch(validateBody(updateBusinessSchema), controller.update);
