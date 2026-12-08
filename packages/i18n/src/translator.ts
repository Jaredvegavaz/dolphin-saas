import { type Locale, resolveLocale } from "./locale";
import { enMessages } from "./locales/en";
import { esMxMessages } from "./locales/es-MX";
import type { MessageKey, Messages, TranslateParams } from "./types";

export { resolveLocale };

const MESSAGES_BY_LOCALE: Record<Locale, Messages> = {
  "es-MX": esMxMessages,
  en: enMessages,
};

export interface Translator {
  readonly locale: Locale;
  readonly t: (key: MessageKey, params?: TranslateParams) => string;
}

/**
 * Returns the full message catalog for the resolved locale.
 */
export function getMessages(locale?: string | null): Messages {
  const resolved = resolveLocale(locale);
  return MESSAGES_BY_LOCALE[resolved];
}

function lookupMessage(messages: Messages, key: string): string | undefined {
  const segments = key.split(".");
  let current: unknown = messages;

  for (const segment of segments) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) {
    return template;
  }

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) {
      return match;
    }
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * Creates a translator bound to the resolved locale with `{param}` interpolation
 * and safe fallback to `es-MX` (and ultimately the key string) if lookup fails.
 */
export function createTranslator(locale?: string | null): Translator {
  const resolved = resolveLocale(locale);
  const primaryMessages = MESSAGES_BY_LOCALE[resolved];

  return {
    locale: resolved,
    t(key: MessageKey, params?: TranslateParams): string {
      const template =
        lookupMessage(primaryMessages, key) ??
        lookupMessage(esMxMessages, key) ??
        key;
      return interpolate(template, params);
    },
  };
}
