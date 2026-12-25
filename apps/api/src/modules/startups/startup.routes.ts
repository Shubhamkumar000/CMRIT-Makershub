import {
  submitApplicationSchema,
  updateApplicationNotesSchema,
  updateApplicationPublishSchema,
  updateApplicationStatusSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate, optionalAuthenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as startups from "./startup.controller.js";

export const startupRouter = Router();

startupRouter.post("/", optionalAuthenticate, validateBody(submitApplicationSchema), startups.submit);
startupRouter.get("/my-application", authenticate, startups.myApplication);
startupRouter.get("/public/student", startups.listPublicStudent);
startupRouter.get("/public/faculty", startups.listPublicFaculty);
startupRouter.get("/public/:id", startups.getPublic);

const admin = [authenticate, requireAdmin];
startupRouter.get("/admin", ...admin, startups.adminList);
startupRouter.get("/admin/:id", ...admin, startups.adminGet);
startupRouter.put(
  "/admin/:id/status",
  ...admin,
  validateBody(updateApplicationStatusSchema),
  startups.adminUpdateStatus,
);
startupRouter.put("/admin/:id/notes", ...admin, validateBody(updateApplicationNotesSchema), startups.adminUpdateNotes);
startupRouter.put(
  "/admin/:id/publish",
  ...admin,
  validateBody(updateApplicationPublishSchema),
  startups.adminUpdatePublishing,
);
