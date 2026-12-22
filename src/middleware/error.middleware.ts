import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";

/**
 * The single place where errors become responses. Every error response has
 * the same shape: { error: { message, details? } }.
 *
 * Express recognises error middleware by its four parameters, so `_next`
 * must stay even though it is unused.
 */
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Expected errors thrown by our own code.
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ error: { message: error.message } });
    return;
  }

  // Request data that failed a Zod schema.
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    res.status(400).json({ error: { message: "Invalid request data", details } });
    return;
  }

  // Errors from Express itself, such as a malformed JSON body (400) or a body
  // that is too large (413). These carry a status and a safe message.
  if (isClientHttpError(error)) {
    res.status(error.status).json({ error: { message: error.message } });
    return;
  }

  // Anything else is a bug or an outage. Log the details on the server, but
  // never send them to the client.
  console.error(error);
  res.status(500).json({ error: { message: "Something went wrong" } });
}

function isClientHttpError(error: unknown): error is { status: number; message: string } {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}
