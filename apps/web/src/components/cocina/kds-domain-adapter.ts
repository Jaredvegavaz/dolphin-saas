import {
  applyPendingKdsMutations,
  evaluateAllergyAckGate,
  extractAllergyAlerts,
  extractItemCustomizations,
  getEffectivePrepTimeMinutes,
  hasMedicalAllergy,
  type KdsOfflineActionType,
  type KdsOrderSnapshot,
  type KdsRuleOrderInput,
  type QueuedMutation,
  type StorageAdapter,
} from "@dolphin/domain";
import { isKitchenLineDone } from "@/lib/kitchen-lines";
import { mapPrismaKdsStatusToDomain } from "@/schemas/kds";
import type { KdsTicketDto, KdsTicketLineDto } from "./types";

export function toDomainKdsServiceType(
  serviceType: KdsTicketDto["serviceType"],
): "DINE_IN" | "PICKUP" | "DELIVERY" {
  switch (serviceType) {
    case "DINE_IN":
      return "DINE_IN";
    case "TAKEOUT":
      return "PICKUP";
    case "DELIVERY":
      return "DELIVERY";
  }
}

function buildLineNotesForDomain(line: KdsTicketLineDto): string | null {
  const parts: string[] = [];
  if (line.kitchenNote) parts.push(line.kitchenNote);
  if (line.customerNote) parts.push(line.customerNote);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function splitMedicalNotes(note: string | null): string[] {
  return (note ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter((part) => hasMedicalAllergy(part));
}

export function toDomainKdsOrder(ticket: KdsTicketDto): KdsRuleOrderInput {
  const activeLines = ticket.lines;

  // The customer note also carries the address or how it is paid: only its allergy concerns cooks.
  const combinedOrderNotes = [
    ...new Set([ticket.kitchenNote?.trim(), ...splitMedicalNotes(ticket.customerNote)]),
  ]
    .filter(Boolean)
    .join(" · ");

  const hasExplicitFlag = ticket.hasAllergy;
  const noteHasMedical = hasMedicalAllergy(combinedOrderNotes);
  const lineHasMedical = activeLines.some(
    (line) =>
      hasMedicalAllergy(line.kitchenNote) ||
      hasMedicalAllergy(line.customerNote) ||
      line.modifiers.some((m) => hasMedicalAllergy(m)),
  );

  const syntheticOrderNotes =
    hasExplicitFlag && !noteHasMedical && !lineHasMedical
      ? ticket.kitchenNote?.trim()
        ? `Alerta médica de alergia: ${ticket.kitchenNote.trim()}`
        : "Alergia sin detalle: confirma con quien tomó el pedido"
      : combinedOrderNotes || null;

  return {
    id: ticket.id,
    orderNumber: ticket.dailyFolio,
    type: toDomainKdsServiceType(ticket.serviceType),
    tableNumber: ticket.tableName,
    customerName: ticket.customerName,
    notes: syntheticOrderNotes,
    status: mapPrismaKdsStatusToDomain(ticket.kdsStatus, ticket.state),
    paymentMethod: ticket.source === "DELIVERY_APP" ? ticket.customerNote ?? ticket.source : null,
    allergyAckAt: ticket.allergyAckAtIso,
    createdAt: ticket.createdAtIso,
    readyAt: ticket.readyAtIso,
    claimedAt: ticket.claimedAtIso,
    deliveredAt: ticket.deliveredAtIso,
    items: activeLines.map((line) => ({
      id: line.id,
      name: line.productNameSnapshot,
      categoryName: line.categoryName,
      quantity: Math.max(1, Math.round(line.qty)),
      completedQuantity: Math.max(0, Math.round(line.completedQty)),
      isReady: isKitchenLineDone(line),
      prepTimeMinutes: getEffectivePrepTimeMinutes(
        line.productNameSnapshot,
        line.categoryName,
        line.prepTimeMinutes,
      ),
      notes: buildLineNotesForDomain(line),
      selectedModifiers: line.modifiers.map((name) => ({ name })),
    })),
    createdBy: ticket.waiterName ? { name: ticket.waiterName } : null,
    account: ticket.tableName
      ? { table: { name: ticket.tableName } }
      : null,
  };
}

export function getTicketAllergyState(ticket: KdsTicketDto): {
  hasAllergy: boolean;
  isAcknowledged: boolean;
  blocked: boolean;
  alerts: string[];
  reason?: string;
} {
  const domainOrder = toDomainKdsOrder(ticket);
  const gate = evaluateAllergyAckGate(domainOrder);
  const alerts = extractAllergyAlerts(domainOrder);
  const hasAllergy = gate.hasAllergies || ticket.hasAllergy;
  const isAcknowledged = Boolean(ticket.allergyAckAtIso);

  return {
    hasAllergy,
    isAcknowledged,
    blocked: hasAllergy && !isAcknowledged,
    alerts:
      alerts.length > 0
        ? alerts
        : hasAllergy && ticket.kitchenNote
          ? [ticket.kitchenNote]
          : hasAllergy
            ? ["Alerta médica de alergia"]
            : [],
    reason: gate.reason,
  };
}

export function getLineCustomizations(line: KdsTicketLineDto): string[] {
  return extractItemCustomizations({
    notes: [line.kitchenNote, line.customerNote]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" · "),
    selectedModifiers: line.modifiers.map((name) => ({ name })),
  });
}

export function createBrowserLocalStorageAdapter(): StorageAdapter {
  return {
    getItem: (key) => {
      if (typeof window === "undefined") return null;
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Ignore storage quota errors in restricted webviews.
      }
    },
    removeItem: (key) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors.
      }
    },
  };
}

