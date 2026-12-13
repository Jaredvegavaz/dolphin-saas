"use client";

import { useMemo, useState, useTransition } from "react";
import { MapPin, Search, ShoppingBag } from "lucide-react";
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
import { checkStorefrontDeliveryZoneAction } from "@/actions/storefront-public-actions";
import { formatMxn } from "@/components/pos/types";
import {
  matchDeliveryZoneForPostalCode,
  type DeliveryZoneMatchResult,
} from "@/lib/storefront/delivery-zones";
import { StorefrontCartDrawer } from "./StorefrontCartDrawer";
import { StorefrontHeader, type StorefrontServiceMode } from "./StorefrontHeader";
import {
  StorefrontItemSheet,
  type StorefrontCartDraftItem,
} from "./StorefrontItemSheet";
import type { PublicMenuItemDto, PublicStorefrontBootstrapDto } from "./types";

function makeClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StorefrontClient({
  bootstrap,
}: {
  bootstrap: PublicStorefrontBootstrapDto;
}) {
  const { storefront, categories, items, deliveryZones } = bootstrap;
  const initialMode: StorefrontServiceMode = storefront.pickupEnabled
    ? "TAKEOUT"
    : "DELIVERY";

  const [serviceMode, setServiceMode] = useState<StorefrontServiceMode>(initialMode);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeItem, setActiveItem] = useState<PublicMenuItemDto | null>(null);
  const [cart, setCart] = useState<StorefrontCartDraftItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [postalCode, setPostalCode] = useState("");
  const [deliveryCheck, setDeliveryCheck] =
    useState<DeliveryZoneMatchResult | null>(null);
  const [isCheckingCp, startCpTransition] = useTransition();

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

  const itemsCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const itemsSubtotalCents = cart.reduce(
    (sum, item) => sum + item.unitEstimatedCents * item.qty,
    0,
  );

  function addItemToCart(
    selection: Omit<StorefrontCartDraftItem, "localId" | "clientLineUuid">,
  ) {
    setCart((prev) => {
      const next = [
        ...prev,
        {
          ...selection,
          localId: makeClientUuid(),
          clientLineUuid: makeClientUuid(),
        },
      ];
      if (postalCode.length === 5 && deliveryCheck?.covered) {
        const nextSubtotal = next.reduce(
          (s, l) => s + l.unitEstimatedCents * l.qty,
          0,
        );
        setDeliveryCheck(
          matchDeliveryZoneForPostalCode(deliveryZones, postalCode, nextSubtotal),
        );
      }
      return next;
    });
    toast.success(`${selection.menuItem.name} agregado al pedido`);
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
    addItemToCart({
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

  function handleBannerCheckCp() {
    startCpTransition(async () => {
      const res = await checkStorefrontDeliveryZoneAction({
        slug: storefront.slug,
        postalCode,
        itemsSubtotalCents,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDeliveryCheck(res.data);
      if (!res.data.covered) {
        toast.error("Código postal fuera de cobertura");
      } else {
        toast.success(`Cobertura confirmada: ${res.data.zone.name}`);
      }
    });
  }

  const effectiveDeliveryCheck =
    serviceMode === "DELIVERY" && postalCode.length === 5 && deliveryCheck
      ? matchDeliveryZoneForPostalCode(
          deliveryZones,
          postalCode,
          itemsSubtotalCents,
        )
      : deliveryCheck;

  return (
    <SpatialCanvas as="main" className="pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6 sm:py-7">
        <StorefrontHeader
          storefront={storefront}
          mode="storefront"
          serviceMode={serviceMode}
          onServiceModeChange={setServiceMode}
        />

        {!storefront.isOpen ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-4 py-3 text-sm text-[var(--ink-primary)]"
          >
            La sucursal está cerrada temporalmente. Puedes consultar el menú, pero no es posible confirmar pedidos en este momento.
          </GlassPanel>
        ) : null}

        {serviceMode === "DELIVERY" ? (
          <GlassPanel plane={2} radius="card" className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-5 w-5 shrink-0 text-[var(--accent-secondary)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">
                    Verifica tu zona de entrega
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {effectiveDeliveryCheck?.covered
                      ? `${effectiveDeliveryCheck.zone.name} · ${
                          effectiveDeliveryCheck.freeDeliveryApplied
                            ? "Envío gratis"
                            : `Envío ${formatMxn(effectiveDeliveryCheck.feeCents)}`
                        } · ~${effectiveDeliveryCheck.zone.estimatedMinutes} min`
                      : effectiveDeliveryCheck && !effectiveDeliveryCheck.covered
                        ? "Código postal fuera de cobertura de entrega"
                        : "Ingresa tu código postal (5 dígitos) para calcular el envío"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={postalCode}
                  onChange={(e) => {
                    setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 5));
                    setDeliveryCheck(null);
                  }}
                  placeholder="CP 5 dígitos"
                  inputMode="numeric"
                  maxLength={5}
                  className="w-36"
                  aria-label="Código postal para entrega"
                />
                <Button
                  variant="brand"
                  size="sm"
                  loading={isCheckingCp}
                  disabled={postalCode.length !== 5}
                  onClick={handleBannerCheckCp}
                >
                  Verificar
                </Button>
              </div>
            </div>
          </GlassPanel>
        ) : null}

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
              placeholder="Buscar platillos o bebidas..."
              className="pl-10"
              aria-label="Buscar platillos"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <GlassPanel plane={1} radius="card" className="p-8">
            <EmptyState
              icon={<ShoppingBag className="h-7 w-7" aria-hidden="true" />}
              title="Sin platillos disponibles"
              description="Prueba con otra categoría o borra el filtro de búsqueda."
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
                snoozedLabel={item.snoozeReason ? `Agotado · ${item.snoozeReason}` : "Agotado"}
                badge={item.isFavorite ? "Favorito" : undefined}
                onSelect={() => setActiveItem(item)}
                onAdd={() => handleQuickAdd(item)}
              />
            ))}
          </div>
        )}
      </div>

      {itemsCount > 0 ? (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-xl">
          <GlassPanel
            plane={3}
            radius="pill"
            className="flex items-center justify-between gap-3 p-2 pl-4"
          >
            <div className="flex items-center gap-2.5">
              <Badge variant="occupied" size="md">
                {itemsCount}
              </Badge>
              <div className="flex flex-col">
                <span className="text-xs text-[var(--ink-secondary)]">
                  Subtotal pedido
                </span>
                <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                  {formatMxn(itemsSubtotalCents)}
                </span>
              </div>
            </div>
            <Button variant="primary" size="md" onClick={() => setCartOpen(true)}>
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Ver pedido</span>
            </Button>
          </GlassPanel>
        </div>
      ) : null}

      <StorefrontItemSheet
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onConfirm={addItemToCart}
      />

      <StorefrontCartDrawer
        open={cartOpen}
        onOpenChange={setCartOpen}
        storefront={storefront}
        serviceMode={serviceMode}
        cart={cart}
        postalCode={postalCode}
        onPostalCodeChange={setPostalCode}
        deliveryCheck={effectiveDeliveryCheck}
        onDeliveryCheckChange={setDeliveryCheck}
        onUpdateQty={(localId, qty) =>
          setCart((prev) =>
            prev.map((line) => (line.localId === localId ? { ...line, qty } : line)),
          )
        }
        onRemoveItem={(localId) =>
          setCart((prev) => prev.filter((line) => line.localId !== localId))
        }
        onOrderSuccess={() => setCart([])}
      />
    </SpatialCanvas>
  );
}
