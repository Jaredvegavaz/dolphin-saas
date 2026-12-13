export interface DeliveryZoneRule {
  id: string;
  name: string;
  postalCodes: readonly string[];
  feeCents: number;
  freeDeliveryOverCents: number | null;
  minOrderCents: number;
  estimatedMinutes: number;
  isActive: boolean;
}

export type DeliveryZoneMatchResult =
  | {
      covered: true;
      reason: null;
      zone: DeliveryZoneRule;
      feeCents: number;
      freeDeliveryApplied: boolean;
      meetsMinOrder: boolean;
      shortfallForMinOrderCents: number;
      amountToFreeDeliveryCents: number | null;
    }
  | {
      covered: false;
      reason: "INVALID_POSTAL_CODE" | "OUT_OF_ZONE";
      zone: null;
      feeCents: 0;
      freeDeliveryApplied: false;
      meetsMinOrder: false;
      shortfallForMinOrderCents: 0;
      amountToFreeDeliveryCents: null;
    };

const POSTAL_CODE_5_REGEX = /^\d{5}$/;

export function normalizePostalCodes(
  input: string | readonly string[],
): string[] {
  const rawList = Array.isArray(input)
    ? input
    : String(input).split(/[\s,;]+/);
  const unique = new Set<string>();
  for (const token of rawList) {
    const trimmed = token.trim();
    if (POSTAL_CODE_5_REGEX.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique);
}

/**
 * Matches the first active DeliveryZone covering `postalCode` and evaluates
 * shipping fee, free-delivery threshold, and minimum-order requirements.
 */
export function matchDeliveryZoneForPostalCode(
  zones: readonly DeliveryZoneRule[],
  rawPostalCode: string,
  itemsSubtotalCents: number,
): DeliveryZoneMatchResult {
  const postalCode = rawPostalCode.trim();
  if (!POSTAL_CODE_5_REGEX.test(postalCode)) {
    return {
      covered: false,
      reason: "INVALID_POSTAL_CODE",
      zone: null,
      feeCents: 0,
      freeDeliveryApplied: false,
      meetsMinOrder: false,
      shortfallForMinOrderCents: 0,
      amountToFreeDeliveryCents: null,
    };
  }

  const safeSubtotal = Math.max(0, Math.trunc(itemsSubtotalCents));
  const matched = zones.find(
    (zone) => zone.isActive && zone.postalCodes.includes(postalCode),
  );

  if (!matched) {
    return {
      covered: false,
      reason: "OUT_OF_ZONE",
      zone: null,
      feeCents: 0,
      freeDeliveryApplied: false,
      meetsMinOrder: false,
      shortfallForMinOrderCents: 0,
      amountToFreeDeliveryCents: null,
    };
  }

  const meetsMinOrder = safeSubtotal >= matched.minOrderCents;
  const shortfallForMinOrderCents = Math.max(
    0,
    matched.minOrderCents - safeSubtotal,
  );
  const freeDeliveryApplied =
    matched.freeDeliveryOverCents !== null &&
    safeSubtotal >= matched.freeDeliveryOverCents;
  const feeCents = freeDeliveryApplied ? 0 : matched.feeCents;
  const amountToFreeDeliveryCents =
    matched.freeDeliveryOverCents !== null && !freeDeliveryApplied
      ? Math.max(0, matched.freeDeliveryOverCents - safeSubtotal)
      : null;

  return {
    covered: true,
    reason: null,
    zone: matched,
    feeCents,
    freeDeliveryApplied,
    meetsMinOrder,
    shortfallForMinOrderCents,
    amountToFreeDeliveryCents,
  };
}
