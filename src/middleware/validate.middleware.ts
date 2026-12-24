import type { RequestHandler } from "express";
import type { ZodType } from "zod";

/**
 * Checks req.body against a Zod schema before the controller runs.
 * On success req.body is replaced with the parsed data, including any
 * trimming or other transformations. The schema decides how to handle
 * unknown fields. On failure the error middleware responds with 400.
 *
 *   router.post("/register", validateBody(registerSchema), register);
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}
