import {
  adminLoginSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as auth from "./auth.controller.js";

export const authRouter = Router();

authRouter.post("/register", validateBody(registerSchema), auth.register);
authRouter.post("/login", validateBody(loginSchema), auth.login);
authRouter.get("/profile", authenticate, auth.profile);
authRouter.post("/admin-login", validateBody(adminLoginSchema), auth.adminLogin);
authRouter.post("/forgot-password", validateBody(forgotPasswordSchema), auth.forgotPassword);
authRouter.post("/reset-password", validateBody(resetPasswordSchema), auth.resetPassword);
