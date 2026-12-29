"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusPill,
  Textarea,
  toast,
} from "@dolphin/ui";
import {
  cancelPurchaseOrderAction,
  confirmPurchaseOrderAction,
  sendPurchaseOrderAction,
} from "@/actions/purchasing-order-transitions";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { formatMoment } from "@/lib/moments";
import { joinFacts } from "@/lib/text";
import { describeQuantity } from "@/lib/quantities";
import { useActionTransition } from "@/lib/use-action-transition";
import { buildOrderMessage, describeArrival, PO_STATE_META } from "./po-state";
import type { PurchaseOrderDto } from "./types";

type Transition = typeof sendPurchaseOrderAction | typeof confirmPurchaseOrderAction;

/** One order: what was asked for, and only the step that comes next. */
export function PurchaseOrderSheet({
  order,
  branch,
  canManagePurchasing,
  canReceiveGoods,
  onClose,
  onReceive,
}: {
  order: PurchaseOrderDto | null;
  branch: { name: string; timezone: string };
  canManagePurchasing: boolean;
  canReceiveGoods: boolean;
  onClose: () => void;
  onReceive: (order: PurchaseOrderDto) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const isOpen = order ? ["DRAFT", "SENT", "CONFIRMED", "PARTIAL"].includes(order.state) : false;

  async function copyMessage(target: PurchaseOrderDto, copied: string) {
    try {
      await navigator.clipboard.writeText(buildOrderMessage(target, branch));
      toast.success(copied);
    } catch {
      toast.error("No pudimos copiar el mensaje. Selecciónalo y cópialo a mano.");
    }
  }

  function advance(target: PurchaseOrderDto, action: Transition, onDone: () => void) {
    startTransition(async () => {
      const result = await action({ purchaseOrderId: target.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onDone();
      router.refresh();
    });
  }

  function handleCancel(target: PurchaseOrderDto) {
    startTransition(async () => {
      const result = await cancelPurchaseOrderAction({ purchaseOrderId: target.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Pedido ${target.orderNumber} cancelado`);
      setConfirmingCancel(false);
      router.refresh();
    });
  }

  function nextStep(target: PurchaseOrderDto): { label: string; run: () => void } | null {
    if (canManagePurchasing && target.state === "DRAFT") {
      return {
        label: "Copiar pedido y marcar como enviado",
        run: () =>
          advance(target, sendPurchaseOrderAction, () => {
            void copyMessage(target, "Pedido copiado. Pégalo en el WhatsApp de tu proveedor.");
          }),
      };
    }
    if (canManagePurchasing && target.state === "SENT") {
      return {
        label: esMxMessages.purchasing.orders.confirmOrder,
        run: () =>
          advance(target, confirmPurchaseOrderAction, () =>
            toast.success("Listo. Cuando llegue la mercancía, regístrala aquí."),
          ),
      };
    }
    if (canReceiveGoods && (target.state === "CONFIRMED" || target.state === "PARTIAL")) {
      return {
        label: esMxMessages.purchasing.orders.receiveGoods,
        run: () => onReceive(target),
      };
    }
    return null;
  }

  const step = order ? nextStep(order) : null;

  return (
    <>
      <Sheet open={order !== null} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="right" className="max-w-xl">
          {order ? (
            <>
              <SheetHeader>
                <SheetTitle>{order.supplierName}</SheetTitle>
                <SheetDescription>
                  {joinFacts([
                    describeArrival(order, branch.timezone),
                    `folio ${order.orderNumber}`,
                    order.vendorRef ? `cotización ${order.vendorRef}` : null,
                  ])}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="tabular-nums text-3xl font-semibold text-[var(--ink-primary)]">
                    {formatCentsToMxn(order.totalCents)}
                  </span>
                  <StatusPill variant={PO_STATE_META[order.state].variant}>
                    {PO_STATE_META[order.state].label}
                  </StatusPill>
                </div>

                {step ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    loading={isPending && !confirmingCancel}
                    onClick={step.run}
                  >
                    {step.label}
                  </Button>
                ) : null}

                <ul className="divide-y divide-[var(--border-subtle)]">
                  {order.lines.map((line) => (
                    <li key={line.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium text-[var(--ink-primary)]">
                          {line.itemName}
                        </span>
                        <span className="tabular-nums text-sm text-[var(--ink-secondary)]">
                          {describeQuantity(line.orderedQty, line.purchaseUomSymbol)}
                          {Number(line.receivedQty) > 0
                            ? `, ya llegaron ${describeQuantity(line.receivedQty)}`
                            : ""}
                        </span>
                      </span>
                      <span className="tabular-nums text-sm font-medium text-[var(--ink-primary)]">
                        {formatCentsToMxn(line.lineSubtotalCents)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.goodsReceipts.length > 0 ? (
                  <section className="flex flex-col gap-1">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Entregas</h3>
                    {order.goodsReceipts.map((receipt) => (
                      <p key={receipt.id} className="text-sm text-[var(--ink-secondary)]">
                        {receipt.receiptNumber}, en {receipt.destZoneName}
                        {receipt.deliveryNoteRef ? ` (${receipt.deliveryNoteRef})` : ""}
                      </p>
                    ))}
                  </section>
                ) : null}

                <MoreOptions hint="Mensaje para el proveedor, impresión y cancelación">
                  <p className="text-sm text-[var(--ink-secondary)]">
                    Lo hizo {order.createdByName} el {formatMoment(order.createdAt, branch.timezone)}
                  </p>
                  <Textarea
                    readOnly
                    rows={9}
                    aria-label="Mensaje para el proveedor"
                    value={buildOrderMessage(order, branch)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="glass"
                      size="sm"
                      onClick={() => copyMessage(order, "Mensaje copiado")}
                    >
                      Copiar mensaje
                    </Button>
                    <Button type="button" variant="glass" size="sm" onClick={() => window.print()}>
                      Imprimir
                    </Button>
                    {canManagePurchasing && order.state === "DRAFT" ? (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          advance(order, confirmPurchaseOrderAction, () =>
                            toast.success("Pedido confirmado"),
                          )
                        }
                      >
                        Ya está confirmado
                      </Button>
                    ) : null}
                    {canManagePurchasing && isOpen ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[var(--status-danger)]"
                        onClick={() => setConfirmingCancel(true)}
                      >
                        {esMxMessages.purchasing.orders.cancelOrder}
                      </Button>
                    ) : null}
                  </div>
                </MoreOptions>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog open={confirmingCancel && order !== null} onOpenChange={setConfirmingCancel}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Cancelar este pedido?</DialogTitle>
            <DialogDescription>
              Lo que falta por llegar de {order?.supplierName} deja de esperarse. Lo que ya
              recibiste se queda en tu inventario.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="glass" onClick={() => setConfirmingCancel(false)}>
              Volver
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isPending}
              onClick={() => order && handleCancel(order)}
            >
              Cancelar pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
