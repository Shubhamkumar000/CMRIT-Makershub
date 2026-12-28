import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { AppConfig } from "../config/env.js";

const isPreflight = (req: Request) => req.method === "OPTIONS";
const common = { standardHeaders: "draft-7", legacyHeaders: false } as const;
const clientIp = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

export const createRateLimiters = ({ rateLimit: limits }: AppConfig) => ({
  // Failed logins (and wrong reset codes), per IP and email address: a campus shares one public IP, so one
  // person's mistakes or a page left open never lock anyone else out. Successful requests are not counted.
  login: rateLimit({
    ...common,
    windowMs: limits.windowMs,
    limit: limits.authMax,
    skip: isPreflight,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";
      const username =
        typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase().slice(0, 100) : "";
      return `${clientIp(req)}|${email || username}`;
    },
    message: { message: "Too many login attempts, please try again later.", code: "RATE_LIMITED" },
  }),
  // Requests that send an email (register, forgot password, resend verification): all of them count.
  email: rateLimit({
    ...common,
    windowMs: limits.windowMs,
    limit: limits.emailMax,
    skip: isPreflight,
    keyGenerator: clientIp,
    message: { message: "Too many requests, please try again in a few minutes.", code: "RATE_LIMITED" },
  }),
  // Public forms that need no account and send email (e.g. "Connect your business"): a few per IP per hour.
  publicForm: rateLimit({
    ...common,
    windowMs: 60 * 60 * 1000,
    limit: limits.publicFormMax,
    skip: isPreflight,
    keyGenerator: clientIp,
    message: {
      message: "You've sent several requests already. Please try again in an hour, or email us directly.",
      code: "RATE_LIMITED",
    },
  }),
  // Everything under /api except health checks: a broad limit against floods.
  api: rateLimit({
    ...common,
    windowMs: limits.windowMs,
    limit: limits.max,
    keyGenerator: clientIp,
    skip: (req) => isPreflight(req) || req.path.startsWith("/health"),
    message: { message: "Too many requests, please try again later.", code: "RATE_LIMITED" },
  }),
});
