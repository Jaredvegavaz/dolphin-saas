import { normalizeKdsText } from "./allergies";
import {
  computeOrderCompletionProgress,
  computeOrderTimerState,
  getEffectivePrepTimeMinutes,
  getItemCompletedQuantity,
  isItemFullyCompleted,
} from "./timers";
import type {
  KdsChannelBadgeType,
  KdsHistoryLifecycleState,
  KdsPendingDishTotal,
  KdsPendingWorkloadSummary,
  KdsPrepTargetMetadata,
  KdsPriorityAlert,
  KdsRuleOrderInput,
  KdsWaiterAndChannelInfo,
  KdsWhatToCookNowResult,
} from "./types";

function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function getOrderWaiterAndChannel(order: KdsRuleOrderInput): KdsWaiterAndChannelInfo {
  const orderType = order.type ?? "DINE_IN";
  const waiterName = order.createdBy?.name?.trim() || null;

  if (orderType === "DINE_IN") {
    const rawTable = order.tableNumber?.trim() || order.account?.table?.name?.trim() || "";
    let displayTitle = `Mesa #${order.orderNumber}`;
    if (rawTable) {
      displayTitle = /^mesa\b/i.test(rawTable) ? rawTable : `Mesa ${rawTable}`;
    }

    return {
      displayTitle,
      channelLabel: "Para aquí",
      channelBadgeType: "dine_in",
      waiterName: waiterName || "Mesero",
      canPingWaiter: true,
    };
  }

  const combinedMeta = normalizeKdsText(
    `${order.paymentMethod ?? ""} ${order.notes ?? ""} ${order.customerName ?? ""}`
  );

  let channelLabel = orderType === "PICKUP" ? "Para llevar" : "A domicilio";
  let channelBadgeType: KdsChannelBadgeType = orderType === "PICKUP" ? "pickup" : "delivery";

  if (/(^|[^a-z0-9])rappi([^a-z0-9]|$)/.test(combinedMeta)) {
    channelLabel = "Rappi";
    channelBadgeType = "rappi";
  } else if (/(^|[^a-z0-9])uber([^a-z0-9]|$)/.test(combinedMeta)) {
    channelLabel = "Uber Eats";
    channelBadgeType = "uber";
  } else if (/(^|[^a-z0-9])didi([^a-z0-9]|$)/.test(combinedMeta)) {
    channelLabel = "DiDi Food";
    channelBadgeType = "didi";
  }

  const cleanCustomer = order.customerName?.trim() || "";
  const displayTitle = cleanCustomer
    ? `${cleanCustomer} · Pedido #${order.orderNumber}`
    : `Pedido #${order.orderNumber}`;

  const isExternalPlatform =
    channelBadgeType === "rappi" || channelBadgeType === "uber" || channelBadgeType === "didi";

  return {
    displayTitle,
    channelLabel,
    channelBadgeType,
    waiterName,
    canPingWaiter: Boolean(waiterName) && !isExternalPlatform,
  };
}

