import type { DishEventType, OrderAdjustmentKind, PosOrderSource } from "@dolphin/db";
import { formatMxn } from "@/components/pos/types";

export type OrderTimelineTone = "neutral" | "good" | "warning";

/** One line of the story of a bill, ready to show. */
export interface OrderTimelineStep {
  atIso: string;
  title: string;
  detail: string | null;
  tone: OrderTimelineTone;
}

export interface TimelineDishEvent {
  type: DishEventType;
  at: Date;
  qty: number;
  dish: string;
  employeeName: string | null;
  recordedByName: string | null;
  stationName: string | null;
}

export interface TimelinePayment {
  at: Date;
  amountCents: number;
  tipCents: number;
  methodName: string;
  employeeName: string | null;
}

export interface TimelineNote {
  at: Date;
  kind: "PRE_BILL" | "TRANSFER" | "SPLIT" | "VOID" | "REFUND";
  actorName: string | null;
  detail: string | null;
}

/** Something that made the bill cheaper, with its reason. */
export interface TimelineAdjustment {
  at: Date;
  kind: OrderAdjustmentKind;
  actorName: string | null;
  description: string | null;
  amountCents: number;
  discountBps: number | null;
  reason: string | null;
  approvedByName: string | null;
}

export interface OrderTimelineInput {
  openedAt: Date;
  openedByName: string | null;
  source: PosOrderSource;
  isRefund: boolean;
  /** Set when this bill came out of dividing another one. */
  splitFromOrderNumber: string | null;
  dishEvents: readonly TimelineDishEvent[];
  payments: readonly TimelinePayment[];
  notes: readonly TimelineNote[];
  adjustments: readonly TimelineAdjustment[];
}

const CUSTOMER_OPENED: Partial<Record<PosOrderSource, string>> = {
  MOBILE_QR: "El cliente pidió desde su mesa",
  STOREFRONT: "Llegó el pedido de la tienda en línea",
  DELIVERY_APP: "Llegó el pedido de la app de entregas",
};

const NOTE_TITLES: Record<TimelineNote["kind"], { named: string; unnamed: string }> = {
  PRE_BILL: { named: "pidió la cuenta", unnamed: "Se pidió la cuenta" },
  TRANSFER: { named: "cambió la cuenta de mesa", unnamed: "La cuenta cambió de mesa" },
  SPLIT: { named: "dividió la cuenta", unnamed: "Se dividió la cuenta" },
  VOID: { named: "anuló la cuenta", unnamed: "Se anuló la cuenta" },
  REFUND: { named: "hizo una devolución", unnamed: "Se hizo una devolución" },
};

function openedTitle(input: OrderTimelineInput): string {
  const { openedByName: name } = input;
  if (input.isRefund) return name ? `${name} hizo la devolución` : "Se hizo la devolución";
  if (input.splitFromOrderNumber) return `Se separó de la cuenta ${input.splitFromOrderNumber}`;
  const byCustomer = CUSTOMER_OPENED[input.source];
  if (byCustomer) return byCustomer;
  return name ? `${name} abrió la cuenta` : "Se abrió la cuenta";
}

function dishTitle(event: TimelineDishEvent): string {
  const { employeeName: name } = event;
  const kitchen = event.stationName ?? "La cocina";
  switch (event.type) {
    case "SENT":
      return name ? `${name} mandó el pedido a cocina` : "El pedido llegó a cocina";
    case "STARTED":
      return `${kitchen} empezó a preparar`;
    case "TAKEN":
      return name ? `${name} tomó` : `${kitchen} tomó`;
    case "RELEASED":
      return name ? `${name} soltó` : "Se soltó";
    case "ASSIGNED":
      return `${event.recordedByName ?? "Dolphin"} le asignó a ${name ?? "alguien más"}`;
    case "READY":
      // Without a name the credit is the kitchen's: the bill never invents a cook.
      return name ? `${name} terminó` : `Quedó listo en ${event.stationName ?? "la cocina"}`;
    case "DELIVERED":
      return name ? `${name} llevó los platillos` : "Se entregó";
    case "REOPENED":
      return "Regresó a preparación";
    case "CANCELLED":
      return name ? `${name} canceló` : "Se canceló";
  }
}

