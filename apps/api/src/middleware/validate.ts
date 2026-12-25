import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { validationFailed } from "../lib/errors.js";

// Validates req.body against a schema and replaces it with the parsed (trimmed, typed) value.
export const validateBody =
  (schema: ZodType) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      throw validationFailed(
        result.error.issues.map((issue) => ({ path: issue.path.join("."), msg: issue.message })),
      );
    }
    req.body = result.data;
    next();
  };
