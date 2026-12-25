import type { Request, Response } from "express";
import { config } from "../../config/env.js";
import { badRequest, serviceUnavailable } from "../../lib/errors.js";
import { STORAGE_FOLDERS, uploadFile } from "../../lib/storage.js";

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
