"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SpatialCanvas, cn, toast } from "@dolphin/ui";
import { addOrderItemAction } from "@/actions/pos-order-items";
import { openOrCreateOrderAction } from "@/actions/pos-orders";
import { checkConnection, withTimeout } from "@/lib/connection";
import { useOfflineShell } from "@/lib/offline/use-offline-shell";
import { PrintBridge } from "@/components/printing/PrintBridge";
import type { NavAccess } from "@/components/shell/nav-items";
import { RegisterBar } from "@/components/shell/RegisterBar";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { CheckoutAccount, DeviceCharge, SettledSale } from "./checkout-types";
import { CheckoutDialog } from "./CheckoutDialog";
import { ItemCustomizerSheet, type ChosenDish, type NewDish } from "./ItemCustomizerSheet";
import { OpenAccountsMenu } from "./OpenAccountsMenu";
import { PosMobileAccountBar } from "./PosMobileAccountBar";
import { PosEmptyMenu } from "./PosEmptyMenu";
import { PosMenuBrowser } from "./PosMenuBrowser";
import { PosTicketPanel, type DraftOrderSettings } from "./PosTicketPanel";
import { OfflineNotice } from "./offline/OfflineNotice";
import { OfflineTicketPanel } from "./offline/OfflineTicketPanel";
import { useDeviceAccount } from "./offline/useDeviceAccount";
import { useRegisterConnection } from "./offline/useRegisterConnection";
import { getOrderTitleWithFolio } from "./order-title";
import { announceSettledSale } from "./settled-sale";
import { useLiveAccounts } from "./useLiveAccounts";
import {
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosWorkspaceBootstrap,
} from "./types";

