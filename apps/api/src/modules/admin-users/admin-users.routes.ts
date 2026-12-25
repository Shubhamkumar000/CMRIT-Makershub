import { adminUsersQuerySchema, setUserStatusSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as adminUsers from "./admin-users.controller.js";

export const adminUsersRouter = Router();

adminUsersRouter.use(authenticate, requireAdmin);
adminUsersRouter.get("/", validateQuery(adminUsersQuerySchema), adminUsers.list);
adminUsersRouter.get("/:id", adminUsers.getOne);
adminUsersRouter.patch("/:id/status", validateBody(setUserStatusSchema), adminUsers.setStatus);
