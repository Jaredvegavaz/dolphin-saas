"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  SpatialCanvas,
  cn,
  toast,
} from "@dolphin/ui";
import { addOrderItemAction } from "@/actions/pos-order-items";
import { openOrCreateOrderAction } from "@/actions/pos-orders";
import { printTextOnThisDevice } from "@/components/printing/browser-bridge";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { AddOrderItemInput } from "@/schemas/pos";
import { ItemCustomizerSheet } from "./ItemCustomizerSheet";
import { PosMobileAccountBar } from "./PosMobileAccountBar";
import { PosMenuBrowser } from "./PosMenuBrowser";
import { PosTopBar, TableAccountHeader } from "./PosWorkspaceHeader";
import { PosTicketPanel, type DraftOrderSettings } from "./PosTicketPanel";
import {
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosWorkspaceBootstrap,
} from "./types";

export function PosWorkspaceClient({
  bootstrap,
  mode,
  initialTableId,
  personName = "",
  canOpenMenu = true,
}: {
  bootstrap: PosWorkspaceBootstrap;
  mode: "table" | "fullscreen";
  initialTableId?: string;
  /** Who signed in; a person identified with their PIN goes first. */
  personName?: string;
  canOpenMenu?: boolean;
}) {
  const router = useRouter();
  const { theme } = useTheme();
  const ticketRef = useRef<HTMLDivElement>(null);
  const [activeOrder, setActiveOrder] = useState<PosOrderDetailDto | null>(
    bootstrap.activeOrder,
  );
  const [customizingItem, setCustomizingItem] = useState<PosCatalogItemDto | null>(null);
  const [settledReceipt, setSettledReceipt] = useState<string | null>(null);
  const [addingItemId, setAddingItemId] = useState<string | null>(null);

  const initialTable = initialTableId
    ? bootstrap.tables.find((t) => t.id === initialTableId)
    : undefined;

  const [draftSettings, setDraftSettings] = useState<DraftOrderSettings>(() => ({
    serviceType: bootstrap.activeOrder?.serviceType ?? (initialTable ? "DINE_IN" : "TAKEOUT"),
    tableId: bootstrap.activeOrder?.tableId ?? initialTable?.id ?? null,
    guestCount: bootstrap.activeOrder?.guestCount ?? 2,
    pricelistId:
      bootstrap.activeOrder?.pricelistId ?? bootstrap.terminal?.defaultPricelistId ?? null,
    customerName: bootstrap.activeOrder?.customerName ?? "",
    customerPhone: bootstrap.activeOrder?.customerPhone ?? "",
  }));

  function isComplexItem(item: PosCatalogItemDto): boolean {
    return (
      item.variants.length > 0 ||
      item.modifierGroups.length > 0 ||
      (item.itemType === "COMBO" && item.comboGroups.length > 0)
    );
  }

  async function ensureActiveOrderId(): Promise<string | null> {
    if (activeOrder) return activeOrder.id;
    if (draftSettings.serviceType === "DINE_IN" && !draftSettings.tableId) {
      toast.error("Selecciona una mesa o cambia el servicio a Para llevar");
      return null;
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
      return null;
    }
    setActiveOrder(res.data.order);
    return res.data.order.id;
  }

  async function submitItemToOrder(payload: Omit<AddOrderItemInput, "orderId">): Promise<boolean> {
    if (!bootstrap.permissions.canTakeOrders) {
      toast.error("Tu operador actual no tiene permiso para agregar platillos");
      return false;
    }
    setAddingItemId(payload.menuItemId);
    try {
      const orderId = await ensureActiveOrderId();
      if (!orderId) return false;
      const res = await addOrderItemAction({ ...payload, orderId });
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      setActiveOrder(res.data.order);
      setCustomizingItem(null);
      return true;
    } finally {
      setAddingItemId(null);
    }
  }

  function handleDishTap(item: PosCatalogItemDto) {
    if (item.snoozed) return;
    if (isComplexItem(item)) {
      setCustomizingItem(item);
      return;
    }
    void submitItemToOrder({
      menuItemId: item.id,
      qty: 1,
      selectedModifiers: [],
      comboSelections: [],
      discountBps: 0,
    });
  }

  const isFullscreen = mode === "fullscreen";
  const workspaceContent = (
    <div
      className={cn(
        "flex flex-col lg:min-h-[480px]",
        isFullscreen ? "lg:min-h-0 lg:flex-1" : "gap-4 lg:h-[calc(100dvh-4.5rem)]",
        activeOrder && "pb-20 lg:pb-0",
      )}
    >
      {isFullscreen ? null : (
        <TableAccountHeader
          tableName={initialTable?.name ?? "Mesa"}
          activeOrderId={activeOrder?.id ?? null}
        />
      )}

      <div
        className={cn(
          "grid lg:min-h-0 lg:flex-1",
          isFullscreen
            ? "gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_23.5rem] lg:gap-0 lg:p-0 xl:grid-cols-[minmax(0,1fr)_25rem]"
            : "gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]",
        )}
      >
        <PosMenuBrowser
          bootstrap={bootstrap}
          order={activeOrder}
          addingItemId={addingItemId}
          flush={isFullscreen}
          onSelect={handleDishTap}
        />

        <div ref={ticketRef} className="scroll-mt-3 lg:min-h-0">
          <PosTicketPanel
            mode={mode}
            taxZone={bootstrap.taxZone}
            tables={bootstrap.tables}
            pricelists={bootstrap.pricelists}
            paymentMethods={bootstrap.paymentMethods}
            terminal={bootstrap.terminal}
            activeSession={bootstrap.activeSession}
            permissions={bootstrap.permissions}
            order={activeOrder}
            draftSettings={draftSettings}
            onDraftSettingsChange={setDraftSettings}
            onOrderUpdated={setActiveOrder}
            onOrderSettled={(receiptText) => {
              setActiveOrder(null);
              if (receiptText) setSettledReceipt(receiptText);
              else if (mode === "table") router.push("/app/mesas");
              else router.refresh();
            }}
          />
        </div>
      </div>

      {activeOrder ? (
        <PosMobileAccountBar
          order={activeOrder}
          ticketRef={ticketRef}
          aboveAppNav={mode === "table"}
        />
      ) : null}

      <ItemCustomizerSheet
        item={customizingItem}
        courses={activeOrder?.courses ?? []}
        canApplyDiscount={bootstrap.permissions.canVoidOrDiscount}
        onClose={() => setCustomizingItem(null)}
        onConfirm={submitItemToOrder}
      />

      <Dialog
        open={settledReceipt !== null}
        onOpenChange={(o) => {
          if (!o) {
            setSettledReceipt(null);
            if (mode === "table") router.push("/app/mesas");
            else router.refresh();
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cuenta cobrada</DialogTitle>
          </DialogHeader>
          <pre className="max-h-80 overflow-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--ink-primary)]">
            {settledReceipt ?? ""}
          </pre>
          <DialogFooter>
            <Button
              type="button"
              variant="glass"
              onClick={() => settledReceipt && void printTextOnThisDevice(settledReceipt)}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Imprimir</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setSettledReceipt(null);
                if (mode === "table") router.push("/app/mesas");
                else router.refresh();
              }}
            >
              {mode === "table" ? "Volver a mesas" : "Nueva cuenta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (!isFullscreen) return workspaceContent;
  return (
    <SpatialCanvas theme={theme} className="flex min-h-dvh flex-col lg:h-dvh">
      <PosTopBar
        bootstrap={bootstrap}
        activeOrderId={activeOrder?.id ?? null}
        personName={bootstrap.activeOperatorName ?? personName}
        canOpenMenu={canOpenMenu}
      />
      <div className="shrink-0 empty:hidden lg:px-4 lg:pt-3">
        <PrintBridge />
      </div>
      <main className="flex min-h-0 flex-1 flex-col">{workspaceContent}</main>
    </SpatialCanvas>
  );
}
