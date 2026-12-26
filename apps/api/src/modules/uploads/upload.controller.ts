import type { Request, Response } from "express";
import { config } from "../../config/env.js";
import { badRequest, serviceUnavailable } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { signDirectUpload, STORAGE_FOLDERS, uploadFile } from "../../lib/storage.js";
import { accessStartup, TEAM_AND_ADMIN } from "../startups/startup.access.js";

const requireStorageAndFile = (req: Request, missingFileMessage: string) => {
  if (!config.cloudinary) throw serviceUnavailable("Cloudinary is not configured on server");
  if (!req.file) throw badRequest(missingFileMessage);
  return req.file;
};

export async function uploadEventImage(req: Request, res: Response) {
  const file = requireStorageAndFile(req, "Image file is required");
  const { url, publicId } = await uploadFile(file, STORAGE_FOLDERS.eventImages, "image");
  res.status(201).json({ message: "Image uploaded successfully", url, publicId });
}

export async function uploadResourceFile(req: Request, res: Response) {
  const file = requireStorageAndFile(req, "Resource file is required");
  // "auto" lets Cloudinary store PDFs/documents as raw files and images as images.
  const { url, publicId } = await uploadFile(file, STORAGE_FOLDERS.resourceFiles, "auto");
  res.status(201).json({ message: "File uploaded successfully", url, publicId });
}

// Photos attached by any signed-in account (ticket photos, catalogue images).
export async function uploadAttachmentImage(req: Request, res: Response) {
  const file = requireStorageAndFile(req, "Image file is required");
  const { url, publicId } = await uploadFile(file, STORAGE_FOLDERS.attachments, "image");
  res.status(201).json({ message: "Photo uploaded", url, publicId });
}

// Documents attached by any signed-in account (application pitch decks and survey files, budget receipts).
export async function uploadDocument(req: Request, res: Response) {
  const file = requireStorageAndFile(req, "Choose a file to upload");
  const { url, publicId } = await uploadFile(file, STORAGE_FOLDERS.attachments, "auto");
  res.status(201).json({ message: "File uploaded", url, publicId });
}

// A one-time permission to upload a startup video directly to storage. Only the startup's team (or the admin).
export async function signStartupVideo(req: Request, res: Response) {
  const startupId = typeof req.body?.startupId === "string" ? req.body.startupId : "";
  if (!startupId) throw badRequest("Say which startup the video is for");
  await accessStartup(currentUser(req), startupId, TEAM_AND_ADMIN);
  res.json(signDirectUpload(STORAGE_FOLDERS.startupMedia));
}
