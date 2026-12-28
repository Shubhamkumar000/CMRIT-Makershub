import type { ErrorRequestHandler, RequestHandler } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { config } from "../config/env.js";
import { isDuplicateKeyError } from "../db/transaction.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

type ErrorBody = { message: string; code: string; errors?: { path: string; msg: string }[] };

const toAppError = (error: unknown): AppError | null => {
  if (error instanceof AppError) return error;

  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE" ? "File is too large" : error.message;
    return new AppError(400, message, "UPLOAD_ERROR");
  }
  if (error instanceof mongoose.Error.CastError) {
    return new AppError(400, `Invalid ${error.path}`, "INVALID_ID");
  }
  if (error instanceof mongoose.Error.VersionError) {
    return new AppError(409, "This changed while you were working on it. Refresh and try again.", "STALE");
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(error.errors).map((e) => ({ path: e.path, msg: e.message }));
    return new AppError(400, errors[0]?.msg ?? "Invalid data", "VALIDATION_ERROR", errors);
  }
  if (error instanceof SyntaxError && "body" in error) {
    return new AppError(400, "Malformed JSON body", "MALFORMED_JSON");
  }
  // A unique index stopped a second copy (usually two clicks at once): the first one went through.
  if (isDuplicateKeyError(error)) {
    return new AppError(409, "This has already been done. Refresh the page.", "DUPLICATE");
  }
  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
    return new AppError(413, "Request body is too large", "PAYLOAD_TOO_LARGE");
  }
  return null;
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const appError = toAppError(error);

  if (!appError) {
    (req.log ?? logger).error({ err: error }, "Unhandled error");
    const body: ErrorBody & { error?: string } = { message: "Internal server error", code: "INTERNAL_ERROR" };
    if (config.env === "development" && error instanceof Error) body.error = error.message;
    res.status(500).json(body);
    return;
  }

  if (appError.status >= 500) {
    (req.log ?? logger).error({ err: error }, appError.message);
  }
  const body: ErrorBody = { message: appError.message, code: appError.code };
  if (appError.errors) body.errors = appError.errors;
  res.status(appError.status).json(body);
};

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ message: "Route not found", code: "NOT_FOUND" });
};
