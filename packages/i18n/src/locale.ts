import { z } from "zod";

export const LocaleSchema = z.enum(["es-MX", "en"]);
export type Locale = z.infer<typeof LocaleSchema>;

/**
 * Accepts canonical `Locale` values plus regional variants such as `"en-US"` or `"es"`.
 */
export type LocaleInput = Locale | "en-US" | "es" | (string & {});

export const DEFAULT_LOCALE: Locale = "es-MX";

const INTL_LOCALE_MAP: Record<Locale, string> = {
  "es-MX": "es-MX",
  en: "en-US",
};

/**
 * Normalizes any incoming locale string (e.g. `"en-US"`, `"en"`, `"es"`, `"es-MX"`)
 * to a canonical `Locale`, falling back to `DEFAULT_LOCALE` (`"es-MX"`).
 */
export function resolveLocale(locale?: string | null): Locale {
  if (!locale) {
    return DEFAULT_LOCALE;
  }

  const normalized = locale.trim().toLowerCase().replace(/_/g, "-");
  if (normalized === "en" || normalized.startsWith("en-")) {
    return "en";
  }
  if (normalized === "es" || normalized.startsWith("es-")) {
    return "es-MX";
  }

  return DEFAULT_LOCALE;
}

/**
 * Maps a canonical or input locale string to a BCP 47 tag suitable for `Intl` APIs.
 */
export function toIntlLocale(locale?: string | null): string {
  return INTL_LOCALE_MAP[resolveLocale(locale)];
}
