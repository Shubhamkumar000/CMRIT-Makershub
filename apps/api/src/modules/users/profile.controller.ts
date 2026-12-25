import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as profileService from "./profile.service.js";
import { toAuthUser } from "./user.dto.js";

export async function getMe(req: Request, res: Response) {
  res.json({ user: toAuthUser(currentUser(req)) });
}

export async function updateMe(req: Request, res: Response) {
  const user = await profileService.updateProfile(currentUser(req), req.body);
  res.json({ message: "Profile updated", user: toAuthUser(user) });
}

export async function changeEmail(req: Request, res: Response) {
  const { user, pending, verificationEmailSent } = await profileService.changeEmail(currentUser(req), req.body.email);
  res.json({
    message: pending
      ? "Check your new inbox and click the link to confirm the change."
      : "Email address updated. Check your inbox to verify it.",
    pending,
    verificationEmailSent,
    user: toAuthUser(user),
  });
}

export async function requestPasswordCode(req: Request, res: Response) {
  await profileService.requestPasswordChangeCode(currentUser(req));
  res.json({ message: "We have emailed you a 6-digit code." });
}

export async function changePassword(req: Request, res: Response) {
  await profileService.changePassword(currentUser(req), req.body, req.authSession?._id);
  res.json({ message: "Password changed. You have been logged out on your other devices." });
}
