import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import * as controller from "./service.controller.js";
import { createServiceSchema, updateServiceSchema } from "./service.schema.js";

export const serviceRoutes = Router();

// Every route below manages services for the signed-in owner's business.
serviceRoutes.use(requireAuth);
serviceRoutes.post("/", validateBody(createServiceSchema), controller.create);
serviceRoutes.get("/", controller.list);
serviceRoutes.patch("/:serviceId", validateBody(updateServiceSchema), controller.update);