function dishTone(type: DishEventType): OrderTimelineTone {
  if (type === "READY" || type === "DELIVERED") return "good";
  return type === "REOPENED" || type === "CANCELLED" ? "warning" : "neutral";
}

function describeDishes(events: readonly TimelineDishEvent[]): string {
  const qtyByDish = new Map<string, number>();
  for (const event of events) {
    qtyByDish.set(event.dish, (qtyByDish.get(event.dish) ?? 0) + event.qty);
  }
  return [...qtyByDish].map(([dish, qty]) => `${qty}× ${dish}`).join(", ");
}

/** Dishes recorded together by the same person or kitchen are one step. */
function dishSteps(events: readonly TimelineDishEvent[]): OrderTimelineStep[] {
  const groups = new Map<string, TimelineDishEvent[]>();
  for (const event of events) {
    const key = [event.at.getTime(), event.type, dishTitle(event)].join("|");
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.values()].map((group) => {
    const first = group[0]!;
    const recordedBy =
      first.type === "DELIVERED" && !first.employeeName && first.recordedByName
        ? `Lo marcó ${first.recordedByName}`
        : null;
    return {
      atIso: first.at.toISOString(),
      title: dishTitle(first),
      detail: [describeDishes(group), recordedBy].filter(Boolean).join(" · "),
      tone: dishTone(first.type),
    };
  });
}

export function adjustmentTitle(adjustment: TimelineAdjustment): string {
  const { kind, actorName: name, amountCents, discountBps } = adjustment;
  const amount = formatMxn(Math.abs(amountCents));
  switch (kind) {
    case "DISH_VOID":
      return `${name ? `${name} canceló` : "Se cancelaron"} ${amount} ya enviados a cocina`;
    case "ACCOUNT_VOID":
      return `${name ? `${name} canceló` : "Se canceló"} la cuenta de ${amount}`;
    case "PAYMENT_METHOD":
      return `${name ? `${name} corrigió` : "Se corrigió"} cómo se pagaron ${amount}`;
    case "REFUND":
      return `${name ? `${name} devolvió` : "Se devolvieron"} ${amount}`;
    case "DISCOUNT": {
      if (discountBps === 0) return `${name ? `${name} quitó` : "Se quitó"} el descuento`;
      const percent = (discountBps ?? 0) / 100;
      return `${name ? `${name} descontó` : "Se descontó"} ${percent}% (${amount})`;
    }
  }
}

export function describeAdjustment(adjustment: TimelineAdjustment): string {
  return [
    adjustment.description ??
      (adjustment.kind === "DISCOUNT" ? "Toda la cuenta" : null),
    adjustment.reason ? `Motivo: ${adjustment.reason}` : null,
    adjustment.approvedByName ? `Autorizó ${adjustment.approvedByName}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function buildOrderTimeline(input: OrderTimelineInput): OrderTimelineStep[] {
  const steps: OrderTimelineStep[] = [
    { atIso: input.openedAt.toISOString(), title: openedTitle(input), detail: null, tone: "neutral" },
    ...dishSteps(input.dishEvents),
    ...input.notes.map((note) => {
      const title = NOTE_TITLES[note.kind];
      return {
        atIso: note.at.toISOString(),
        title: note.actorName ? `${note.actorName} ${title.named}` : title.unnamed,
        detail: note.detail,
        tone: note.kind === "VOID" || note.kind === "REFUND" ? ("warning" as const) : ("neutral" as const),
      };
    }),
    ...input.adjustments.map((adjustment) => ({
      atIso: adjustment.at.toISOString(),
      title: adjustmentTitle(adjustment),
      detail: describeAdjustment(adjustment) || null,
      tone: "warning" as const,
    })),
    ...(input.isRefund ? [] : input.payments).map((payment) => ({
      atIso: payment.at.toISOString(),
      title: payment.employeeName
        ? `${payment.employeeName} cobró ${formatMxn(payment.amountCents)}`
        : `Se cobraron ${formatMxn(payment.amountCents)}`,
      detail: [
        payment.methodName,
        payment.tipCents > 0 ? `incluye ${formatMxn(payment.tipCents)} de propina` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: "good" as const,
    })),
  ];
  // Stable: what happened at the same instant keeps the order above.
  return steps.sort((a, b) => Date.parse(a.atIso) - Date.parse(b.atIso));
}
