import multer from "multer";
import { badRequest } from "../lib/errors.js";

const MB = 1024 * 1024;

const RESOURCE_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

// Single image under the "image" field, up to 5 MB, kept in memory.
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * MB },
  fileFilter: (_req, file, cb) => {
    // Photos only: SVG can carry scripts, so it is refused.
    if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) return cb(null, true);
    cb(badRequest("Upload a JPG, PNG, WebP or GIF image"));
  },
}).single("image");

// Single document/image under the "file" field, up to 10 MB, kept in memory.
export const resourceFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
  fileFilter: (_req, file, cb) => {
    if (RESOURCE_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    cb(badRequest("Unsupported file format. Please upload PDF, Word, Excel, PPT, TXT or Image files."));
  },
}).single("file");

const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

// A document attached by a member (pitch deck, survey results, receipt): PDF, Word, PowerPoint or an image, 10 MB.
export const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
  fileFilter: (_req, file, cb) => {
    if (DOCUMENT_MIME_TYPES.has(file.mimetype)) return cb(null, true);
    cb(badRequest("Upload a PDF, Word or PowerPoint file, or an image"));
  },
}).single("file");
