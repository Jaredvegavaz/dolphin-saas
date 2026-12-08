import { evaluateAllergyAckGate, normalizeKdsText } from "./allergies";
import type {
  KdsItemTimerState,
  KdsOrderCompletionProgress,
  KdsOrderTimerState,
  KdsOrderTrafficLevel,
  KdsPrepTargetMetadata,
  KdsRuleOrderInput,
  KdsTrafficLevel,
} from "./types";

const SLOW_COOK_REGEX = /\b(caldo|caldos|pozole|menudo|sopa|sopas|consome|birria|mole)\b/;
const DRINKS_COLD_EXTRAS_REGEX =
  /\b(agua|aguas|refresco|refrescos|coca|cerveza|cervezas|bebida|bebidas|cafe|te|postre|postres|flan|pastel|helado|extra|extras|salsa|salsas|horchata|jamaica|limonada)\b/;
const FAST_ANTOJITOS_REGEX =
  /\b(taco|tacos|quesadilla|quesadillas|sope|sopes|gordita|gorditas|tostada|tostadas|flauta|flautas|sincronizada|sincronizadas|antojito|antojitos|entrada|entradas|guacamole|papas)\b/;
const GRILL_MAIN_REGEX =
  /\b(carne|carnes|parrillada|parrilladas|alambre|alambres|torta|tortas|gringa|gringas|volcan|volcanes|paquete|paquetes|platillo|platillos|arrachera|costilla|milanesa|hamburguesa|burrito|burritos|enchilada|enchiladas|chilaquil|chilaquiles|comida|aguachile|ceviche|pescado|camaron|filete)\b/;

/**
 * Resolves effective prep target minutes using explicit item target,
 * optional category metadata rules, or sensible Spanish restaurant defaults.
 */
export function getEffectivePrepTimeMinutes(
  productName: string,
  categoryName?: string | null,
  explicitPrepTime?: number | null,
  metadata?: KdsPrepTargetMetadata
): number {
  if (
    typeof explicitPrepTime === "number" &&
    Number.isFinite(explicitPrepTime) &&
    explicitPrepTime > 0
  ) {
    return Math.round(explicitPrepTime);
  }

  if (categoryName && metadata?.categoryTargets) {
    const normalizedCat = normalizeKdsText(categoryName);
    for (const [catKey, target] of Object.entries(metadata.categoryTargets)) {
      if (normalizeKdsText(catKey) === normalizedCat && Number.isFinite(target) && target > 0) {
        return Math.round(target);
      }
    }
  }

  const fallback =
    metadata?.defaultMinutes && Number.isFinite(metadata.defaultMinutes) && metadata.defaultMinutes > 0
      ? Math.round(metadata.defaultMinutes)
      : 8;

  const combined = normalizeKdsText(`${productName} ${categoryName ?? ""}`);
  if (!combined) return fallback;

  if (SLOW_COOK_REGEX.test(combined)) return 15;
  if (DRINKS_COLD_EXTRAS_REGEX.test(combined)) return 3;
  if (FAST_ANTOJITOS_REGEX.test(combined)) return 6;
  if (GRILL_MAIN_REGEX.test(combined)) return 10;

  return fallback;
}

export function getItemCompletedQuantity(item: {
  quantity?: number | null;
  completedQuantity?: number | null;
  isReady?: boolean | null;
}): number {
  const totalQty = Math.max(1, item.quantity ?? 1);
  if (typeof item.completedQuantity === "number" && Number.isFinite(item.completedQuantity)) {
    const clamped = Math.max(0, Math.min(totalQty, Math.floor(item.completedQuantity)));
    if (clamped === 0 && item.isReady === true) {
      return totalQty;
    }
    return clamped;
  }
  return item.isReady ? totalQty : 0;
}

export function isItemFullyCompleted(item: {
  quantity?: number | null;
  completedQuantity?: number | null;
  isReady?: boolean | null;
}): boolean {
  const totalQty = Math.max(1, item.quantity ?? 1);
  return getItemCompletedQuantity(item) >= totalQty;
}

export function computeOrderCompletionProgress(order: {
  items: ReadonlyArray<{
    quantity?: number | null;
    completedQuantity?: number | null;
    isReady?: boolean | null;
  }>;
}): KdsOrderCompletionProgress {
  let completedUnits = 0;
  let totalUnits = 0;
  let completedProducts = 0;
  const totalProducts = order.items.length;

  for (const item of order.items) {
    const qty = Math.max(1, item.quantity ?? 1);
    const doneQty = getItemCompletedQuantity(item);
    totalUnits += qty;
    completedUnits += doneQty;
    if (doneQty >= qty) {
      completedProducts += 1;
    }
  }

  return {
    completedUnits,
    totalUnits,
    completedProducts,
    totalProducts,
    isAllCompleted: totalProducts > 0 && completedUnits >= totalUnits,
    hasStartedAnyUnit: completedUnits > 0,
  };
}

