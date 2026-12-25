import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import type { AppConfig } from "../config/env.js";

const isPreflight = (req: Request) => req.method === "OPTIONS";

export const createRateLimiters = ({ rateLimit: limits }: AppConfig) => ({
  // Failed attempts on /auth endpoints (successful ones are not counted).
  auth: rateLimit({
    windowMs: limits.windowMs,
    limit: limits.authMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: isPreflight,
    skipSuccessfulRequests: true,
    message: { message: "Too many login attempts, please try again later.", code: "RATE_LIMITED" },
  }),
  // Everything else under /api except health checks and /auth (which has its own limiter).
  api: rateLimit({
    windowMs: limits.windowMs,
    limit: limits.max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => isPreflight(req) || req.path.startsWith("/health") || req.path.startsWith("/auth"),
    message: { message: "Too many requests, please try again later.", code: "RATE_LIMITED" },
  }),
});
