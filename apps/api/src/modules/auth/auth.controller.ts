import type { Request, Response } from "express";
import { config } from "../../config/env.js";
import { clearSessionCookie, setSessionCookie } from "../../lib/session-cookie.js";
import { currentUser } from "../../middleware/auth.js";
import { toAuthUser } from "../users/user.dto.js";
import * as authService from "./auth.service.js";
import { revokeAllSessions, revokeSession, type SessionMeta } from "./session.service.js";

const GENERIC_RESET_MESSAGE = "If an account exists for this email, a password reset code has been sent to it.";
const GENERIC_RESEND_MESSAGE = "If this email needs verifying, a new verification link has been sent to it.";

const sessionMeta = (req: Request): SessionMeta => ({ userAgent: req.get("user-agent"), ip: req.ip });

// Public settings the web app needs to show the right forms.
export function settings(_req: Request, res: Response) {
  res.json({
    emailVerificationRequired: config.requireEmailVerification,
    emailEnabled: config.email.enabled,
  });
}

export async function register(req: Request, res: Response) {
  const { verificationEmailSent } = await authService.register(req.body);
  res.status(201).json({
    message: config.requireEmailVerification
      ? "Account created. Check your email and click the link to verify your address before logging in."
      : "Account created. You can log in now.",
    emailVerificationRequired: config.requireEmailVerification,
    verificationEmailSent,
  });
}

export async function verifyEmail(req: Request, res: Response) {
  await authService.verifyEmail(req.body.token);
  res.json({ message: "Your email address is verified." });
}

export async function resendVerification(req: Request, res: Response) {
  await authService.resendVerification(req.body.email);
  res.json({ message: GENERIC_RESEND_MESSAGE });
}

export async function login(req: Request, res: Response) {
  const { user, token } = await authService.login(req.body, sessionMeta(req));
  setSessionCookie(res, token);
  res.json({ message: "Login successful", user: toAuthUser(user) });
}

export async function adminLogin(req: Request, res: Response) {
  const { user, token } = await authService.adminLogin(req.body, sessionMeta(req));
  setSessionCookie(res, token);
  res.json({ message: "Admin login successful", user: toAuthUser(user) });
}

export async function me(req: Request, res: Response) {
  res.json({ user: toAuthUser(currentUser(req)) });
}

export async function logout(req: Request, res: Response) {
  if (req.authSession) await revokeSession(req.authSession._id);
  clearSessionCookie(res);
  res.json({ message: "Logged out" });
}

export async function logoutEverywhere(req: Request, res: Response) {
  await revokeAllSessions(currentUser(req)._id);
  clearSessionCookie(res);
  res.json({ message: "Logged out on all devices" });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.requestPasswordReset(req.body.email);
  res.json({ message: GENERIC_RESET_MESSAGE });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(req.body);
  res.json({ message: "Password reset successful! You can now log in with your new password." });
}
