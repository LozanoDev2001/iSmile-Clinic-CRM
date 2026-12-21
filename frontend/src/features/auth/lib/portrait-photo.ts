const PHOTO_SIZE = 640;
const JPEG_QUALITY = 0.85;
// Pale blue matching the website's portrait frames (--color-brand-50).
const BACKGROUND_HEX = "#eef3f7";
const BACKGROUND_RGB = [238, 243, 247] as const;
// Light, near-grey pixels: the two tones of a transparency checkerboard baked into an image.
const LIGHT_MIN = 205;
const WHITE_MIN = 248;
const NEUTRAL_SPREAD = 16;
const CHECKER_EDGE_SHARE = 0.6;
const CHECKER_TONE_SHARE = 0.15;

function edgePixels(size: number): number[] {
  const pixels: number[] = [];
  for (let k = 0; k < size; k++) pixels.push(k, (size - 1) * size + k, k * size, k * size + size - 1);
  return pixels;
}

function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

// Paints the background colour behind the subject using the image's own transparency, so nothing else is touched.
function fillTransparentBackground(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = BACKGROUND_HEX;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";
}

// Recolours a fake-transparency checkerboard connected to the edges; photos whose edge is not a two-tone light grid are untouched.
function replaceCheckerboard(ctx: CanvasRenderingContext2D, image: ImageData, size: number): void {
  const data = image.data;
  const isLight = (p: number) => {
    const i = p * 4;
    const low = Math.min(data[i], data[i + 1], data[i + 2]);
    return low >= LIGHT_MIN && Math.max(data[i], data[i + 1], data[i + 2]) - low <= NEUTRAL_SPREAD;
  };
  const isWhite = (p: number) => Math.min(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) >= WHITE_MIN;

  const edge = edgePixels(size);
  const stack = edge.filter(isLight);
  const whites = stack.filter(isWhite).length;
  const greys = stack.length - whites;
  const isChecker = stack.length >= edge.length * CHECKER_EDGE_SHARE && Math.min(whites, greys) >= edge.length * CHECKER_TONE_SHARE;
  if (!isChecker) return;

  const seen = new Uint8Array(size * size);
  for (const p of stack) seen[p] = 1;
  for (let p = stack.pop(); p !== undefined; p = stack.pop()) {
    data.set(BACKGROUND_RGB, p * 4);
    const x = p % size;
    const neighbours = [x > 0 ? p - 1 : -1, x < size - 1 ? p + 1 : -1, p - size, p + size];
    for (const n of neighbours) {
      if (n < 0 || n >= size * size || seen[n] || !isLight(n)) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** A square region of the source image, in source pixels. */
export interface SquareCrop {
  x: number;
  y: number;
  side: number;
}

// Crops the chosen square to a JPEG large enough for the website's portraits, adding a background when the photo has none.
export async function toPortraitJpeg(file: Blob, crop: SquareCrop): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.drawImage(bitmap, crop.x, crop.y, crop.side, crop.side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();

  const image = ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  if (hasTransparency(image.data)) fillTransparentBackground(ctx, PHOTO_SIZE);
  else replaceCheckerboard(ctx, image, PHOTO_SIZE);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}
