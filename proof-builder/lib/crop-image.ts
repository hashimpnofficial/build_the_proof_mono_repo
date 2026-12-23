/** Crops a picture to a fixed shape in the browser and shrinks it, so a large phone photo uploads quickly. */
export const ACCEPTED_IMAGES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

/** The middle of the picture in the wanted shape. A small picture keeps its size, because enlarging would only blur it. */
export function cropBox(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(width / maxWidth, height / maxHeight), out = Math.min(1, scale);
  const box = { width: maxWidth * scale, height: maxHeight * scale };
  return { x: (width - box.width) / 2, y: (height - box.height) / 2, ...box, outWidth: Math.round(maxWidth * out), outHeight: Math.round(maxHeight * out) };
}

export async function cropImage(file: File, { width, height, name }: { width: number; height: number; name: string }): Promise<File> {
  if (!ACCEPTED_IMAGES.includes(file.type)) throw new Error("Please choose a PNG, JPEG or WebP image.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That image could not be read. Try a different file."); });
  const box = cropBox(bitmap.width, bitmap.height, width, height);
  const canvas = document.createElement("canvas");
  canvas.width = box.outWidth; canvas.height = box.outHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process the image.");
  ctx.drawImage(bitmap, box.x, box.y, box.width, box.height, 0, 0, box.outWidth, box.outHeight);
  bitmap.close();
  const encode = (type: string, quality: number) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
  let blob = await encode(file.type === "image/png" ? "image/png" : "image/webp", 0.88);
  if (!blob || blob.size > MAX_BYTES) blob = await encode("image/jpeg", 0.85);
  if (!blob || blob.size > MAX_BYTES) throw new Error("That image is still larger than 2 MB. Try a smaller one.");
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `${name}.${ext}`, { type: blob.type });
}
