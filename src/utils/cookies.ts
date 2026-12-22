import type { Request } from "express";

/** Returns a cookie's value, or undefined if it is missing or not a string. */
export function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, unknown>;
  const value = cookies[name];
  return typeof value === "string" ? value : undefined;
}
