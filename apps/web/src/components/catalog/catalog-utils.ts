import type { MenuItemType, PricelistScope, TaxCategory } from "@dolphin/db";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import type {
  CatalogCategoryDto,
  CatalogMenuItemDto,
  CatalogModifierGroupDto,
  CatalogPricelistRuleDto,
} from "./types";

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
  VARIANT: "Tamaño",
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
  if (!endsAtIso) return "Hasta que vuelva a haber";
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

/** "De 07:00 a 13:00", or null when it is sold all day. */
export function formatServiceHours(
  category: Pick<CatalogCategoryDto, "availableFromHour" | "availableUntilHour">,
): string | null {
  const { availableFromHour: from, availableUntilHour: until } = category;
  if (from <= 0 && until >= 24) return null;
  return `De ${formatHourNumber(from)} a ${formatHourNumber(until)}`;
}

/** How many options the guest picks, in plain words. */
export function describeGroupRule(
  group: Pick<CatalogModifierGroupDto, "selectionType" | "minSelect" | "maxSelect" | "isRequired">,
): string {
  const min = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
  if (group.selectionType === "SINGLE") return min > 0 ? "Obligatorio, elige 1" : "Opcional, elige 1";
  if (min === 0) return `Opcional, hasta ${group.maxSelect}`;
  return min === group.maxSelect
    ? `Obligatorio, elige ${min}`
    : `Obligatorio, de ${min} a ${group.maxSelect}`;
}

export function describeRuleEffect(
  rule: Pick<CatalogPricelistRuleDto, "computeType" | "fixedPriceCents" | "discountBps">,
): string {
  if (rule.computeType === "FIXED" && rule.fixedPriceCents !== null) {
    return `Precio fijo ${formatCentsToMxn(rule.fixedPriceCents)}`;
  }
  return rule.discountBps
    ? `${formatPercentFromBps(rule.discountBps)} de descuento`
    : "Precio normal";
}

/** Sizes replace the base price when selling, so the list shows the lowest one. */
export function formatMenuPrice(
  item: Pick<CatalogMenuItemDto, "basePriceCents" | "variants">,
): string {
  const prices = item.variants.filter((v) => v.isActive).map((v) => v.priceCents);
  if (prices.length === 0) return formatCentsToMxn(item.basePriceCents);
  const lowest = Math.min(...prices);
  const label = formatCentsToMxn(lowest);
  return prices.some((price) => price !== lowest) ? `Desde ${label}` : label;
}

export interface MenuSection {
  id: string;
  name: string;
  items: CatalogMenuItemDto[];
}

/** Dishes under their category, in menu order; the ones without category go last. */
export function groupByCategory(
  items: readonly CatalogMenuItemDto[],
  categories: readonly CatalogCategoryDto[],
): MenuSection[] {
  const known = new Set(categories.map((category) => category.id));
  return [
    ...categories.map((category) => ({
      id: category.id,
      name: category.name,
      items: items.filter((item) => item.categoryId === category.id),
    })),
    {
      id: "__none__",
      name: "Sin categoría",
      items: items.filter((item) => !item.categoryId || !known.has(item.categoryId)),
    },
  ].filter((section) => section.items.length > 0);
}
