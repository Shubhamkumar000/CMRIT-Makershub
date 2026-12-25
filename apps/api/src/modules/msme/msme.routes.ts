import {
  createSupportRequestSchema,
  onboardMsmeSchema,
  updateMsmeSchema,
  updateSupportRequestSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin, requireMember } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as msme from "./msme.controller.js";

export const msmeRouter = Router();

msmeRouter.use(authenticate);
msmeRouter.post("/", requireMember, validateBody(onboardMsmeSchema), msme.onboard);
msmeRouter.get("/", requireAdmin, msme.listAll);
msmeRouter.get("/my-profile", msme.myProfile);
msmeRouter.get("/support/:requestId", msme.getSupportRequest);
msmeRouter.put(
  "/support/:requestId",
  requireAdmin,
  validateBody(updateSupportRequestSchema),
  msme.updateSupportRequest,
);
msmeRouter.get("/:id", msme.getOne);
msmeRouter.put("/:id", validateBody(updateMsmeSchema), msme.update);
msmeRouter.post("/:id/support", validateBody(createSupportRequestSchema), msme.createSupportRequest);
msmeRouter.get("/:id/support", msme.listSupportRequests);
