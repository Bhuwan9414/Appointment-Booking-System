import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import * as controller from "./business.controller.js";
import { createBusinessSchema, updateBusinessSchema } from "./business.schema.js";

export const businessRoutes = Router();
export const publicBusinessRoutes = Router();

// The booking link loads this first, so it needs no login.
publicBusinessRoutes.get("/:slug", controller.getPublic);

// All three methods use the owner ID from the access cookie to resolve /me.
businessRoutes
  .route("/me")
  .all(requireAuth)
  .post(validateBody(createBusinessSchema), controller.create)
  .get(controller.get)
  .patch(validateBody(updateBusinessSchema), controller.update);
