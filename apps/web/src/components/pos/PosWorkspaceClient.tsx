"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Maximize2,
  Moon,
  Search,
  Sun,
  UserCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DishCard,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  SpatialCanvas,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { addOrderItemAction } from "@/actions/pos-order-items";
import { openOrCreateOrderAction } from "@/actions/pos-orders";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { AddOrderItemInput } from "@/schemas/pos";
import { ItemCustomizerSheet } from "./ItemCustomizerSheet";
import { PosTicketPanel, type DraftOrderSettings } from "./PosTicketPanel";
import {
  formatMxn,
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosWorkspaceBootstrap,
} from "./types";

export function PosWorkspaceClient({
  bootstrap,
  mode,
  initialTableId,
}: {
  bootstrap: PosWorkspaceBootstrap;
  mode: "table" | "fullscreen";
  initialTableId?: string;
}) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [selectedCategoryId, setSelectedCategoryId] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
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

  const filteredItems = bootstrap.items.filter((item) => {
    if (selectedCategoryId !== "ALL" && item.categoryId !== selectedCategoryId) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.sku ?? "").toLowerCase().includes(q) ||
      (item.barcode ?? "").toLowerCase().includes(q)
    );
  });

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

  async function submitItemToOrder(payload: Omit<AddOrderItemInput, "orderId">) {
    if (!bootstrap.permissions.canTakeOrders) {
      toast.error("Tu operador actual no tiene permiso para agregar platillos");
      return;
    }
    setAddingItemId(payload.menuItemId);
    try {
      const orderId = await ensureActiveOrderId();
      if (!orderId) return;
      const res = await addOrderItemAction({ ...payload, orderId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveOrder(res.data.order);
      setCustomizingItem(null);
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

  const workspaceContent = (
    <div className="flex flex-col gap-4">
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="glass" size="sm">
            <Link href="/app/mesas">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Mesas
            </Link>
          </Button>
          <div>
            <h1 className="text-base font-semibold text-[var(--ink-primary)]">
              {mode === "table" && initialTable
                ? `${initialTable.name} · ${bootstrap.locationName}`
                : `Terminal POS · ${bootstrap.locationName}`}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
              {bootstrap.activeOperatorName ? (
                <Badge variant="available">
                  <UserCheck className="h-3 w-3" aria-hidden="true" />
                  {bootstrap.activeOperatorName}
                </Badge>
              ) : null}
              <StatusPill variant={bootstrap.activeSession ? "available" : "warning"}>
                {bootstrap.activeSession
                  ? `Turno ${bootstrap.activeSession.code}`
                  : "Sin turno de caja"}
              </StatusPill>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "fullscreen" && bootstrap.openOrders.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {bootstrap.openOrders.slice(0, 4).map((openOrd) => (
                <Button
                  key={openOrd.id}
                  type="button"
                  size="sm"
                  variant={activeOrder?.id === openOrd.id ? "brand" : "glass"}
                  onClick={() => router.push(`/pos?orderId=${openOrd.id}`)}
                >
                  {openOrd.tableName ?? openOrd.orderNumber}
                </Button>
              ))}
            </div>
          ) : null}

          {mode === "table" && activeOrder ? (
            <Button asChild variant="glass" size="sm">
              <Link href={`/pos?orderId=${activeOrder.id}`}>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                POS completo
              </Link>
            </Button>
          ) : null}

          {mode === "fullscreen" ? (
            <Button
              type="button"
              variant="glass"
              size="icon"
              aria-label="Cambiar tema"
              onClick={toggleTheme}
            >
              {theme === "spatial-dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      <div className="grid gap-4 lg:grid-cols-[1fr_410px] xl:grid-cols-[1fr_430px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillBar
              ariaLabel="Categorías del menú"
              value={selectedCategoryId}
              onValueChange={setSelectedCategoryId}
              items={[
                { id: "ALL", label: "Todos", count: bootstrap.items.length },
                ...bootstrap.categories.map((c) => ({
                  id: c.id,
                  label: c.name,
                  count: bootstrap.items.filter((i) => i.categoryId === c.id).length,
                })),
              ]}
            />

            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar platillo o SKU..."
                className="pl-9"
              />
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <EmptyState
              title="Sin platillos coincidentes"
              description="Prueba otra categoría o limpia la búsqueda actual."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((item) => {
                const complex = isComplexItem(item);
                const badgeText =
                  item.itemType === "COMBO"
                    ? "Combo"
                    : item.variants.length > 0
                      ? `${item.variants.length} tam.`
                      : item.modifierGroups.length > 0
                        ? "Opciones"
                        : undefined;

                return (
                  <DishCard
                    key={item.id}
                    title={item.name}
                    price={formatMxn(item.basePriceCents)}
                    subtitle={item.effectiveTaxRateLabel}
                    imageUrl={item.imageUrl}
                    allergens={item.allergenTags}
                    hasAllergens={item.hasMedicalAllergyWarning}
                    snoozed={item.snoozed}
                    snoozedLabel={item.snoozeReason ? `Agotado · ${item.snoozeReason}` : "Agotado"}
                    badge={badgeText}
                    disabled={addingItemId === item.id}
                    onSelect={() =>
                      complex ? setCustomizingItem(item) : handleDishTap(item)
                    }
                    onAdd={() => handleDishTap(item)}
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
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
            <DialogTitle>Ticket de venta generado</DialogTitle>
          </DialogHeader>
          <pre className="max-h-80 overflow-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--ink-primary)]">
            {settledReceipt ?? ""}
          </pre>
          <DialogFooter>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setSettledReceipt(null);
                if (mode === "table") router.push("/app/mesas");
                else router.refresh();
              }}
            >
              {mode === "table" ? "Volver a mesas" : "Nueva orden"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (mode === "fullscreen") {
    return (
      <SpatialCanvas theme={theme} className="min-h-screen p-3 sm:p-5">
        <div className="mx-auto w-full max-w-[1520px]">{workspaceContent}</div>
      </SpatialCanvas>
    );
  }

  return workspaceContent;
}