/** Longer than any normal answer, short enough for the person to find out and go on. */
const ADD_TIMEOUT_MS = 8_000;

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
  const [addingItemId, setAddingItemId] = useState<string | null>(null);

  const [draftSettings, setDraftSettings] = useState(() => createDraft(bootstrap, initialTableId));

  useOfflineShell("/pos");
  const { accounts, refreshAccounts } = useLiveAccounts({
    initialAccounts: bootstrap.openAccounts,
    activeOrder,
    onOrderChanged: setActiveOrder,
    onOrderClosed: () => leaveAccount(),
  });
  const { isOnline, savedSales, retrySale } = useRegisterConnection(
    bootstrap.locationId,
    refreshAccounts,
  );
  const device = useDeviceAccount({
    locationId: bootstrap.locationId,
    personName: bootstrap.activeOperatorName ?? personName,
  });
  // An account started without internet is finished the same way, even if it comes back.
  const usesDevice = device.dishes.length > 0 || (!isOnline && !activeOrder);
  const chargedHere = new Set(savedSales.map((sale) => sale.orderId));
  const openAccounts = accounts.filter((account) => !chargedHere.has(account.id));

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

  function addToDevice(dish: NewDish, chosen: ChosenDish): boolean {
    if (!bootstrap.menuPricesApply) {
      // Its prices are worked out by the server, so the total here could be wrong.
      toast.warning("Sin internet solo puedes cobrar cuentas ya abiertas", {
        description: "Esta caja usa una lista de precios especial.",
      });
      return false;
    }
    device.addDish(dish, chosen);
    setCustomizingItem(null);
    return true;
  }

  async function submitItemToOrder(payload: NewDish, chosen: ChosenDish): Promise<boolean> {
    if (!bootstrap.permissions.canTakeOrders) {
      toast.error("Tu puesto no permite agregar platillos");
      return false;
    }
    if (usesDevice) return addToDevice(payload, chosen);
    if (!isOnline) {
      toast.warning("Sin internet no se agregan platillos a esta cuenta", {
        description: "Puedes cobrarla como está, o empezar una cuenta nueva para lo demás.",
      });
      return false;
    }
    setAddingItemId(payload.menuItemId);
    try {
      const orderId = await withTimeout(ensureActiveOrderId(), ADD_TIMEOUT_MS);
      if (!orderId) return false;
      const res = await withTimeout(addOrderItemAction({ ...payload, orderId }), ADD_TIMEOUT_MS);
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      setActiveOrder(res.data.order);
      setCustomizingItem(null);
      return true;
    } catch {
      const answers = await checkConnection();
      toast.error(`No se agregó ${chosen.name}`, {
        description: answers
          ? "Intenta otra vez."
          : "Se fue el internet. Puedes seguir cobrando; tócalo otra vez.",
      });
      return false;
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
    void submitItemToOrder(
      { menuItemId: item.id, qty: 1, selectedModifiers: [], comboSelections: [] },
      { name: item.name, detail: "", unitCents: item.basePriceCents },
    );
  }

  function startNewAccount() {
    setActiveOrder(null);
    setDraftSettings(createDraft(bootstrap, null));
    // Changing pages needs the server; without it only the address is left clean.
    if (isOnline) router.push("/pos");
    else window.history.replaceState(null, "", "/pos");
  }

  function handleSavedOnDevice(account: CheckoutAccount, charge: DeviceCharge) {
    if (!device.saveCharge(account, charge)) return;
    if (account.orderId && account.orderId === activeOrder?.id) startNewAccount();
  }

  /** A paid account leaves the screen by itself, ready for the next one. */
  function handleSettled(sale: SettledSale) {
    announceSettledSale(sale);
    leaveAccount();
  }

  function leaveAccount() {
    setActiveOrder(null);
    if (initialTableId) router.push("/app/mesas");
    else startNewAccount();
    router.refresh();
    // On a phone the account is under the dishes, and the next sale starts at the top.
    window.scrollTo({ top: 0 });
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
      <OfflineNotice isOnline={isOnline} sales={savedSales} onRetry={retrySale} />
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
              openAccounts.length > 0 || activeOrder ? (
                <OpenAccountsMenu
                  orders={openAccounts}
                  activeOrderId={activeOrder?.id ?? null}
                  onNewAccount={startNewAccount}
                  onChargeWithoutInternet={
                    isOnline
                      ? undefined
                      : (account) =>
                          device.chargeAccount({
                            orderId: account.id,
                            title: getOrderTitleWithFolio(account),
                            pendingCents: account.pendingCents,
                          })
                  }
                />
              ) : null
            }
            onSelect={handleDishTap}
          />

          <div ref={ticketRef} className="scroll-mt-32 lg:min-h-0">
            {usesDevice ? (
              <OfflineTicketPanel
                dishes={device.dishes}
                canCharge={bootstrap.permissions.canSettlePayments}
                onQtyChange={device.changeQty}
                onDiscard={device.discard}
                onCheckout={device.chargeNewSale}
              />
            ) : (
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
                onOrderSettled={handleSettled}
                onAccountVoided={leaveAccount}
                onSaveOnDevice={isOnline ? undefined : handleSavedOnDevice}
              />
            )}
          </div>
        </main>
      ) : (
        <main className="grid flex-1 place-items-center p-4">
          <h1 className="sr-only">Vender</h1>
          <PosEmptyMenu canAddDishes={bootstrap.permissions.canManageCatalog} />
        </main>
      )}

      {activeOrder ? <PosMobileAccountBar order={activeOrder} ticketRef={ticketRef} /> : null}

      {device.charging ? (
        <CheckoutDialog
          open
          onOpenChange={(open) => !open && device.stopCharging()}
          account={device.charging}
          paymentMethods={bootstrap.paymentMethods}
          terminal={bootstrap.terminal}
          activeSession={bootstrap.activeSession}
          onSettled={handleSettled}
          onSaveOnDevice={(charge) => {
            if (device.charging) handleSavedOnDevice(device.charging, charge);
          }}
        />
      ) : null}

      <ItemCustomizerSheet
        item={customizingItem}
        courses={activeOrder?.courses ?? []}
        onClose={() => setCustomizingItem(null)}
        onConfirm={submitItemToOrder}
      />
    </SpatialCanvas>
  );
}
