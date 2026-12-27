"use client";

import { IMAGE_MAX_BYTES } from "@/lib/uploaded-image";

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * A phone photo weighs several megabytes. This makes it light enough to open at
 * once on a customer's phone, and removes where it was taken.
 */
export async function shrinkImage(
  file: Blob,
  { maxSide, keepTransparency }: { maxSide: number; keepTransparency: boolean },
): Promise<Blob> {
  const image = await loadImage(file);
  for (const side of [maxSide, maxSide * 0.75, maxSide * 0.5]) {
    const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    if (!keepTransparency) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = keepTransparency
      ? await toBlob(canvas, "image/png")
      : await toBlob(canvas, "image/jpeg", 0.82);
    if (blob && blob.size <= IMAGE_MAX_BYTES) return blob;
  }
  throw new Error("No pudimos reducir la foto. Prueba con otra.");
}
