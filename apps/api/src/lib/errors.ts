export type FieldError = { path: string; msg: string };

// An error that maps directly to an HTTP response. Anything else becomes a 500.
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string = "ERROR",
    public readonly errors?: FieldError[],
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message: string, errors?: FieldError[]) =>
  new AppError(400, message, "BAD_REQUEST", errors);
export const validationFailed = (errors: FieldError[]) =>
  new AppError(400, errors[0]?.msg ?? "Invalid request", "VALIDATION_ERROR", errors);
export const unauthorized = (message = "Authentication required") => new AppError(401, message, "UNAUTHORIZED");
export const forbidden = (message = "Access denied") => new AppError(403, message, "FORBIDDEN");
export const notFound = (message = "Not found") => new AppError(404, message, "NOT_FOUND");
export const conflict = (message: string) => new AppError(409, message, "CONFLICT");
export const serviceUnavailable = (message: string) => new AppError(500, message, "SERVICE_UNAVAILABLE");
