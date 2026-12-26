import { MAX_PITCH_VIDEO_SECONDS, MAX_VIDEO_MB } from "@makershub/shared";
import { apiRequest, uploadRequest } from "@/lib/http";

type Uploaded = { url: string; publicId: string };
export type UploadedVideo = { url: string; posterUrl: string; duration: number | null };

type VideoSignature = {
  uploadUrl: string;
  apiKey: string;
  folder: string;
  timestamp: number;
  allowedFormats: string;
  signature: string;
};

// The length of a video file in seconds, read in the browser before uploading.
export const readVideoDuration = (file: File): Promise<number | null> =>
  new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? video.duration : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });

// Problems with a video before it is uploaded (size and length), or null if it is fine.
export async function videoProblem(file: File): Promise<string | null> {
  if (!file.type.startsWith("video/")) return "Choose a video file.";
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `Videos can be at most ${MAX_VIDEO_MB} MB.`;
  const duration = await readVideoDuration(file);
  if (duration !== null && duration > MAX_PITCH_VIDEO_SECONDS + 1) {
    return `Keep videos to ${MAX_PITCH_VIDEO_SECONDS / 60} minutes or less (this one is ${Math.round(duration)} seconds).`;
  }
  return null;
}

// A video goes straight from the browser to storage (it is too large to pass through the API). The API signs the
// upload after checking the person is on the startup's team.
async function uploadVideo(
  startupId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadedVideo> {
  const signature: VideoSignature = await apiRequest("/uploads/video-signature", {
    method: "POST",
    body: JSON.stringify({ startupId }),
  });
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("allowed_formats", signature.allowedFormats);

  const result = await new Promise<{ secure_url: string; duration?: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signature.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
      else reject(new Error("The video could not be uploaded. Please try again."));
    };
    xhr.onerror = () => reject(new Error("The video could not be uploaded. Check your connection."));
    xhr.send(form);
  });
  return {
    url: result.secure_url,
    // The first frame as a cover image.
    posterUrl: result.secure_url.replace(/\.[a-z0-9]+$/i, ".jpg"),
    duration: typeof result.duration === "number" ? Math.round(result.duration) : null,
  };
}

export const uploadsAPI = {
  uploadEventImage: (file: File): Promise<Uploaded> => uploadRequest("/uploads/event-image", file, "image"),
  uploadResourceFile: (file: File): Promise<Uploaded> =>
    uploadRequest("/uploads/resource-file", file, "file", "Failed to upload resource file"),
  // Photos for tickets, catalogue items, startup profiles; any signed-in account.
  uploadImage: (file: File): Promise<Uploaded> =>
    uploadRequest("/uploads/image", file, "image", "Could not upload the photo"),
  // PDF, Word, PowerPoint or an image, up to 10 MB (pitch decks, survey results, receipts).
  uploadDocument: (file: File): Promise<Uploaded> =>
    uploadRequest("/uploads/document", file, "file", "Could not upload the file"),
  uploadVideo,
};
