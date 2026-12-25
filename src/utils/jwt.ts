import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const ACCESS_TOKEN_MINUTES = 30;

/** Creates a short-lived access token that identifies the owner. */
export function signAccessToken(ownerId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: ownerId, // stored as the standard "sub" claim
    expiresIn: `${ACCESS_TOKEN_MINUTES}m`,
    algorithm: "HS256",
  });
}

/** Returns the owner id from a valid token, or null if it is invalid or expired. */
export function verifyAccessToken(token: string): string | null {
  try {
    // Pinning the algorithm stops a forged token from choosing a weaker one.
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
