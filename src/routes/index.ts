import { Router } from "express";

/**
 * Every feature module's routes are connected here, so app.ts only mounts
 * this one router. Add one line per module as it is built, for example:
 *
 *   router.use("/auth", authRoutes);
 *   router.use("/businesses", businessRoutes);
 */
export const router = Router();
