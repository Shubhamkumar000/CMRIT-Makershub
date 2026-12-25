import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import type { UserDocument } from "../users/user.model.js";
import * as authService from "./auth.service.js";

const publicUser = (user: UserDocument) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isCmritStudent: user.isCmritStudent,
  usn: user.usn,
  branch: user.branch,
  phone: user.phone,
});

export async function register(req: Request, res: Response) {
  const { user, token } = await authService.register(req.body);
  const { phone: _phone, ...registeredUser } = publicUser(user);
  res.status(201).json({ message: "Student registered successfully", token, user: registeredUser });
}

export async function login(req: Request, res: Response) {
  const { user, token } = await authService.login(req.body);
  res.json({ message: "Login successful", token, user: publicUser(user) });
}

export async function profile(req: Request, res: Response) {
  res.json({ user: publicUser(currentUser(req)) });
}

export async function adminLogin(req: Request, res: Response) {
  const { user, token } = await authService.adminLogin(req.body);
  res.json({
    message: "Admin login successful",
    token,
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.requestPasswordReset(req.body);
  res.json({ message: authService.GENERIC_RESET_REQUEST_MESSAGE });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(req.body);
  res.json({ message: "Password reset successful! You can now log in with your new password." });
}
