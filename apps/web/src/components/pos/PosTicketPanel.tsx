"use client";

import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  cn,
  toast,
} from "@dolphin/ui";
import { requestPreBillAction } from "@/actions/pos-checkout";
import { sendKitchenDeltaAction } from "@/actions/pos-kitchen";
import { openOrCreateOrderAction, updateOrderContextAction } from "@/actions/pos-orders";
import { CheckoutDialog } from "./CheckoutDialog";
import { PosTicketContextBar, type DraftOrderSettings } from "./PosTicketContextBar";
import { AddCourseControl } from "./AddCourseControl";
import { AllergyControl } from "./AllergyControl";
import { AccountOptions } from "./AccountOptions";
import { describeAccount, getOrderTitle } from "./order-title";
import { PosTicketFooter } from "./PosTicketFooter";
import { PosTicketLines } from "./PosTicketLines";
import { SplitBillDialog } from "./SplitBillDialog";
import {
  type FloorPlanTableDto,
  type PosOrderDetailDto,
  type PosPaymentMethodDto,
  type PosPermissionsDto,
  type PosPricelistDto,
  type PosSessionSummaryDto,
  type PosTerminalSummaryDto,
  type TaxZoneDto,
} from "./types";

export type { DraftOrderSettings } from "./PosTicketContextBar";

