/** Colours a restaurant can choose for its page. Each one is defined in `storefront-brand.css`. */
export const BRAND_COLORS = [
  { id: "jade", label: "Jade" },
  { id: "marino", label: "Azul marino" },
  { id: "vino", label: "Vino" },
  { id: "terracota", label: "Terracota" },
  { id: "mostaza", label: "Mostaza" },
  { id: "rosa", label: "Rosa mexicano" },
  { id: "morado", label: "Morado" },
  { id: "negro", label: "Negro" },
] as const;

export type BrandColorId = (typeof BRAND_COLORS)[number]["id"];

export const DEFAULT_BRAND_COLOR: BrandColorId = "jade";

export function isBrandColor(value: unknown): value is BrandColorId {
  return BRAND_COLORS.some((color) => color.id === value);
}

export function toBrandColor(value: string | null | undefined): BrandColorId {
  return isBrandColor(value) ? value : DEFAULT_BRAND_COLOR;
}

/** One or two letters that stand for the restaurant while it has no logo. */
export function brandInitials(name: string): string {
  const words = name.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  const main = words.filter((word) => word.length > 2 || words.length === 1);
  return (main.length > 0 ? main : words)
    .slice(0, 2)
    .map((word) => word[0]!.toLocaleUpperCase("es-MX"))
    .join("");
}

/** Turns what people paste (a link, "@user" or the name alone) into the account name. */
export function socialAccount(raw: string, site: "instagram.com" | "facebook.com"): string {
  const text = raw.trim().replace(/^@/, "");
  const withoutSite = text.replace(
    new RegExp(`^(?:https?://)?(?:www\\.|m\\.)?${site.replace(".", "\\.")}/`, "i"),
    "",
  );
  return withoutSite.split(/[/?#]/)[0] ?? "";
}

export const SOCIAL_ACCOUNT_REGEX = /^[A-Za-z0-9._-]{2,80}$/;

export function instagramUrl(account: string): string {
  return `https://www.instagram.com/${encodeURIComponent(account)}/`;
}

export function facebookUrl(account: string): string {
  return `https://www.facebook.com/${encodeURIComponent(account)}`;
}

/** Ten Mexican digits, however they were written; anything else is returned as typed. */
export function whatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.replace(/^(?:521|52)(?=\d{10}$)/, "") : digits;
}

export function whatsappUrl(tenDigits: string): string {
  return `https://wa.me/52${tenDigits}`;
}
