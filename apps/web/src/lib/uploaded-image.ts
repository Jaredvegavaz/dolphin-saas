/** Photos arrive already reduced by the browser; this is the limit the server accepts. */
export const IMAGE_MAX_BYTES = 700 * 1024;

const PATH_PREFIX = "/api/images/";
const PATH_REGEX = /^\/api\/images\/([a-z0-9]{10,40})$/;

export function uploadedImagePath(id: string): string {
  return `${PATH_PREFIX}${id}`;
}

/** The photo a path points to, or null when it is a link to somewhere else. */
export function uploadedImageId(path: string | null | undefined): string | null {
  return PATH_REGEX.exec(path ?? "")?.[1] ?? null;
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

/** Reads the real format from the file itself; its name and declared type can say anything. */
export function detectImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}
