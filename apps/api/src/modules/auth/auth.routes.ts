import {
  adminLoginSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate, optionalAuthenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as auth from "./auth.controller.js";

export const authRouter = Router();

authRouter.get("/settings", auth.settings);
authRouter.post("/register", validateBody(registerSchema), auth.register);
authRouter.post("/verify-email", validateBody(verifyEmailSchema), auth.verifyEmail);
authRouter.post("/resend-verification", validateBody(emailOnlySchema), auth.resendVerification);
authRouter.post("/login", validateBody(loginSchema), auth.login);
authRouter.post("/admin-login", validateBody(adminLoginSchema), auth.adminLogin);
authRouter.get("/me", authenticate, auth.me);
authRouter.post("/logout", optionalAuthenticate, auth.logout);
authRouter.post("/logout-all", authenticate, auth.logoutEverywhere);
authRouter.post("/forgot-password", validateBody(emailOnlySchema), auth.forgotPassword);
authRouter.post("/reset-password", validateBody(resetPasswordSchema), auth.resetPassword);