export function computeOperationalPriorities(
  activeOrders: readonly KdsRuleOrderInput[],
  nowMs: number,
  metadata?: KdsPrepTargetMetadata
): KdsPriorityAlert[] {
  const candidates = activeOrders.filter((order) => {
    const isActiveStatus =
      order.status === "NEW" || order.status === "ACCEPTED" || order.status === "PREPARING";
    if (!isActiveStatus) return false;
    return order.items.some((item) => !isItemFullyCompleted(item));
  });

  const alerts: Array<KdsPriorityAlert & { createdMs: number; slackSeconds: number }> =
    candidates.map((order) => {
      const createdMs = new Date(order.createdAt).getTime() || 0;
      const timer = computeOrderTimerState(order, nowMs, metadata);
      const progress = computeOrderCompletionProgress(order);
      const isInPreparation =
        order.status === "PREPARING" ||
        progress.hasStartedAnyUnit ||
        Boolean(order.recalledAt);

      const pendingItems = order.items
        .filter((it) => !isItemFullyCompleted(it))
        .map((it) => ({
          item: it,
          prepMin: getEffectivePrepTimeMinutes(
            it.name,
            it.categoryName,
            it.prepTimeMinutes,
            metadata
          ),
          remainingQty: Math.max(1, (it.quantity ?? 1) - getItemCompletedQuantity(it)),
        }))
        .sort((a, b) => {
          if (b.prepMin !== a.prepMin) return b.prepMin - a.prepMin;
          return b.remainingQty - a.remainingQty;
        });

      const lead = pendingItems[0];
      const channel = getOrderWaiterAndChannel(order);
      const slackSeconds = timer.targetSeconds - timer.elapsedSeconds;

      const stateLabel = isInPreparation ? "En preparación" : "Pendiente";
      let reasonLabel = `${stateLabel} · Dentro de meta · Motivo: menor margen restante antes de superar la meta (${formatDurationMMSS(Math.max(0, slackSeconds))})`;

      if (timer.isOverTarget) {
        reasonLabel = `${stateLabel} · Motivo: ya superó su meta de ${formatDurationMMSS(timer.targetSeconds)} por +${formatDurationMMSS(timer.excessSeconds)}`;
      } else if (timer.level === "yellow") {
        reasonLabel = `${stateLabel} · Próximo a vencer · Motivo: menor margen restante (${formatDurationMMSS(Math.max(0, slackSeconds))})`;
      }

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        displayTitle: channel.displayTitle,
        affectedDishSummary: lead ? `${lead.remainingQty}× ${lead.item.name}` : "Pedido activo",
        pendingUnitsCount: progress.totalUnits - progress.completedUnits,
        elapsedSeconds: timer.elapsedSeconds,
        targetMinutes: timer.targetMinutes,
        targetSeconds: timer.targetSeconds,
        excessSeconds: timer.excessSeconds,
        level: timer.level,
        isInPreparation,
        reasonLabel,
        createdMs,
        slackSeconds,
      };
    });

  alerts.sort((a, b) => {
    const aPrepLate = a.isInPreparation && a.level === "red" ? 1 : 0;
    const bPrepLate = b.isInPreparation && b.level === "red" ? 1 : 0;
    if (aPrepLate !== bPrepLate) return bPrepLate - aPrepLate;

    const aLate = a.level === "red" ? 1 : 0;
    const bLate = b.level === "red" ? 1 : 0;
    if (aLate !== bLate) return bLate - aLate;

    if (a.level === "red" && b.level === "red" && a.excessSeconds !== b.excessSeconds) {
      return b.excessSeconds - a.excessSeconds;
    }

    if (a.isInPreparation !== b.isInPreparation) {
      return a.isInPreparation ? -1 : 1;
    }

    if (a.slackSeconds !== b.slackSeconds) {
      return a.slackSeconds - b.slackSeconds;
    }
    return a.createdMs - b.createdMs;
  });

  return alerts.map((item) => ({
    orderId: item.orderId,
    orderNumber: item.orderNumber,
    displayTitle: item.displayTitle,
    affectedDishSummary: item.affectedDishSummary,
    pendingUnitsCount: item.pendingUnitsCount,
    elapsedSeconds: item.elapsedSeconds,
    targetMinutes: item.targetMinutes,
    targetSeconds: item.targetSeconds,
    excessSeconds: item.excessSeconds,
    level: item.level,
    isInPreparation: item.isInPreparation,
    reasonLabel: item.reasonLabel,
  }));
}

