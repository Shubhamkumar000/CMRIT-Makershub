import type { NextFunction, Request, Response } from "express";
import { AppError, forbidden, unauthorized } from "../lib/errors.js";
import { clearSessionCookie, readSessionCookie } from "../lib/session-cookie.js";
import { resolveSession } from "../modules/auth/session.service.js";
import { isAdmin, isProfileComplete, type UserDocument } from "../modules/users/user.model.js";

const loadSession = async (req: Request, res: Response) => {
  const token = readSessionCookie(req);
  if (!token) return null;

  const resolved = await resolveSession(token);
  if (!resolved) {
    clearSessionCookie(res);
    return null;
  }
  return resolved;
};

export const accountBlocked = () =>
  new AppError(403, "This account has been blocked. Contact the MakerSpace team.", "ACCOUNT_BLOCKED");

// Requires a logged-in, non-blocked user.
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const resolved = await loadSession(req, res);
  if (!resolved) throw unauthorized("Please log in to continue");
  if (resolved.user.status === "blocked") throw accountBlocked();

  req.user = resolved.user;
  req.authSession = resolved.session;
  next();
};

// Attaches the user when a valid session exists; otherwise continues anonymously.
export const optionalAuthenticate = async (req: Request, res: Response, next: NextFunction) => {
  const resolved = await loadSession(req, res);
  const usable = resolved && resolved.user.status !== "blocked";
  req.user = usable ? resolved.user : null;
  req.authSession = usable ? resolved.session : null;
  next();
};

export const requireAdmin = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !isAdmin(req.user)) throw forbidden("Admin access required");
  next();
};

// Students, faculty and visitors with a completed profile (not the admin account).
export const requireMember = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || isAdmin(req.user)) throw forbidden("This action is for student, faculty and visitor accounts");
  if (!isProfileComplete(req.user)) {
    throw new AppError(403, "Complete your profile to continue", "PROFILE_INCOMPLETE");
  }
  next();
};

// The authenticated user, for handlers behind `authenticate`.
export const currentUser = (req: Request): UserDocument => {
  if (!req.user) throw unauthorized("Please log in to continue");
  return req.user;
};
