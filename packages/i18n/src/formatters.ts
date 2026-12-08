import { type LocaleInput, toIntlLocale } from "./locale";

export const DEFAULT_CURRENCY = "MXN";
export const DEFAULT_TIMEZONE = "America/Mexico_City";

export interface FormatCurrencyOptions {
  locale?: LocaleInput;
  currency?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export interface FormatNumberOptions extends Intl.NumberFormatOptions {
  locale?: LocaleInput;
}

export interface FormatPercentOptions {
  locale?: LocaleInput;
  decimals?: number;
}

export interface FormatDateTimeOptions extends Intl.DateTimeFormatOptions {
  locale?: LocaleInput;
}

export type DateInput = Date | string | number;

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function toValidDate(value: DateInput): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date value: ${String(value)}`);
  }
  return date;
}

function hasDateStyleOrFields(options: Intl.DateTimeFormatOptions): boolean {
  return (
    options.dateStyle !== undefined ||
    options.weekday !== undefined ||
    options.era !== undefined ||
    options.year !== undefined ||
    options.month !== undefined ||
    options.day !== undefined
  );
}

function hasTimeStyleOrFields(options: Intl.DateTimeFormatOptions): boolean {
  return (
    options.timeStyle !== undefined ||
    options.dayPeriod !== undefined ||
    options.hour !== undefined ||
    options.minute !== undefined ||
    options.second !== undefined ||
    options.fractionalSecondDigits !== undefined
  );
}

/**
 * Formats integer cents (`Int`) as localized currency (defaults to `es-MX` and `MXN`).
 * Normalizes `-0` to `0` so zero amounts never render with a negative sign.
 */
export function formatCurrency(
  cents: number,
  options?: FormatCurrencyOptions
): string {
  const normalizedCents = normalizeZero(cents);
  const amount = normalizeZero(normalizedCents / 100);
  const intlLocale = toIntlLocale(options?.locale);
  const currency = options?.currency ?? DEFAULT_CURRENCY;
  const maxFractionDigits = options?.maximumFractionDigits;
  const minFractionDigits =
    options?.minimumFractionDigits ??
    (maxFractionDigits !== undefined && maxFractionDigits < 2
      ? maxFractionDigits
      : undefined);

  return new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency,
    ...(minFractionDigits !== undefined
      ? { minimumFractionDigits: minFractionDigits }
      : {}),
    ...(maxFractionDigits !== undefined
      ? { maximumFractionDigits: maxFractionDigits }
      : {}),
  }).format(amount);
}

/**
 * Formats a number using `Intl.NumberFormat` (defaults to `es-MX`).
 */
export function formatNumber(
  value: number,
  options?: FormatNumberOptions
): string {
  const { locale, ...intlOptions } = options ?? {};
  return new Intl.NumberFormat(toIntlLocale(locale), intlOptions).format(
    normalizeZero(value)
  );
}

/**
 * Formats integer basis points (`1600` = `16%`) as a localized percentage string.
 */
export function formatPercentFromBps(
  bps: number,
  options?: FormatPercentOptions
): string {
  const ratio = normalizeZero(normalizeZero(bps) / 10000);
  const decimals = options?.decimals;

  return new Intl.NumberFormat(toIntlLocale(options?.locale), {
    style: "percent",
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 2,
  }).format(ratio);
}

/**
 * Formats a date using `Intl.DateTimeFormat` with default `es-MX` and `America/Mexico_City`.
 */
export function formatDate(
  value: DateInput,
  options?: FormatDateTimeOptions
): string {
  const { locale, timeZone = DEFAULT_TIMEZONE, ...intlOptions } = options ?? {};
  const defaults: Intl.DateTimeFormatOptions = hasDateStyleOrFields(intlOptions)
    ? {}
    : { dateStyle: "medium" };

  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    timeZone,
    ...defaults,
    ...intlOptions,
  }).format(toValidDate(value));
}

/**
 * Formats a time using `Intl.DateTimeFormat` with default `es-MX` and `America/Mexico_City`.
 */
export function formatTime(
  value: DateInput,
  options?: FormatDateTimeOptions
): string {
  const { locale, timeZone = DEFAULT_TIMEZONE, ...intlOptions } = options ?? {};
  const defaults: Intl.DateTimeFormatOptions = hasTimeStyleOrFields(intlOptions)
    ? {}
    : { timeStyle: "short" };

  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    timeZone,
    ...defaults,
    ...intlOptions,
  }).format(toValidDate(value));
}

/**
 * Formats both date and time using `Intl.DateTimeFormat` with default `es-MX` and `America/Mexico_City`.
 */
export function formatDateTime(
  value: DateInput,
  options?: FormatDateTimeOptions
): string {
  const { locale, timeZone = DEFAULT_TIMEZONE, ...intlOptions } = options ?? {};
  const hasExplicitFormatting =
    hasDateStyleOrFields(intlOptions) || hasTimeStyleOrFields(intlOptions);
  const defaults: Intl.DateTimeFormatOptions = hasExplicitFormatting
    ? {}
    : { dateStyle: "medium", timeStyle: "short" };

  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    timeZone,
    ...defaults,
    ...intlOptions,
  }).format(toValidDate(value));
}
