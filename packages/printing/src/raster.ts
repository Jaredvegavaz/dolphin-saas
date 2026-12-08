export interface RgbaImageBuffer {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

export interface MonoBitmap {
  width: number;
  height: number;
  widthBytes: number;
  data: Uint8Array;
}

export interface CanvasContext2DLike {
  getImageData(sx: number, sy: number, sw: number, sh: number): RgbaImageBuffer;
}

export interface Canvas2DLike {
  width: number;
  height: number;
  getContext(contextId: "2d"): CanvasContext2DLike | null;
}

export interface MonoBitmapOptions {
  luminanceThreshold?: number;
  alphaThreshold?: number;
}

export interface EscPosRasterOptions {
  mode?: 0 | 1 | 2 | 3;
  init?: boolean;
  feedLines?: number;
  cut?: boolean;
}

/**
 * Packs an RGBA pixel buffer into a 1-bit MSB-first monochrome bitmap
 * compatible with ESC/POS raster printing (`GS v 0`).
 */
export function encodeRgbaToMonoBitmap(
  image: RgbaImageBuffer,
  options?: MonoBitmapOptions
): MonoBitmap {
  const { width, height, data } = image;
  if (!Number.isSafeInteger(width) || width <= 0 || !Number.isSafeInteger(height) || height <= 0) {
    throw new Error(`Invalid raster image dimensions: ${width}x${height}`);
  }
  if (data.length < width * height * 4) {
    throw new Error("RGBA image buffer length is smaller than width * height * 4");
  }

  const lumThreshold = options?.luminanceThreshold ?? 160;
  const alphaThreshold = options?.alphaThreshold ?? 128;
  const widthBytes = Math.ceil(width / 8);
  const packed = new Uint8Array(widthBytes * height);

  for (let y = 0; y < height; y++) {
    for (let xByte = 0; xByte < widthBytes; xByte++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x >= width) continue;
        const idx = (y * width + x) * 4;
        const r = data[idx] ?? 255;
        const g = data[idx + 1] ?? 255;
        const b = data[idx + 2] ?? 255;
        const a = data[idx + 3] ?? 255;
        if (a < alphaThreshold) continue;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < lumThreshold) {
          byteVal |= 1 << (7 - bit);
        }
      }
      packed[y * widthBytes + xByte] = byteVal;
    }
  }

  return { width, height, widthBytes, data: packed };
}

/**
 * Encodes a 1-bit monochrome bitmap into an ESC/POS `GS v 0` command stream.
 */
export function encodeMonoBitmapToEscPosRaster(
  bitmap: MonoBitmap,
  options?: EscPosRasterOptions
): Uint8Array {
  const mode = options?.mode ?? 0;
  const init = options?.init ?? true;
  const feedLines = Math.max(0, options?.feedLines ?? 4);
  const cut = options?.cut ?? true;

  const xL = bitmap.widthBytes & 0xff;
  const xH = (bitmap.widthBytes >> 8) & 0xff;
  const yL = bitmap.height & 0xff;
  const yH = (bitmap.height >> 8) & 0xff;

  const bytes: number[] = [];
  if (init) {
    bytes.push(0x1b, 0x40);
  }

  bytes.push(0x1d, 0x76, 0x30, mode, xL, xH, yL, yH);
  for (let i = 0; i < bitmap.data.length; i++) {
    bytes.push(bitmap.data[i]!);
  }

  for (let i = 0; i < feedLines; i++) {
    bytes.push(0x0a);
  }

  if (cut) {
    bytes.push(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(bytes);
}

export function rgbaToEscPosRaster(
  image: RgbaImageBuffer,
  options?: MonoBitmapOptions & EscPosRasterOptions
): Uint8Array {
  const bitmap = encodeRgbaToMonoBitmap(image, options);
  return encodeMonoBitmapToEscPosRaster(bitmap, options);
}

export function canvasToEscPosRaster(
  canvas: Canvas2DLike,
  options?: MonoBitmapOptions & EscPosRasterOptions
): Uint8Array {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("No se pudo obtener el contexto 2D del Canvas");
  }
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return rgbaToEscPosRaster(imageData, options);
}