function mapSnapshotStatusToPrisma(
  snapshot: KdsOrderSnapshot,
  fallback: KdsTicketDto["kdsStatus"],
): KdsTicketDto["kdsStatus"] {
  if (snapshot.pickedUpAt) return "DELIVERED";
  switch (snapshot.status) {
    case "NEW":
    case "ACCEPTED":
      return "PENDING";
    case "PREPARING":
      return "IN_PREP";
    case "READY":
      return "READY";
    case "DELIVERED":
      return "DELIVERED";
    default:
      return fallback;
  }
}

export function applyOptimisticQueueToTickets(
  tickets: readonly KdsTicketDto[],
  queue: ReadonlyArray<QueuedMutation<KdsOfflineActionType, Record<string, unknown>>>,
): KdsTicketDto[] {
  if (queue.length === 0) {
    return [...tickets];
  }

  const snapshots: Array<KdsOrderSnapshot & { _ticket: KdsTicketDto }> = tickets.map(
    (ticket) => ({
      id: ticket.id,
      orderNumber: ticket.dailyFolio,
      status: mapPrismaKdsStatusToDomain(ticket.kdsStatus, ticket.state),
      createdAt: ticket.createdAtIso,
      updatedAt: ticket.updatedAtIso,
      readyAt: ticket.readyAtIso,
      allergyAckAt: ticket.allergyAckAtIso,
      claimedAt: ticket.claimedAtIso,
      claimedByName: ticket.claimedByName,
      pickedUpAt: ticket.deliveredAtIso,
      items: ticket.lines.map((line) => ({
        id: line.id,
        name: line.productNameSnapshot,
        quantity: Math.max(1, Math.round(line.qty)),
        completedQuantity: Math.max(0, Math.round(line.completedQty)),
        isReady: isKitchenLineDone(line),
      })),
      _ticket: ticket,
    }),
  );

  const mutated = applyPendingKdsMutations(snapshots, queue);

  return mutated.map((snap) => {
    const base = snap._ticket;
    const nextKdsStatus = mapSnapshotStatusToPrisma(snap, base.kdsStatus);
    const snapItemsById = new Map(snap.items.map((item) => [item.id, item]));

    return {
      ...base,
      kdsStatus: nextKdsStatus,
      allergyAckAtIso: snap.allergyAckAt ?? null,
      readyAtIso: snap.readyAt ?? null,
      deliveredAtIso: snap.pickedUpAt ?? base.deliveredAtIso,
      lines: base.lines.map((line) => {
        const snapItem = snapItemsById.get(line.id);
        if (!snapItem) return line;
        const nextCompleted = snapItem.completedQuantity ?? line.completedQty;
        const nextItemStatus = snapItem.isReady
          ? nextKdsStatus === "DELIVERED"
            ? "DELIVERED"
            : "READY"
          : nextCompleted > 0 || nextKdsStatus === "IN_PREP"
            ? "IN_PREP"
            : line.kdsItemStatus;
        return {
          ...line,
          completedQty: nextCompleted,
          kdsItemStatus: nextItemStatus,
        };
      }),
    };
  });
}
