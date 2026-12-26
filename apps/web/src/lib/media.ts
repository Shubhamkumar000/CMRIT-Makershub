// Cloudinary delivers resized and re-encoded versions of an uploaded file when a transformation is added to its URL
// (after "/upload/"). Other URLs are returned unchanged.
const withTransform = (url: string, transform: string) =>
  url.includes("res.cloudinary.com/") && url.includes("/upload/")
    ? url.replace("/upload/", `/upload/${transform}/`)
    : url;

// A photo sized for its slot, in the best format the browser supports.
export const imageUrl = (url: string, width = 1200) => withTransform(url, `f_auto,q_auto,c_limit,w_${width}`);

// A video re-encoded for streaming in the browser, at most 1080 px wide.
export const videoUrl = (url: string) => withTransform(url, "q_auto,vc_auto,c_limit,w_1080");

// A video's cover image (its first frame when no cover was saved).
export const posterUrl = (url: string, poster?: string) =>
  imageUrl(poster || url.replace(/\.[a-z0-9]+$/i, ".jpg"), 1080);
