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
  // Public forms that need no account and send email (e.g. "Connect your business"): a few per IP per hour.
  publicForm: rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: limits.publicFormMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: isPreflight,
    message: {
      message: "You've sent several requests already. Please try again in an hour, or email us directly.",
      code: "RATE_LIMITED",
    },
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
