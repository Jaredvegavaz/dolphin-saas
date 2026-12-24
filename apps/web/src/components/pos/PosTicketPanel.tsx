"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChefHat,
  Plus,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  Input,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { requestPreBillAction } from "@/actions/pos-checkout";
import { createOrderCourseAction } from "@/actions/pos-courses";
import { sendKitchenDeltaAction } from "@/actions/pos-kitchen";
import { openOrCreateOrderAction, updateOrderContextAction } from "@/actions/pos-orders";
import { CheckoutDialog } from "./CheckoutDialog";
import { PosTicketContextBar, type DraftOrderSettings } from "./PosTicketContextBar";
import { AllergyControl } from "./AllergyControl";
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
  const [newCourseName, setNewCourseName] = useState("");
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

  async function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!order || !newCourseName.trim()) return;
    setAddingCourse(true);
    try {
      const res = await createOrderCourseAction({
        orderId: order.id,
        name: newCourseName.trim(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewCourseName("");
      onOrderUpdated(res.data.order);
    } finally {
      setAddingCourse(false);
    }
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
      toast.success(`Comanda enviada a cocina (${res.data.sentDeltaCount} cambio(s))`);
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
      <GlassPanel
        plane={3}
        radius="sheet"
        className="flex flex-col gap-3 p-4 lg:h-full"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                {order ? order.orderNumber : "Nueva orden"}
              </h2>
              {order?.billRequested ? (
                <StatusPill variant="warning">Pre-cuenta</StatusPill>
              ) : null}
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              {order
                ? `Folio #${order.dailyFolio} · Código ${order.ticketCode}`
                : "Selecciona platillos o configura el servicio"}
            </p>
          </div>

          {taxZone === "BORDER_8" ? <Badge variant="warning">Frontera 8%</Badge> : null}
        </div>

        <div
          ref={scrollRef}
          className="flex flex-col gap-3 lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2 lg:py-1"
        >
          <PosTicketContextBar
            mode={mode}
            tables={tables}
            pricelists={pricelists}
            order={order}
            draftSettings={draftSettings}
            onDraftSettingsChange={onDraftSettingsChange}
            onSyncContext={(patch) => void syncContext(patch)}
          />

          {order ? (
            <AllergyControl order={order} onOrderUpdated={onOrderUpdated} />
          ) : null}

          {order ? (
            <PosTicketLines
              order={order}
              permissions={permissions}
              onOrderUpdated={onOrderUpdated}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
              <ChefHat className="h-8 w-8 text-[var(--ink-muted)]" aria-hidden="true" />
              <p className="text-sm text-[var(--ink-secondary)]">
                Toca un platillo para iniciar la comanda automáticamente.
              </p>
              <Button type="button" variant="glass" size="sm" onClick={handleCreateBlankOrder}>
                Abrir ticket vacío
              </Button>
            </div>
          )}

          {order ? (
            <form onSubmit={handleAddCourse} className="flex items-center gap-2">
              <Input
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                placeholder="Nuevo tiempo (ej. Bebidas)"
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                variant="glass"
                disabled={!newCourseName.trim()}
                loading={addingCourse}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tiempo
              </Button>
            </form>
          ) : null}
        </div>

        <PosTicketFooter
          order={order}
          billTotalCents={billTotalCents}
          unsentDeltaCount={unsentDeltaCount}
          canSettlePayments={permissions.canSettlePayments}
          sendingKitchen={sendingKitchen}
          requestingPreBill={requestingPreBill}
          onSendKitchen={handleSendKitchen}
          onRequestPreBill={handleRequestPreBill}
          onSplit={() => setSplitOpen(true)}
          onCheckout={() => {
            setPresetCheckoutAmount(null);
            setCheckoutOpen(true);
          }}
        />
      </GlassPanel>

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
