import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { validationFailed } from "../lib/errors.js";

const parse = (schema: ZodType, value: unknown) => {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    throw validationFailed(result.error.issues.map((issue) => ({ path: issue.path.join("."), msg: issue.message })));
  }
  return result.data;
};

// Validates req.body against a schema and replaces it with the parsed (trimmed, typed) value.
export const validateBody = (schema: ZodType) => (req: Request, _res: Response, next: NextFunction) => {
  req.body = parse(schema, req.body);
  next();
};

// Validates the query string. Express 5 makes req.query read-only, so the parsed value replaces it via
// defineProperty; handlers read the typed result from req.query as usual.
export const validateQuery = (schema: ZodType) => (req: Request, _res: Response, next: NextFunction) => {
  const parsed = parse(schema, req.query);
  Object.defineProperty(req, "query", { value: parsed, writable: true, configurable: true });
  next();
};
