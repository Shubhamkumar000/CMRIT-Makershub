import { Router } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { documentUpload, imageUpload, resourceFileUpload } from "../../middleware/upload.js";
import * as uploads from "./upload.controller.js";

export const uploadRouter = Router();

uploadRouter.post("/event-image", authenticate, requireAdmin, imageUpload, uploads.uploadEventImage);
uploadRouter.post("/resource-file", authenticate, requireAdmin, resourceFileUpload, uploads.uploadResourceFile);
uploadRouter.post("/image", authenticate, imageUpload, uploads.uploadAttachmentImage);
uploadRouter.post("/document", authenticate, documentUpload, uploads.uploadDocument);
uploadRouter.post("/video-signature", authenticate, uploads.signStartupVideo);
