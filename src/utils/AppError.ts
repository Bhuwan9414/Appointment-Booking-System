/**
 * An expected error with an HTTP status and a message that is safe to show
 * to the client. Services throw it; the error middleware turns it into a
 * response.
 *
 *   throw new AppError(404, "Business not found");
 */
export class AppError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}