export function canBumpKdsOrder(
  order: Pick<KdsRuleOrderInput, "notes" | "items" | "allergyAckAt">
): { allowed: boolean; reason?: string; alerts: string[] } {
  const allergyGate = evaluateAllergyAckGate(order);
  if (!allergyGate.allowed) {
    return {
      allowed: false,
      reason: allergyGate.reason,
      alerts: allergyGate.alerts,
    };
  }
  const progress = computeOrderCompletionProgress(order);
  if (!progress.isAllCompleted) {
    return {
      allowed: false,
      reason: "Aún quedan unidades pendientes por preparar antes de marcar el pedido listo.",
      alerts: allergyGate.alerts,
    };
  }
  return { allowed: true, alerts: allergyGate.alerts };
}

export function computeItemTimerState(
  elapsedSeconds: number,
  prepTimeMinutes: number,
  isReady?: boolean | null
): KdsItemTimerState {
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  const safeTargetMin = Math.max(1, Math.round(prepTimeMinutes || 8));
  const targetSeconds = safeTargetMin * 60;
  const excessSeconds = Math.max(0, safeElapsed - targetSeconds);
  const isOverTarget = safeElapsed > targetSeconds;
  const ratio = safeElapsed / targetSeconds;

  if (isReady) {
    return {
      elapsedSeconds: safeElapsed,
      targetMinutes: safeTargetMin,
      targetSeconds,
      excessSeconds: 0,
      isOverTarget: false,
      ratio,
      level: "done",
    };
  }

  let level: KdsTrafficLevel = "green";
  if (ratio >= 1.0) {
    level = "red";
  } else if (ratio >= 0.65) {
    level = "yellow";
  }

  return {
    elapsedSeconds: safeElapsed,
    targetMinutes: safeTargetMin,
    targetSeconds,
    excessSeconds,
    isOverTarget,
    ratio,
    level,
  };
}

/**
 * Computes the order-level timer and traffic light (yellow >= 65%, red >= 100%)
 * strictly over PENDING (incomplete) items, excluding completed units.
 */
export function computeOrderTimerState(
  order: {
    createdAt: string | Date;
    items: ReadonlyArray<{
      name: string;
      categoryName?: string | null;
      quantity?: number | null;
      prepTimeMinutes?: number | null;
      isReady?: boolean | null;
      completedQuantity?: number | null;
    }>;
  },
  nowMs: number,
  metadata?: KdsPrepTargetMetadata
): KdsOrderTimerState {
  const createdMs = new Date(order.createdAt).getTime();
  const elapsedSeconds = Number.isFinite(createdMs)
    ? Math.max(0, Math.floor((nowMs - createdMs) / 1000))
    : 0;

  const allItems = order.items;
  const pendingItems = allItems.filter((i) => !isItemFullyCompleted(i));
  const referenceItems = pendingItems.length > 0 ? pendingItems : allItems;

  let targetMinutes = metadata?.defaultMinutes ?? 8;
  if (referenceItems.length > 0) {
    targetMinutes = Math.max(
      1,
      ...referenceItems.map((it) =>
        getEffectivePrepTimeMinutes(it.name, it.categoryName, it.prepTimeMinutes, metadata)
      )
    );
  }

  const targetSeconds = targetMinutes * 60;
  const excessSeconds =
    pendingItems.length > 0 ? Math.max(0, elapsedSeconds - targetSeconds) : 0;
  const isOverTarget = pendingItems.length > 0 && elapsedSeconds > targetSeconds;

  let maxRatio = 0;
  let worstLevel: KdsOrderTrafficLevel = "green";

  for (const item of pendingItems) {
    const prepMin = getEffectivePrepTimeMinutes(
      item.name,
      item.categoryName,
      item.prepTimeMinutes,
      metadata
    );
    const state = computeItemTimerState(elapsedSeconds, prepMin, false);
    if (state.ratio > maxRatio) {
      maxRatio = state.ratio;
    }
    if (state.level === "red") {
      worstLevel = "red";
    } else if (state.level === "yellow" && worstLevel !== "red") {
      worstLevel = "yellow";
    }
  }

  return {
    elapsedSeconds,
    targetMinutes,
    targetSeconds,
    excessSeconds,
    isOverTarget,
    maxRatio,
    level: worstLevel,
  };
}
