// FR-8: shrink a discharge photo in the browser before upload (longest side 1600 px, JPEG).
import { MAX_IMAGE_BYTES } from "./types.ts";

export const MAX_SIDE = 1600;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Returns a JPEG data URL. Throws an Error whose message is ready to show. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Use a JPEG, PNG or WebP photo.");
  const img = await createImageBitmap(file).catch(() => {
    throw new Error("That file couldn’t be opened as a photo.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const url = canvas.toDataURL("image/jpeg", 0.85);
  if (((url.length - url.indexOf(",") - 1) * 3) / 4 > MAX_IMAGE_BYTES) throw new Error("That photo is still over 4 MB. Try a smaller one.");
  return url;
}
