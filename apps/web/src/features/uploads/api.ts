import { uploadRequest } from "@/lib/http";

export const uploadsAPI = {
  uploadEventImage: (file: File) => uploadRequest("/uploads/event-image", file, "image"),
  uploadResourceFile: (file: File) =>
    uploadRequest("/uploads/resource-file", file, "file", "Failed to upload resource file"),
};
