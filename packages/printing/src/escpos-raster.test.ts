import { describe, expect, it } from "vitest";
import {
  buildEscPosQrCodeBytes,
  generateEscPosBuffer,
  bufferToBase64,
  bufferToHex,
} from "./escpos";
import {
  encodeRgbaToMonoBitmap,
  encodeMonoBitmapToEscPosRaster,
  rgbaToEscPosRaster,
  canvasToEscPosRaster,
  type Canvas2DLike,
} from "./raster";

describe("ESC/POS and 1-bit raster bitmap encoder", () => {
  it("encodes ESC/POS text, native QR code, cash drawer pulse, and partial cut", () => {
    const buf = generateEscPosBuffer({
      text: "Hola\r\nMundo",
      qrCodePayload: "https://factura.ejemplo.mx/X9K2M",
      openCashDrawer: true,
      cut: true,
    });

    expect(buf[0]).toBe(0x1b);
    expect(buf[1]).toBe(0x40);
    // Contains GS ( k QR command
    const hex = bufferToHex(buf);
    expect(hex).toContain("1d286b");
    // Contains cash drawer ESC p 0 25 250
    expect(hex).toContain("1b700019fa");
    // Ends with partial cut GS V 66 0
    expect(hex.endsWith("1d564200")).toBe(true);

    expect(Buffer.from(bufferToBase64(buf), "base64")).toEqual(Buffer.from(buf));
    expect(buildEscPosQrCodeBytes("   ")).toHaveLength(0);
  });

  it("packs RGBA pixels into MSB-first 1-bit monochrome bitmap and emits GS v 0 raster command", () => {
    // 10x2 image (widthBytes = ceil(10 / 8) = 2)
    // Row 0: black at x=0, white at x=1..6, black at x=7, transparent black at x=8, black at x=9
    const pixels = new Uint8ClampedArray(10 * 2 * 4).fill(255);
    const setPixel = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
      const i = (y * 10 + x) * 4;
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = a;
    };

    setPixel(0, 0, 0, 0, 0, 255); // bit 7 -> 128
    setPixel(7, 0, 0, 0, 0, 255); // bit 0 -> 1 => byte 0 = 0x81
    setPixel(8, 0, 0, 0, 0, 0); // transparent -> white (0)
    setPixel(9, 0, 10, 10, 10, 255); // bit 6 -> 64 => byte 1 = 0x40

    const bitmap = encodeRgbaToMonoBitmap({ width: 10, height: 2, data: pixels });
    expect(bitmap.widthBytes).toBe(2);
    expect(Array.from(bitmap.data)).toEqual([0x81, 0x40, 0x00, 0x00]);

    const raster = encodeMonoBitmapToEscPosRaster(bitmap, { feedLines: 2, cut: true });
    // ESC @ (2) + GS v 0 0 xL xH yL yH (8) + data (4) + feeds (2) + cut (4) = 20 bytes
    expect(raster).toHaveLength(20);
    expect(Array.from(raster.slice(0, 10))).toEqual([
      0x1b, 0x40,
      0x1d, 0x76, 0x30, 0x00,
      0x02, 0x00, 0x02, 0x00,
    ]);
    expect(Array.from(raster.slice(10, 14))).toEqual([0x81, 0x40, 0x00, 0x00]);
    expect(Array.from(raster.slice(14))).toEqual([0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00]);

    const direct = rgbaToEscPosRaster({ width: 10, height: 2, data: pixels }, { init: false, cut: false, feedLines: 0 });
    expect(Array.from(direct.slice(0, 8))).toEqual([0x1d, 0x76, 0x30, 0x00, 0x02, 0x00, 0x02, 0x00]);
    expect(direct).toHaveLength(12);
  });

  it("supports Canvas2DLike adapters and rejects invalid dimensions or missing context", () => {
    const opaqueBlack = new Uint8Array(8 * 4);
    for (let i = 0; i < 8; i++) {
      opaqueBlack[i * 4 + 3] = 255;
    }
    const fakeCanvas: Canvas2DLike = {
      width: 8,
      height: 1,
      getContext: () => ({
        getImageData: () => ({
          width: 8,
          height: 1,
          data: opaqueBlack,
        }),
      }),
    };

    const raster = canvasToEscPosRaster(fakeCanvas, { feedLines: 0, cut: false });
    expect(raster[10]).toBe(0xff);

    const noCtxCanvas: Canvas2DLike = { width: 8, height: 1, getContext: () => null };
    expect(() => canvasToEscPosRaster(noCtxCanvas)).toThrow();
    expect(() => encodeRgbaToMonoBitmap({ width: 0, height: 1, data: new Uint8Array(0) })).toThrow();
    expect(() => encodeRgbaToMonoBitmap({ width: 4, height: 4, data: new Uint8Array(4) })).toThrow();
  });
});
