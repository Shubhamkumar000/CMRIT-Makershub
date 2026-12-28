import { changePasswordSchema, emailOnlySchema, updateProfileSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as profile from "./profile.controller.js";

// The logged-in user's own account ("My profile").
export const profileRouter = Router();

profileRouter.use(authenticate);
profileRouter.get("/", profile.getMe);
profileRouter.put("/", validateBody(updateProfileSchema), profile.updateMe);
profileRouter.post("/email", validateBody(emailOnlySchema), profile.changeEmail);
profileRouter.post("/password/code", profile.requestPasswordCode);
profileRouter.put("/password", validateBody(changePasswordSchema), profile.changePassword);
