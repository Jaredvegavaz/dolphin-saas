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
import { requestPreBillAction } from "@/actions/pos-prebill";
import { sendKitchenDeltaAction } from "@/actions/pos-kitchen";
import { openOrCreateOrderAction, updateOrderContextAction } from "@/actions/pos-orders";
import { DiscountDialog, type DiscountTarget } from "@/components/orders/DiscountDialog";
import { VoidDialog, type VoidTarget } from "@/components/orders/VoidDialog";
import type { CheckoutAccount, DeviceCharge, SettledSale } from "./checkout-types";
import { CheckoutDialog } from "./CheckoutDialog";
import { PosTicketContextBar, type DraftOrderSettings } from "./PosTicketContextBar";
import { AddCourseControl } from "./AddCourseControl";
import { AllergyControl } from "./AllergyControl";
import { AccountOptions } from "./AccountOptions";
import { readOrderBalance } from "./order-balance";
import { describeAccount, getOrderTitle, getOrderTitleWithFolio } from "./order-title";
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
import { TicketPaper } from "@/components/screen/TicketPaper";

export type { DraftOrderSettings } from "./PosTicketContextBar";

export function PosTicketPanel({
  usesTables,
  allergensByItem,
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
  onAccountVoided,
  onSaveOnDevice,
}: {
  usesTables: boolean;
  /** What each dish contains, shown when its line is opened. */
  allergensByItem: ReadonlyMap<string, readonly string[]>;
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
  onOrderSettled: (sale: SettledSale) => void;
  onAccountVoided: () => void;
  /** Given while there is no internet. */
  onSaveOnDevice?: (account: CheckoutAccount, charge: DeviceCharge) => void;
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
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [discountTarget, setDiscountTarget] = useState<DiscountTarget | null>(null);
  const [receiptModalText, setReceiptModalText] = useState<string | null>(null);

  const unsentDeltaCount = order
    ? order.lines.filter((l) => !l.comboParentLineId && Math.abs(l.unsentDeltaQty) >= 0.0001)
        .length
    : 0;
  const pendingCents = order ? readOrderBalance(order).pendingCents : 0;
  const account: CheckoutAccount | null = order && {
    orderId: order.id,
    title: getOrderTitleWithFolio(order),
    pendingCents,
  };

  const orderId = order?.id;
  const lineCount = order?.lines.length ?? 0;
  // An open account says this in its heading; the fields come back only to change them.
  const isServiceOpen = editingService || !order;
  const canNameAccount =
    order !== null && order.serviceType !== "DINE_IN" && !order.customerName && !editingService;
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
      onOrderUpdated(res.data.order);
      setReceiptModalText(res.data.receiptText);
    } finally {
      setRequestingPreBill(false);
    }
  }

  async function handleCreateBlankOrder() {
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
          "flex flex-col gap-3 rounded-[var(--radius-card)] bg-[var(--glass-plane-2)] p-4 shadow-[var(--surface-line)]",
          "lg:h-full lg:rounded-none lg:border-l lg:border-[var(--border-subtle)] lg:px-5 lg:shadow-none",
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.015em] break-words text-[var(--ink-primary)]">
              {order ? getOrderTitle(order) : "Nueva cuenta"}
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">
              {order
                ? describeAccount(order, pricelists.find((list) => list.isDefault)?.id)
                : "Toca un platillo para empezar"}
            </p>
            {canNameAccount ? (
              <button
                type="button"
                onClick={() => setEditingService(true)}
                className="spatial-focus-ring -mx-1 inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] px-1 text-sm font-medium text-[var(--accent-primary)]"
              >
                Poner nombre
              </button>
            ) : null}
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
              hasBill={pendingCents > 0}
              atTable={order.tableId !== null}
              onSplit={() => setSplitOpen(true)}
              busy={requestingPreBill}
              hasAllergy={order.hasAllergy}
              onPrintBill={() => void handleRequestPreBill()}
              onEditService={() => setEditingService(true)}
              onAllergy={() => setAllergyOpen(true)}
              onAddCourse={() => setAddingCourse(true)}
              onDiscount={() => setDiscountTarget("ACCOUNT")}
              onVoid={() => setVoidTarget("ACCOUNT")}
            />
          ) : null}
        </header>

        <div
          ref={scrollRef}
          className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3 lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2"
        >
          {isServiceOpen ? (
            <PosTicketContextBar
              usesTables={usesTables}
              tables={tables}
              pricelists={pricelists}
              order={order}
              draftSettings={draftSettings}
              onDraftSettingsChange={onDraftSettingsChange}
              onSyncContext={(patch) => void syncContext(patch)}
              onDone={order ? () => setEditingService(false) : undefined}
            />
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
                allergensByItem={allergensByItem}
                onOrderUpdated={onOrderUpdated}
                onVoid={(line, keepQty) => setVoidTarget({ line, keepQty })}
                onDiscount={setDiscountTarget}
              />
              {addingCourse ? (
                <AddCourseControl
                  orderId={order.id}
                  onClose={() => setAddingCourse(false)}
                  onOrderUpdated={onOrderUpdated}
                />
              ) : null}
            </>
          ) : draftSettings.serviceType === "DINE_IN" && draftSettings.tableId ? (
            <Button
              type="button"
              variant="glass"
              onClick={handleCreateBlankOrder}
            >
              Ocupar la mesa sin pedir todavía
            </Button>
          ) : null}
        </div>

        {order && lineCount > 0 ? (
          <PosTicketFooter
            order={order}
            unsentDeltaCount={unsentDeltaCount}
            canSettlePayments={permissions.canSettlePayments}
            sendingKitchen={sendingKitchen}
            onSendKitchen={handleSendKitchen}
            onCheckout={() => {
              setPresetCheckoutAmount(null);
              setCheckoutOpen(true);
            }}
          />
        ) : null}
      </section>

      {order && account ? (
        <>
          <SplitBillDialog
            key={`${order.id}-${order.guestCount}`}
            open={splitOpen}
            onOpenChange={setSplitOpen}
            order={order}
            onOrderUpdated={onOrderUpdated}
            onChargeShare={(amountCents) => {
              setPresetCheckoutAmount(amountCents);
              setCheckoutOpen(true);
            }}
          />

          <VoidDialog
            order={order}
            allowance={permissions.allowance}
            target={voidTarget}
            onClose={() => setVoidTarget(null)}
            onOrderUpdated={onOrderUpdated}
            onAccountVoided={onAccountVoided}
          />
          <DiscountDialog
            order={order}
            allowance={permissions.allowance}
            target={discountTarget}
            onClose={() => setDiscountTarget(null)}
            onOrderUpdated={onOrderUpdated}
          />

          <CheckoutDialog
            open={checkoutOpen}
            onOpenChange={(o) => {
              if (!o) setPresetCheckoutAmount(null);
              setCheckoutOpen(o);
            }}
            account={account}
            paymentMethods={paymentMethods}
            terminal={terminal}
            activeSession={activeSession}
            presetAmountCents={presetCheckoutAmount}
            onPartialPayment={onOrderUpdated}
            onSettled={onOrderSettled}
            onSaveOnDevice={onSaveOnDevice && ((charge) => onSaveOnDevice(account, charge))}
          />
        </>
      ) : null}

      <Dialog
        open={receiptModalText !== null}
        onOpenChange={(o) => !o && setReceiptModalText(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cuenta para el cliente</DialogTitle>
          </DialogHeader>
          <TicketPaper text={receiptModalText ?? ""} />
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
