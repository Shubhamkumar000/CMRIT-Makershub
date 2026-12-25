import type { CookieOptions, Request, Response } from "express";
import { config } from "../config/env.js";

export const SESSION_COOKIE = "mh_session";

const cookieOptions = (): CookieOptions => ({
  httpOnly: true, // not readable by JavaScript
  secure: config.isProduction, // HTTPS only in production
  sameSite: "lax", // not sent on cross-site POSTs (CSRF protection, with the origin check)
  path: "/api",
});

export const readSessionCookie = (req: Request): string | undefined => {
  const value: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

export const setSessionCookie = (res: Response, token: string) =>
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: config.sessionTtlMs });

export const clearSessionCookie = (res: Response) => res.clearCookie(SESSION_COOKIE, cookieOptions());
