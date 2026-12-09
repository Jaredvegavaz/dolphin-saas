import type { MenuItemType, PricelistScope, TaxCategory } from "@dolphin/db";
import { formatDateInTimezone } from "@dolphin/domain";

export const ITEM_TYPE_LABELS: Record<MenuItemType, string> = {
  CONSUMABLE: "Platillo / Bebida",
  SERVICE: "Servicio",
  COMBO: "Combo",
};

export const TAX_CATEGORY_LABELS: Record<TaxCategory, string> = {
  IVA: "IVA",
  IEPS: "IEPS",
  ISH: "ISH",
  OTHER: "Otro",
};

export const PRICELIST_SCOPE_LABELS: Record<PricelistScope, string> = {
  ALL: "Todo el menú",
  CATEGORY: "Categoría",
  ITEM: "Platillo",
  VARIANT: "Variante",
};

export const CATEGORY_COLOR_DOT_CLASSES: Record<string, string> = {
  amber: "bg-[var(--status-warning)]",
  teal: "bg-[var(--accent-secondary)]",
  coral: "bg-[var(--accent-primary)]",
  sky: "bg-[var(--accent-secondary)]",
  rose: "bg-[var(--status-danger)]",
  sage: "bg-[var(--status-available)]",
};

export const CATEGORY_COLOR_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "teal", label: "Laguna" },
  { value: "coral", label: "Coral" },
  { value: "amber", label: "Ámbar" },
  { value: "sage", label: "Salvia" },
  { value: "rose", label: "Carmesí" },
  { value: "sky", label: "Brisa" },
];

export function formatHourNumber(hour: number): string {
  const whole = Math.floor(hour);
  const mins = Math.round((hour - whole) * 60);
  const hh = String(whole).padStart(2, "0");
  const mm = String(mins).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatSnoozeRemaining(
  endsAtIso: string | null,
  timezone: string,
): string {
  if (!endsAtIso) return "Hasta reactivar";
  const formatted = formatDateInTimezone(endsAtIso, timezone, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `Hasta ${formatted}`;
}

export function formatDateTimeLocalInput(
  iso: string | null,
  timezone: string,
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const formatted = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return formatted.replace(" ", "T");
}

export function formatPercentFromBps(rateBps: number): string {
  return `${(rateBps / 100).toFixed(rateBps % 100 === 0 ? 0 : 2)}%`;
}
