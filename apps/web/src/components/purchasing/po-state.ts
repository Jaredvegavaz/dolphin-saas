import type { PurchaseOrderState } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import { esMxMessages } from "@/lib/i18n";
import { describeQuantity } from "@/lib/quantities";
import { formatDateMx, type PurchaseOrderDto } from "./types";

const { states } = esMxMessages.purchasing;

/** Colour only where someone has to do something. */
export const PO_STATE_META: Record<
  PurchaseOrderState,
  { variant: "neutral" | "warning" | "available"; label: string }
> = {
  DRAFT: { variant: "neutral", label: states.draft },
  SENT: { variant: "neutral", label: states.sent },
  CONFIRMED: { variant: "warning", label: states.confirmed },
  PARTIAL: { variant: "warning", label: states.partial },
  RECEIVED: { variant: "available", label: states.received },
  BILLED: { variant: "available", label: "Facturado" },
  CANCELLED: { variant: "neutral", label: states.cancelled },
};

/** The order as a message, ready to paste in WhatsApp. */
export function buildOrderMessage(order: PurchaseOrderDto, branchName: string): string {
  const lines = order.lines.map(
    (line) =>
      `• ${describeQuantity(line.orderedQty, line.purchaseUomSymbol)} ${line.itemName} (${formatCentsToMxn(line.unitPriceCents)} c/u = ${formatCentsToMxn(line.lineSubtotalCents)})`,
  );
  return [
    `*Pedido ${order.orderNumber}*`,
    `Sucursal: ${branchName}`,
    `Proveedor: ${order.supplierName}`,
    order.expectedAt ? `Entrega esperada: ${formatDateMx(order.expectedAt)}` : null,
    order.vendorRef ? `Ref. proveedor: ${order.vendorRef}` : null,
    "",
    ...lines,
    "",
    `Subtotal: ${formatCentsToMxn(order.subtotalCents)}`,
    order.taxCents > 0 ? `Impuestos: ${formatCentsToMxn(order.taxCents)}` : null,
    `*Total: ${formatCentsToMxn(order.totalCents)}*`,
    order.notes ? `Notas: ${order.notes}` : null,
  ]
    .filter((entry): entry is string => entry !== null)
    .join("\n");
}
