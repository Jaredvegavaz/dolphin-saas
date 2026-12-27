"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SpatialCanvas, cn, toast } from "@dolphin/ui";
import { addOrderItemAction } from "@/actions/pos-order-items";
import { openOrCreateOrderAction } from "@/actions/pos-orders";
import { PrintBridge } from "@/components/printing/PrintBridge";
import type { NavAccess } from "@/components/shell/nav-items";
import { RegisterBar } from "@/components/shell/RegisterBar";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { AddOrderItemInput } from "@/schemas/pos";
import type { SettledSale } from "./CheckoutDialog";
import { ItemCustomizerSheet } from "./ItemCustomizerSheet";
import { OpenAccountsMenu } from "./OpenAccountsMenu";
import { PosMobileAccountBar } from "./PosMobileAccountBar";
import { PosEmptyMenu } from "./PosEmptyMenu";
import { PosMenuBrowser } from "./PosMenuBrowser";
import { PosTicketPanel, type DraftOrderSettings } from "./PosTicketPanel";
import { SettledSaleDialog } from "./SettledSaleDialog";
import {
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosWorkspaceBootstrap,
} from "./types";

function createDraft(
  { activeOrder, terminal }: PosWorkspaceBootstrap,
  tableId: string | null,
): DraftOrderSettings {
  return {
    serviceType: activeOrder?.serviceType ?? (tableId ? "DINE_IN" : "TAKEOUT"),
    tableId: activeOrder?.tableId ?? tableId,
    guestCount: activeOrder?.guestCount ?? 2,
    pricelistId: activeOrder?.pricelistId ?? terminal?.defaultPricelistId ?? null,
    customerName: activeOrder?.customerName ?? "",
    customerPhone: activeOrder?.customerPhone ?? "",
  };
}

/** The one screen where every account is taken and charged, at a table or not. */
export function PosWorkspaceClient({
  bootstrap,
  access,
  initialTableId = null,
  personName,
}: {
  bootstrap: PosWorkspaceBootstrap;
  access: NavAccess;
  /** Opened from the floor plan: after charging, the person goes back to it. */
  initialTableId?: string | null;
  /** Who signed in; a person identified with their PIN goes first. */
  personName: string;
}) {
  const router = useRouter();
  const { theme } = useTheme();
  const ticketRef = useRef<HTMLDivElement>(null);
  const [activeOrder, setActiveOrder] = useState<PosOrderDetailDto | null>(
    bootstrap.activeOrder,
  );
  const [customizingItem, setCustomizingItem] = useState<PosCatalogItemDto | null>(null);
  const [settledSale, setSettledSale] = useState<SettledSale | null>(null);
  const [addingItemId, setAddingItemId] = useState<string | null>(null);

  const [draftSettings, setDraftSettings] = useState(() => createDraft(bootstrap, initialTableId));

  const usesTables = !access.hiddenFeatures.includes("tables");
  const allergensByItem = useMemo(
    () => new Map(bootstrap.items.map((item) => [item.id, item.allergenTags])),
    [bootstrap.items],
  );

  function isComplexItem(item: PosCatalogItemDto): boolean {
    return (
      item.variants.length > 0 ||
      item.modifierGroups.length > 0 ||
      (item.itemType === "COMBO" && item.comboGroups.length > 0)
    );
  }

  async function ensureActiveOrderId(): Promise<string | null> {
    if (activeOrder) return activeOrder.id;
    const isDineIn = draftSettings.serviceType === "DINE_IN";
    if (isDineIn && usesTables && !draftSettings.tableId) {
      toast.error("Selecciona una mesa o cambia a Para llevar");
      return null;
    }
    const res = await openOrCreateOrderAction({
      serviceType: draftSettings.serviceType,
      tableId: isDineIn ? draftSettings.tableId : null,
      guestCount: isDineIn && usesTables ? draftSettings.guestCount : 1,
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
      toast.error("Tu puesto no permite agregar platillos");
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

  function startNewAccount() {
    setActiveOrder(null);
    setDraftSettings(createDraft(bootstrap, null));
    router.push("/pos");
  }

  function handleSettledClose() {
    setSettledSale(null);
    if (initialTableId) router.push("/app/mesas");
    else startNewAccount();
    router.refresh();
  }

  const hasMenu = bootstrap.items.length > 0 || activeOrder !== null;

  return (
    <SpatialCanvas theme={theme} className="flex min-h-dvh flex-col lg:h-dvh">
      <RegisterBar
        access={access}
        locationName={bootstrap.locationName}
        personName={bootstrap.activeOperatorName ?? personName}
        shiftMissing={!bootstrap.activeSession}
      />
      <div className="shrink-0 empty:hidden">
        <PrintBridge />
      </div>
      {hasMenu ? (
        <main
          className={cn(
            "grid gap-4 p-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_23.5rem] lg:gap-0 lg:p-0 xl:grid-cols-[minmax(0,1fr)_25rem]",
            activeOrder && "pb-24 lg:pb-0",
          )}
        >
          <h1 className="sr-only">Vender</h1>
          <PosMenuBrowser
            bootstrap={bootstrap}
            order={activeOrder}
            addingItemId={addingItemId}
            accounts={
              bootstrap.openOrders.length > 0 || activeOrder ? (
                <OpenAccountsMenu
                  orders={bootstrap.openOrders}
                  activeOrderId={activeOrder?.id ?? null}
                  onNewAccount={startNewAccount}
                />
              ) : null
            }
            onSelect={handleDishTap}
          />

          <div ref={ticketRef} className="scroll-mt-32 lg:min-h-0">
            <PosTicketPanel
              usesTables={usesTables}
              allergensByItem={allergensByItem}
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
              onOrderSettled={(sale) => {
                setActiveOrder(null);
                setSettledSale(sale);
              }}
            />
          </div>
        </main>
      ) : (
        <main className="grid flex-1 place-items-center p-4">
          <h1 className="sr-only">Vender</h1>
          <PosEmptyMenu canAddDishes={bootstrap.permissions.canManageCatalog} />
        </main>
      )}

      {activeOrder ? <PosMobileAccountBar order={activeOrder} ticketRef={ticketRef} /> : null}

      <ItemCustomizerSheet
        item={customizingItem}
        courses={activeOrder?.courses ?? []}
        canApplyDiscount={bootstrap.permissions.canVoidOrDiscount}
        onClose={() => setCustomizingItem(null)}
        onConfirm={submitItemToOrder}
      />

      <SettledSaleDialog
        sale={settledSale}
        nextLabel={initialTableId ? "Volver a mesas" : "Nueva cuenta"}
        onClose={handleSettledClose}
      />
    </SpatialCanvas>
  );
}
