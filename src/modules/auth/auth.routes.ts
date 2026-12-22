import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { createAuthLimiter } from "../../middleware/rateLimit.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import * as authController from "./auth.controller.js";
import { loginSchema, registerSchema } from "./auth.schema.js";

export const authRoutes = Router();

// 10 attempts per 15 minutes per IP. Tests send many requests from one IP,
// so the limit is raised there (the limiter has its own test).
const authLimiter = createAuthLimiter(env.NODE_ENV === "test" ? 1000 : 10);

authRoutes.post("/register", authLimiter, validateBody(registerSchema), authController.register);
authRoutes.post("/login", authLimiter, validateBody(loginSchema), authController.login);
authRoutes.post("/refresh", authController.refresh);
authRoutes.post("/logout", authController.logout);
authRoutes.get("/me", requireAuth, authController.me);
