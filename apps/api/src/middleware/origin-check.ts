import type { NextFunction, Request, Response } from "express";
import { config } from "../config/env.js";
import { forbidden } from "../lib/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// CSRF defence in depth (alongside SameSite cookies): in production, requests that change data and come
// from a browser page must come from an allowed origin. Requests without an Origin header (curl, health
// checks) are not browser-initiated cross-site requests and are allowed.
export const requireAllowedOrigin = (req: Request, _res: Response, next: NextFunction) => {
  if (!config.isProduction || SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !config.corsOrigins.includes(origin)) {
    throw forbidden("Requests from this site are not allowed");
  }
  next();
};
