import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { config } from "../config/env.js";
import { serviceUnavailable } from "./errors.js";

type ResourceType = "image" | "auto";

export const STORAGE_FOLDERS = {
  eventImages: "cmrit-makerspace/events",
  resourceFiles: "cmrit-makerspace/resources",
  attachments: "cmrit-makerspace/attachments",
} as const;

// Uploads an in-memory file to Cloudinary and returns its public URL and id.
export const uploadFile = async (
  file: { buffer: Buffer; mimetype: string },
  folder: string,
  resourceType: ResourceType,
): Promise<{ url: string; publicId: string }> => {
  if (!config.cloudinary) {
    throw serviceUnavailable("Cloudinary is not configured on server");
  }

  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });

  const dataUri = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
  const result: UploadApiResponse = await cloudinary.uploader.upload(dataUri, { folder, resource_type: resourceType });
  return { url: result.secure_url, publicId: result.public_id };
};

// True for a URL of a file this platform uploaded to its own Cloudinary account. Member-supplied links (such as
// ticket photos) must be one of these, so nobody can embed an arbitrary external image or tracking pixel.
export const isOwnStoredFileUrl = (url: string): boolean =>
  !!config.cloudinary && url.startsWith(`https://res.cloudinary.com/${config.cloudinary.cloudName}/`);
