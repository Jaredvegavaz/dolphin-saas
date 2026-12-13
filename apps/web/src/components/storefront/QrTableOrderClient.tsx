"use client";

import { useMemo, useState, useTransition } from "react";
import { Search, Send, UtensilsCrossed } from "lucide-react";
import {
  Badge,
  Button,
  DishCard,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  SpatialCanvas,
  toast,
  type PillBarItem,
} from "@dolphin/ui";
import {
  callWaiterFromQrAction,
  submitQrTableOrderAction,
} from "@/actions/storefront-qr-actions";
import { formatMxn } from "@/components/pos/types";
import { QrActiveOrderBanner } from "./QrActiveOrderBanner";
import { QrRoundTraySheet } from "./QrRoundTraySheet";
import { StorefrontHeader } from "./StorefrontHeader";
import {
  StorefrontItemSheet,
  type StorefrontCartDraftItem,
} from "./StorefrontItemSheet";
import type {
  PublicMenuItemDto,
  PublicQrActiveOrderSummaryDto,
  PublicQrTableBootstrapDto,
} from "./types";

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `qr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function QrTableOrderClient({
  bootstrap,
}: {
  bootstrap: PublicQrTableBootstrapDto;
}) {
  const { storefront, table, categories, items } = bootstrap;
  const [activeOrder, setActiveOrder] = useState<PublicQrActiveOrderSummaryDto | null>(
    bootstrap.activeOrder,
  );
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeItem, setActiveItem] = useState<PublicMenuItemDto | null>(null);
  const [roundItems, setRoundItems] = useState<StorefrontCartDraftItem[]>([]);
  const [trayOpen, setTrayOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [waiterCalledRecently, setWaiterCalledRecently] = useState(false);
  const [isSendingRound, startSendRound] = useTransition();
  const [isCallingWaiter, startCallWaiter] = useTransition();

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.categoryId) {
        map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [items]);

  const pillItems: PillBarItem[] = useMemo(
    () => [
      { id: "all", label: "Todo el menú", count: items.length },
      ...categories
        .filter((c) => (categoryCounts.get(c.id) ?? 0) > 0)
        .map((c) => ({
          id: c.id,
          label: c.name,
          count: categoryCounts.get(c.id) ?? 0,
        })),
    ],
    [categories, categoryCounts, items.length],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== "all" && item.categoryId !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, searchQuery, selectedCategory]);

  const roundCount = roundItems.reduce((sum, l) => sum + l.qty, 0);
  const roundSubtotalCents = roundItems.reduce(
    (sum, l) => sum + l.unitEstimatedCents * l.qty,
    0,
  );

  function addToRound(
    selection: Omit<StorefrontCartDraftItem, "localId" | "clientLineUuid">,
  ) {
    setRoundItems((prev) => [
      ...prev,
      {
        ...selection,
        localId: makeUuid(),
        clientLineUuid: makeUuid(),
      },
    ]);
    toast.success(`${selection.menuItem.name} agregado a tu ronda`);
  }

  function handleQuickAdd(item: PublicMenuItemDto) {
    if (
      item.variants.length > 0 ||
      item.modifierGroups.length > 0 ||
      item.comboGroups.length > 0
    ) {
      setActiveItem(item);
      return;
    }
    addToRound({
      menuItem: item,
      variantId: null,
      variantName: null,
      qty: 1,
      selectedModifiers: [],
      comboSelections: [],
      summaryText: null,
      unitEstimatedCents: item.basePriceCents,
      customerNote: null,
    });
  }

  function handleCallWaiter() {
    startCallWaiter(async () => {
      const res = await callWaiterFromQrAction({
        slug: storefront.slug,
        qrIdentifier: table.qrIdentifier,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setWaiterCalledRecently(true);
      toast.success(`Un mesero va en camino a ${res.data.tableName}`);
    });
  }

  function handleSubmitRound() {
    if (roundItems.length === 0) return;
    startSendRound(async () => {
      const res = await submitQrTableOrderAction({
        slug: storefront.slug,
        qrIdentifier: table.qrIdentifier,
        clientRoundUuid: makeUuid(),
        customerName: customerName.trim() || null,
        orderKitchenNote: orderNote.trim() || null,
        lines: roundItems.map((l) => ({
          clientLineUuid: l.clientLineUuid,
          menuItemId: l.menuItem.id,
          variantId: l.variantId,
          qty: l.qty,
          selectedModifiers: l.selectedModifiers,
          comboSelections: l.comboSelections,
          kitchenNote: l.customerNote,
          customerNote: l.customerNote,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveOrder(res.data.activeOrder);
      setRoundItems([]);
      setOrderNote("");
      setTrayOpen(false);
      toast.success(
        `Enviado a cocina (${res.data.addedCount} ${res.data.addedCount === 1 ? "platillo" : "platillos"})`,
      );
    });
  }

  return (
    <SpatialCanvas as="main" className="pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6 sm:py-7">
        <StorefrontHeader
          storefront={storefront}
          mode="qr"
          tableName={table.name}
          callingWaiter={isCallingWaiter}
          waiterCalledRecently={waiterCalledRecently}
          onCallWaiter={handleCallWaiter}
        />

        {!storefront.qrSelfOrderEnabled ? (
          <GlassPanel
            plane={2}
            radius="card"
            className="border border-[var(--status-warning)] bg-[var(--status-warning-soft)] p-5"
          >
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              Auto-pedido QR pausado temporalmente
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Puedes consultar el menú aquí y pedir directamente con tu mesero.
            </p>
          </GlassPanel>
        ) : null}

        {activeOrder ? <QrActiveOrderBanner activeOrder={activeOrder} /> : null}

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <PillBar
            items={pillItems}
            value={selectedCategory}
            onValueChange={setSelectedCategory}
            ariaLabel="Categorías del menú"
          />

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en el menú..."
              className="pl-10"
              aria-label="Buscar platillos"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <GlassPanel plane={1} radius="card" className="p-8">
            <EmptyState
              icon={<UtensilsCrossed className="h-7 w-7" aria-hidden="true" />}
              title="Sin platillos coincidentes"
              description="Prueba con otra categoría o limpia el buscador."
            />
          </GlassPanel>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredItems.map((item) => (
              <DishCard
                key={item.id}
                title={item.name}
                subtitle={item.description ?? undefined}
                price={formatMxn(item.basePriceCents)}
                imageUrl={item.imageUrl}
                allergens={item.allergenTags}
                hasAllergens={item.hasMedicalAllergyWarning}
                snoozed={item.snoozed}
                disabled={!storefront.qrSelfOrderEnabled || !storefront.isOpen}
                badge={item.isFavorite ? "Favorito" : undefined}
                onSelect={() => setActiveItem(item)}
                onAdd={() => handleQuickAdd(item)}
              />
            ))}
          </div>
        )}
      </div>

      {roundCount > 0 ? (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-xl">
          <GlassPanel
            plane={3}
            radius="pill"
            className="flex items-center justify-between gap-3 p-2 pl-4"
          >
            <div className="flex items-center gap-2.5">
              <Badge variant="occupied" size="md">
                {roundCount}
              </Badge>
              <div className="flex flex-col">
                <span className="text-xs text-[var(--ink-secondary)]">
                  Nueva ronda · {table.name}
                </span>
                <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                  {formatMxn(roundSubtotalCents)}
                </span>
              </div>
            </div>
            <Button variant="primary" size="md" onClick={() => setTrayOpen(true)}>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Enviar a cocina</span>
            </Button>
          </GlassPanel>
        </div>
      ) : null}

      <StorefrontItemSheet
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onConfirm={addToRound}
      />

      <QrRoundTraySheet
        open={trayOpen}
        onOpenChange={setTrayOpen}
        tableName={table.name}
        roundItems={roundItems}
        roundSubtotalCents={roundSubtotalCents}
        customerName={customerName}
        onCustomerNameChange={setCustomerName}
        orderNote={orderNote}
        onOrderNoteChange={setOrderNote}
        isSending={isSendingRound}
        canSubmit={
          roundItems.length > 0 &&
          storefront.qrSelfOrderEnabled &&
          storefront.isOpen
        }
        onUpdateQty={(localId, qty) =>
          setRoundItems((prev) =>
            prev.map((item) =>
              item.localId === localId ? { ...item, qty } : item,
            ),
          )
        }
        onRemoveItem={(localId) =>
          setRoundItems((prev) =>
            prev.filter((item) => item.localId !== localId),
          )
        }
        onSubmit={handleSubmitRound}
      />
    </SpatialCanvas>
  );
}
