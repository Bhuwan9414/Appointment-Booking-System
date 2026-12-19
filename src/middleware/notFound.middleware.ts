import type { RequestHandler } from "express";

/** Answers any request that no route matched. Mounted after all routes. */
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: { message: `Route ${req.method} ${req.path} not found` } });
};
