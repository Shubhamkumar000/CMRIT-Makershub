import { Router } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { imageUpload, resourceFileUpload } from "../../middleware/upload.js";
import * as uploads from "./upload.controller.js";

export const uploadRouter = Router();

// KNOWN ISSUE (Phase 3.4): the public startup application form also uploads through /resource-file,
// which is admin-only, so applicant uploads fail.
uploadRouter.post("/event-image", authenticate, requireAdmin, imageUpload, uploads.uploadEventImage);
uploadRouter.post("/resource-file", authenticate, requireAdmin, resourceFileUpload, uploads.uploadResourceFile);
uploadRouter.post("/image", authenticate, imageUpload, uploads.uploadAttachmentImage);
