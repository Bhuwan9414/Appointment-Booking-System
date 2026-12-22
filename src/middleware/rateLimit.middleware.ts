import { rateLimit } from "express-rate-limit";

/**
 * Allows `limit` requests per IP address every 15 minutes, then answers 429.
 * Used on login and register to slow down password guessing.
 */
export function createAuthLimiter(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8", // tells clients how long to wait
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: { message: "Too many attempts, please try again later" } });
    },
  });
}
