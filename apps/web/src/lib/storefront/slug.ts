export const SLUG_MAX = 60;

/** What someone types for their link, as it can appear in an address. */
export function toSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_MAX);
}

/** The same, without the loose hyphens allowed while typing. */
export function finishSlug(raw: string): string {
  return toSlug(raw).replace(/^-+|-+$/g, "");
}
