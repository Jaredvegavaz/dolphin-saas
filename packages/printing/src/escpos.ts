import { sanitizeText } from "./format";

export interface EscPosOptions {
  text: string;
  cut?: boolean;
  openCashDrawer?: boolean;
  codePage?: number;
  trailingFeedLines?: number;
  qrCodePayload?: string | null;
  qrModuleSize?: number;
}

/**
 * Emits native ESC/POS Model-2 QR code commands (`GS ( k`).
 */
export function buildEscPosQrCodeBytes(payload: string, moduleSize = 6): Uint8Array {
  const clean = sanitizeText(payload).trim();
  if (!clean) return new Uint8Array(0);

  const clampedSize = Math.max(1, Math.min(16, Math.round(moduleSize)));
  const dataBytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    dataBytes.push(clean.charCodeAt(i) & 0xff);
  }

  const storeLen = dataBytes.length + 3;
  const pL = storeLen & 0xff;
  const pH = (storeLen >> 8) & 0xff;

  return new Uint8Array([
    // Center alignment: ESC a 1
    0x1b, 0x61, 0x01,
    // Select QR Model 2
    0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,
    // Set module size
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, clampedSize,
    // Set error correction level M (49)
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31,
    // Store QR symbol data
    0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30,
    ...dataBytes,
    // Print QR symbol
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30,
    // Restore left alignment: ESC a 0 + LF
    0x1b, 0x61, 0x00, 0x0a,
  ]);
}

/**
 * Converts formatted ticket text (and optional CFDI QR payload) into an ESC/POS byte stream.
 */
export function generateEscPosBuffer(options: EscPosOptions): Uint8Array {
  const bytes: number[] = [];

  // ESC @ (Initialize) + ESC t n (Code Page, default 0 = PC437)
  bytes.push(0x1b, 0x40);
  bytes.push(0x1b, 0x74, (options.codePage ?? 0) & 0xff);

  const sanitized = sanitizeText(options.text);
  for (let i = 0; i < sanitized.length; i++) {
    const code = sanitized.charCodeAt(i);
    if (code === 10) {
      bytes.push(0x0a);
    } else if (code !== 13) {
      bytes.push(code & 0xff);
    }
  }

  if (options.qrCodePayload) {
    bytes.push(0x0a);
    const qrBytes = buildEscPosQrCodeBytes(options.qrCodePayload, options.qrModuleSize);
    for (let i = 0; i < qrBytes.length; i++) {
      bytes.push(qrBytes[i]!);
    }
  }

  const feedLines = Math.max(0, options.trailingFeedLines ?? 3);
  for (let i = 0; i < feedLines; i++) {
    bytes.push(0x0a);
  }

  // ESC p 0 25 250 (Kick cash drawer pin 2)
  if (options.openCashDrawer) {
    bytes.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  // GS V 66 0 (Partial cut with feed)
  if (options.cut !== false) {
    bytes.push(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(bytes);
}

export function bufferToBase64(buffer: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < buffer.byteLength; i++) {
    binary += String.fromCharCode(buffer[i]!);
  }
  return btoa(binary);
}

export function bufferToHex(buffer: Uint8Array): string {
  return Array.from(buffer)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