export function PosTicketPanel({
  mode,
  taxZone,
  tables,
  pricelists,
  paymentMethods,
  terminal,
  activeSession,
  permissions,
  order,
  draftSettings,
  onDraftSettingsChange,
  onOrderUpdated,
  onOrderSettled,
}: {
  mode: "table" | "fullscreen";
  taxZone: TaxZoneDto;
  tables: FloorPlanTableDto[];
  pricelists: PosPricelistDto[];
  paymentMethods: PosPaymentMethodDto[];
  terminal: PosTerminalSummaryDto | null;
  activeSession: PosSessionSummaryDto | null;
  permissions: PosPermissionsDto;
  order: PosOrderDetailDto | null;
  draftSettings: DraftOrderSettings;
  onDraftSettingsChange: (next: DraftOrderSettings) => void;
  onOrderUpdated: (nextOrder: PosOrderDetailDto | null) => void;
  onOrderSettled: (receiptText: string | null) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [editingService, setEditingService] = useState(false);
  const [allergyOpen, setAllergyOpen] = useState(false);
  const [addingCourse, setAddingCourse] = useState(false);
  const [sendingKitchen, setSendingKitchen] = useState(false);
  const [requestingPreBill, setRequestingPreBill] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [presetCheckoutAmount, setPresetCheckoutAmount] = useState<number | null>(null);
  const [receiptModalText, setReceiptModalText] = useState<string | null>(null);

  const unsentDeltaCount = order
    ? order.lines.filter((l) => !l.comboParentLineId && Math.abs(l.unsentDeltaQty) >= 0.0001)
        .length
    : 0;
  const billTotalCents = order ? Math.max(0, order.totalCents - order.tipCents) : 0;

  const orderId = order?.id;
  const lineCount = order?.lines.length ?? 0;
  // Once there are dishes, the service details fold so the dishes get the room.
  const isServiceOpen = editingService || lineCount === 0;
  const lastSeen = useRef({ orderId, lineCount });

  // Brings the dish just added into view; other changes leave the scroll alone.
  useEffect(() => {
    const grew =
      lastSeen.current.orderId === orderId && lineCount > lastSeen.current.lineCount;
    lastSeen.current = { orderId, lineCount };
    const area = scrollRef.current;
    if (grew && area) area.scrollTop = area.scrollHeight;
  }, [orderId, lineCount]);

  async function syncContext(patch: Partial<DraftOrderSettings>) {
    const merged = { ...draftSettings, ...patch };
    onDraftSettingsChange(merged);

    if (!order) return;
    const res = await updateOrderContextAction({
      orderId: order.id,
      serviceType: merged.serviceType,
      tableId: merged.serviceType === "DINE_IN" ? merged.tableId : null,
      guestCount: merged.guestCount,
      pricelistId: merged.pricelistId,
      customerName: merged.customerName || null,
      customerPhone: merged.customerPhone || null,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onOrderUpdated(res.data.order);
  }

  async function handleSendKitchen() {
    if (!order) return;
    setSendingKitchen(true);
    try {
      const res = await sendKitchenDeltaAction({ orderId: order.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Pedido enviado a cocina");
      onOrderUpdated(res.data.order);
    } finally {
      setSendingKitchen(false);
    }
  }

  async function handleRequestPreBill() {
    if (!order) return;
    setRequestingPreBill(true);
    try {
      const res = await requestPreBillAction({ orderId: order.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Pre-cuenta generada y enviada a impresión");
      onOrderUpdated(res.data.order);
      setReceiptModalText(res.data.receiptText);
    } finally {
      setRequestingPreBill(false);
    }
  }

  async function handleCreateBlankOrder() {
    if (draftSettings.serviceType === "DINE_IN" && !draftSettings.tableId) {
      toast.error("Selecciona primero una mesa disponible");
      return;
    }
    const res = await openOrCreateOrderAction({
      serviceType: draftSettings.serviceType,
      tableId: draftSettings.serviceType === "DINE_IN" ? draftSettings.tableId : null,
      guestCount: draftSettings.guestCount,
      pricelistId: draftSettings.pricelistId,
      customerName: draftSettings.customerName || null,
      customerPhone: draftSettings.customerPhone || null,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onOrderUpdated(res.data.order);
  }

  return (
    <>
      <section
        aria-label="Cuenta"
        className={cn(
          "flex flex-col gap-3 bg-[var(--glass-plane-2)] p-4 lg:h-full",
          mode === "fullscreen"
            ? "rounded-[var(--radius-card)] shadow-[var(--surface-line)] lg:rounded-none lg:border-l lg:border-[var(--border-subtle)] lg:px-5 lg:shadow-none"
            : "rounded-[var(--radius-card)] shadow-[var(--surface-line)]",
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.015em] break-words text-[var(--ink-primary)]">
              {order ? getOrderTitle(order) : "Nueva cuenta"}
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">
              {order ? describeAccount(order) : "Toca un platillo para abrirla"}
            </p>
            {order?.billRequested || taxZone === "BORDER_8" ? (
              <p className="text-sm font-medium text-[var(--status-warning)]">
                {[
                  order?.billRequested ? "Pidió la cuenta" : null,
                  taxZone === "BORDER_8" ? "IVA de frontera 8%" : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
          </div>
          {order ? (
            <AccountOptions
              canPrintBill={billTotalCents > 0}
              busy={requestingPreBill}
              hasAllergy={order.hasAllergy}
              onPrintBill={() => void handleRequestPreBill()}
              onEditService={() => setEditingService(true)}
              onAllergy={() => setAllergyOpen(true)}
              onAddCourse={() => setAddingCourse(true)}
            />
          ) : null}
        </header>

        <div
          ref={scrollRef}
          className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3 lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2"
        >
          {isServiceOpen ? (
            <div>
              <PosTicketContextBar
                mode={mode}
                tables={tables}
                pricelists={pricelists}
                order={order}
                draftSettings={draftSettings}
                onDraftSettingsChange={onDraftSettingsChange}
                onSyncContext={(patch) => void syncContext(patch)}
                onDone={lineCount > 0 ? () => setEditingService(false) : undefined}
              />
            </div>
          ) : null}

          {order ? (
            <>
              <AllergyControl
                order={order}
                open={allergyOpen}
                onOpenChange={setAllergyOpen}
                onOrderUpdated={onOrderUpdated}
              />
              <PosTicketLines
                order={order}
                permissions={permissions}
                onOrderUpdated={onOrderUpdated}
              />
              {addingCourse ? (
                <AddCourseControl
                  orderId={order.id}
                  onClose={() => setAddingCourse(false)}
                  onOrderUpdated={onOrderUpdated}
                />
              ) : null}
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={handleCreateBlankOrder}
            >
              Abrir cuenta sin platillos
            </Button>
          )}
        </div>

        <PosTicketFooter
          order={order}
          billTotalCents={billTotalCents}
          unsentDeltaCount={unsentDeltaCount}
          canSettlePayments={permissions.canSettlePayments}
          sendingKitchen={sendingKitchen}
          onSendKitchen={handleSendKitchen}
          onSplit={() => setSplitOpen(true)}
          onCheckout={() => {
            setPresetCheckoutAmount(null);
            setCheckoutOpen(true);
          }}
        />
      </section>

      {order ? (
        <>
          <SplitBillDialog
            open={splitOpen}
            onOpenChange={setSplitOpen}
            order={order}
            onOrderUpdated={onOrderUpdated}
            onChargeShare={(amountCents) => {
              setPresetCheckoutAmount(amountCents);
              setCheckoutOpen(true);
            }}
          />

          <CheckoutDialog
            open={checkoutOpen}
            onOpenChange={(o) => {
              if (!o) setPresetCheckoutAmount(null);
              setCheckoutOpen(o);
            }}
            order={order}
            paymentMethods={paymentMethods}
            terminal={terminal}
            activeSession={activeSession}
            presetAmountCents={presetCheckoutAmount}
            onSettled={(nextOrder, settled, receiptText) => {
              if (settled) onOrderSettled(receiptText);
              else onOrderUpdated(nextOrder);
            }}
          />
        </>
      ) : null}

      <Dialog
        open={receiptModalText !== null}
        onOpenChange={(o) => !o && setReceiptModalText(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pre-cuenta generada</DialogTitle>
          </DialogHeader>
          <pre className="max-h-80 overflow-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--ink-primary)]">
            {receiptModalText ?? ""}
          </pre>
          <DialogFooter>
            <Button type="button" variant="primary" onClick={() => setReceiptModalText(null)}>
              Listo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
