import type { Request, Response, NextFunction } from "express";

export class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/** Database constraint failures that are really client mistakes. */
const CONSTRAINT_ERRORS: Record<string, [number, string]> = {
  "23503": [400, "A referenced record does not exist"],
  "23505": [409, "This record already exists"],
  "23514": [400, "A value is outside the allowed range"],
  "22003": [400, "A number is too large"],
};

export const errorHandler = (err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }

  // body-parser reports malformed or oversized JSON through `status`
  const { status, code } = err as Error & { status?: number; code?: string };
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ success: false, error: "Invalid request body" });
  }

  const constraint = code ? CONSTRAINT_ERRORS[code] : undefined;
  if (constraint) {
    return res.status(constraint[0]).json({ success: false, error: constraint[1] });
  }

  console.error("Unexpected error:", err);
  return res.status(500).json({ success: false, error: "Internal server error" });
};

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
