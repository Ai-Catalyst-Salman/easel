import { isImageSrcAllowed, readImageFile, readSvgFile } from "./io";

/**
 * Media storage seam. Panels and the stage only talk to the active
 * `MediaStore`; Batch 1-4 use the local store (data URLs kept in the
 * document), and Batch 5 swaps in a Drive-backed store whose assets are
 * served from `/api/drive/media/<fileId>`. Image elements only ever hold a
 * `src` string, so the schema does not change when the store does.
 */

export interface MediaAsset {
  id: string;
  src: string;
  name: string;
  width: number;
  height: number;
}

export interface MediaStore {
  readonly kind: "local" | "drive";
  /** Store one image file and return an asset whose `src` can go into the document. */
  put(file: File): Promise<MediaAsset>;
}

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const newAssetId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

/** Local preview store: data URLs. SVG files are DOMPurify-sanitized before use. */
export const localMediaStore: MediaStore = {
  kind: "local",
  async put(file) {
    if (!file.type.startsWith("image/")) throw new Error("Not an image file.");
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("Images must be 25 MB or smaller.");
    const img = file.type === "image/svg+xml" ? await readSvgFile(file) : await readImageFile(file);
    return { id: newAssetId(), src: img.src, name: img.name, width: img.width, height: img.height };
  },
};

let active: MediaStore = localMediaStore;

export const getMediaStore = () => active;
/** Batch 5: `setMediaStore(driveMediaStore)` after sign-in. */
export const setMediaStore = (store: MediaStore) => {
  active = store;
};

export const DRIVE_MEDIA_PREFIX = "/api/drive/media/";

export function driveMediaUrl(fileId: string): string {
  return DRIVE_MEDIA_PREFIX + encodeURIComponent(fileId);
}

/** Image sources the document accepts: data:image/, blob:, http(s): and the Drive media route. */
export const isAllowedImageSrc = isImageSrcAllowed;

/** Load an image source and read its intrinsic size. */
export function measureImage(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 300 });
    img.onerror = () => reject(new Error("Could not load image."));
    img.src = src;
  });
}
