import { uploadRequest } from "@/lib/http";

type Uploaded = { url: string; publicId: string };

export const uploadsAPI = {
  uploadEventImage: (file: File): Promise<Uploaded> => uploadRequest("/uploads/event-image", file, "image"),
  uploadResourceFile: (file: File): Promise<Uploaded> =>
    uploadRequest("/uploads/resource-file", file, "file", "Failed to upload resource file"),
  // Photos for tickets and catalogue items; any signed-in account.
  uploadImage: (file: File): Promise<Uploaded> =>
    uploadRequest("/uploads/image", file, "image", "Could not upload the photo"),
};
