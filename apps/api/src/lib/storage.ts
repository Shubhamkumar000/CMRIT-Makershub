import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { config } from "../config/env.js";
import { serviceUnavailable } from "./errors.js";

type ResourceType = "image" | "auto";

export const STORAGE_FOLDERS = {
  eventImages: "cmrit-makerspace/events",
  resourceFiles: "cmrit-makerspace/resources",
  attachments: "cmrit-makerspace/attachments",
  startupMedia: "cmrit-makerspace/startup-media",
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
  !!config.cloudinary &&
  // Only uploaded files ("/upload/"), not Cloudinary's fetch-from-anywhere delivery.
  new RegExp(`^https://res\\.cloudinary\\.com/${config.cloudinary.cloudName}/(image|video|raw)/upload/`).test(url);

const VIDEO_FORMATS = "mp4,mov,webm,m4v,mkv,3gp";

// Parameters for uploading a large file (a pitch video) straight from the browser to Cloudinary, so it never passes
// through this server. The signature allows one upload into the given folder for about an hour.
export const signDirectUpload = (folder: string) => {
  if (!config.cloudinary) throw serviceUnavailable("Cloudinary is not configured on server");
  const timestamp = Math.floor(Date.now() / 1000);
  // Signed, so only video files can be uploaded with it.
  const params = { allowed_formats: VIDEO_FORMATS, folder, timestamp };
  const signature = cloudinary.utils.api_sign_request(params, config.cloudinary.apiSecret);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/video/upload`,
    apiKey: config.cloudinary.apiKey,
    folder,
    timestamp,
    allowedFormats: VIDEO_FORMATS,
    signature,
  };
};