export function computeWhatToCookNow(
  activeOrders: readonly KdsRuleOrderInput[],
  nowMs: number,
  metadata?: KdsPrepTargetMetadata
): KdsWhatToCookNowResult {
  const alerts = computeOperationalPriorities(activeOrders, nowMs, metadata);
  const primary = alerts[0];
  if (!primary) {
    return {
      headline: "Nada urgente — cocina al corriente",
      subtext:
        "Cuando entre un pedido nuevo, aquí aparecerá la prioridad ordenada por meta y antigüedad.",
      priorityOrderId: null,
      isLate: false,
      alerts: [],
    };
  }

  const secondary = alerts[1];
  const primaryText = `${primary.affectedDishSummary} (${primary.displayTitle})`;
  const headline = secondary
    ? `${primaryText} + ${secondary.affectedDishSummary} (${secondary.displayTitle})`
    : primaryText;

  const lateAlerts = alerts.filter((a) => a.level === "red");
  let subtext =
    "Calculado por tiempo de cocción: lo que tarda más se dispara primero, para que todo salga junto.";

  const firstLate = lateAlerts[0];
  if (lateAlerts.length === 1 && firstLate) {
    subtext = `${firstLate.displayTitle} lleva ${formatDurationMMSS(firstLate.elapsedSeconds)} frente a su meta de ${firstLate.targetMinutes} min (+${formatDurationMMSS(firstLate.excessSeconds)} de exceso).`;
  } else if (lateAlerts.length > 1 && secondary) {
    subtext = `${lateAlerts.length} pedidos superaron su tiempo objetivo: priorizando ${primary.displayTitle} (+${formatDurationMMSS(primary.excessSeconds)}) y ${secondary.displayTitle} (+${formatDurationMMSS(secondary.excessSeconds)}).`;
  }

  return {
    headline,
    subtext,
    priorityOrderId: primary.orderId,
    isLate: primary.level === "red",
    alerts,
  };
}

export function computePendingDishTotals(
  activeOrders: readonly KdsRuleOrderInput[]
): KdsPendingDishTotal[] {
  const map = new Map<string, { quantity: number; orderIds: Set<string> }>();

  for (const order of activeOrders) {
    if (order.status !== "NEW" && order.status !== "ACCEPTED" && order.status !== "PREPARING") {
      continue;
    }

    for (const item of order.items) {
      if (isItemFullyCompleted(item)) continue;
      const name = item.name.trim();
      if (!name) continue;
      const totalQty = Math.max(1, item.quantity ?? 1);
      const doneQty = getItemCompletedQuantity(item);
      const remainingQty = Math.max(0, totalQty - doneQty);
      if (remainingQty <= 0) continue;

      const existing = map.get(name);
      if (existing) {
        existing.quantity += remainingQty;
        existing.orderIds.add(order.id);
      } else {
        map.set(name, { quantity: remainingQty, orderIds: new Set([order.id]) });
      }
    }
  }

  return Array.from(map.entries())
    .map(([name, data]) => ({
      name,
      quantity: data.quantity,
      orderIds: Array.from(data.orderIds),
    }))
    .sort((a, b) => {
      if (b.quantity !== a.quantity) return b.quantity - a.quantity;
      return a.name.localeCompare(b.name, "es-MX");
    });
}

export function computePendingWorkloadSummary(
  activeOrders: readonly KdsRuleOrderInput[]
): KdsPendingWorkloadSummary {
  const validOrders = activeOrders.filter(
    (order) =>
      (order.status === "NEW" || order.status === "ACCEPTED" || order.status === "PREPARING") &&
      order.items.some((it) => !isItemFullyCompleted(it))
  );

  const dishTotals = computePendingDishTotals(validOrders);
  const pendingUnitsCount = dishTotals.reduce((acc, d) => acc + d.quantity, 0);

  return {
    pendingOrdersCount: validOrders.length,
    pendingUnitsCount,
    dishTotals,
  };
}

export function getOrderHistoryLifecycleState(
  order: Pick<
    KdsRuleOrderInput,
    "status" | "readyAt" | "claimedAt" | "pickedUpAt" | "deliveredAt" | "recalledAt"
  >
): KdsHistoryLifecycleState {
  if (order.status === "CANCELLED") {
    return { code: "CANCELLED", label: "Cancelado" };
  }
  if (order.status === "DELIVERED") {
    return { code: "DELIVERED", label: "Entregado al cliente" };
  }
  if (order.status === "NEW" || order.status === "ACCEPTED" || order.status === "PREPARING") {
    return { code: "RECALLED_ACTIVE", label: "Regresado a preparación" };
  }
  if (order.pickedUpAt) {
    return { code: "PHYSICALLY_PICKED_UP", label: "Recogido físicamente" };
  }
  if (order.claimedAt) {
    return { code: "WAITER_CLAIMED", label: "Mesero en camino (aviso recibido)" };
  }
  return { code: "READY_WAITING", label: "Listo · Esperando recogida" };
}
