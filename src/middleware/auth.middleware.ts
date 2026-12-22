import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";
import { readCookie } from "../utils/cookies.js";
import { verifyAccessToken } from "../utils/jwt.js";

export const ACCESS_COOKIE = "access_token";

/**
 * Lets the request through only with a valid access token cookie, and puts
 * the owner's id on req.ownerId. A 401 tells the frontend to call
 * /api/auth/refresh and retry.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = readCookie(req, ACCESS_COOKIE);
  const ownerId = token ? verifyAccessToken(token) : null;

  if (!ownerId) {
    throw new AppError(401, "Not logged in or session expired");
  }

  req.ownerId = ownerId;
  next();
};
