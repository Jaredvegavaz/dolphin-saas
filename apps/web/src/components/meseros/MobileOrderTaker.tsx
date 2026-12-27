"use client";

import { useState } from "react";
import { Ban, Plus, Search, TriangleAlert } from "lucide-react";
import {
  Badge,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  cn,
  toast,
} from "@dolphin/ui";
import { writeDeclaredAllergy } from "@/lib/allergy-note";
import {
  formatMxn,
  type PosCatalogCategoryDto,
  type PosCatalogItemDto,
  type PosOrderDetailDto,
} from "@/components/pos/types";
import type {
  SubmitWaiterRoundInput,
  WaiterOfflineRoundLineSummary,
} from "@/schemas/waiter";
import { DraftRoundTray, type DraftRoundLine } from "./DraftRoundTray";
import { WaiterItemSheet, type WaiterDraftSelection } from "./WaiterItemSheet";

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `w-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface MobileOrderTakerProps {
  order: PosOrderDetailDto;
  categories: PosCatalogCategoryDto[];
  items: PosCatalogItemDto[];
  isOnline: boolean;
  onSubmitRound: (
    input: SubmitWaiterRoundInput,
    summaries: WaiterOfflineRoundLineSummary[],
  ) => Promise<boolean>;
}

export function MobileOrderTaker({
  order,
  categories,
  items,
  isOnline,
  onSubmitRound,
}: MobileOrderTakerProps) {
  const defaultCourse =
    order.courses.find((c) => c.name.toLowerCase().includes("fuerte")) ??
    order.courses[0] ??
    null;

  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    defaultCourse?.id ?? "",
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [customizingItem, setCustomizingItem] = useState<PosCatalogItemDto | null>(null);
  const [draftLines, setDraftLines] = useState<DraftRoundLine[]>([]);
  const [roundNote, setRoundNote] = useState("");
  const [allergy, setAllergy] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeCourseId =
    order.courses.some((c) => c.id === selectedCourseId)
      ? selectedCourseId
      : (order.courses[0]?.id ?? "");

  const filteredItems = items.filter((item) => {
    if (selectedCategoryId !== "ALL" && item.categoryId !== selectedCategoryId) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.description ?? "").toLowerCase().includes(q) ||
      (item.sku ?? "").toLowerCase().includes(q)
    );
  });

  function isComplexItem(item: PosCatalogItemDto): boolean {
    return (
      item.variants.length > 0 ||
      item.modifierGroups.length > 0 ||
      (item.itemType === "COMBO" && item.comboGroups.length > 0)
    );
  }

  function handleQuickAdd(item: PosCatalogItemDto) {
    if (item.snoozed) return;
    if (isComplexItem(item)) {
      setCustomizingItem(item);
      return;
    }

    setDraftLines((prev) => {
      const idx = prev.findIndex(
        (l) =>
          l.menuItem.id === item.id &&
          l.variantId === null &&
          l.orderCourseId === (activeCourseId || null) &&
          l.selectedModifiers.length === 0 &&
          l.kitchenNote === null,
      );
      if (idx >= 0) {
        const existing = prev[idx]!;
        const next = [...prev];
        next[idx] = { ...existing, qty: existing.qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          clientLineUuid: createUuid(),
          menuItem: item,
          variantId: null,
          variantName: null,
          orderCourseId: activeCourseId || null,
          qty: 1,
          selectedModifiers: [],
          comboSelections: [],
          modifierSummary: null,
          unitEstimatedCents: item.basePriceCents,
          kitchenNote: null,
        },
      ];
    });
  }

  function handleCustomConfirm(sel: WaiterDraftSelection) {
    setDraftLines((prev) => [
      ...prev,
      {
        clientLineUuid: createUuid(),
        menuItem: sel.menuItem,
        variantId: sel.variantId,
        variantName: sel.variantName,
        orderCourseId: sel.orderCourseId,
        qty: sel.qty,
        selectedModifiers: sel.selectedModifiers,
        comboSelections: sel.comboSelections,
        modifierSummary: sel.modifierSummary,
        unitEstimatedCents: sel.unitEstimatedCents,
        kitchenNote: sel.kitchenNote,
      },
    ]);
  }

  function adjustDraftQty(clientLineUuid: string, delta: number) {
    setDraftLines((prev) =>
      prev
        .map((l) =>
          l.clientLineUuid === clientLineUuid ? { ...l, qty: l.qty + delta } : l,
        )
        .filter((l) => l.qty > 0),
    );
  }

  async function handleSendRound() {
    if (draftLines.length === 0) {
      toast.error("Agrega al menos un platillo a la ronda");
      return;
    }

    setSubmitting(true);
    try {
      const input: SubmitWaiterRoundInput = {
        clientRoundUuid: createUuid(),
        orderId: order.id,
        lines: draftLines.map((l) => ({
          clientLineUuid: l.clientLineUuid,
          menuItemId: l.menuItem.id,
          variantId: l.variantId,
          orderCourseId: l.orderCourseId,
          qty: l.qty,
          selectedModifiers: l.selectedModifiers,
          comboSelections: l.comboSelections,
          kitchenNote: l.kitchenNote,
        })),
        orderKitchenNote:
          (allergy?.trim()
            ? writeDeclaredAllergy(roundNote, allergy)
            : roundNote.trim()) || undefined,
        hasAllergy: allergy !== null || undefined,
      };

      const summaries: WaiterOfflineRoundLineSummary[] = draftLines.map((l) => ({
        name: l.variantName ? `${l.menuItem.name} · ${l.variantName}` : l.menuItem.name,
        qty: l.qty,
        subtotalCents: l.unitEstimatedCents * l.qty,
        kitchenNote: l.kitchenNote,
      }));

      const cleared = await onSubmitRound(input, summaries);
      if (cleared) {
        setDraftLines([]);
        setRoundNote("");
        setAllergy(null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const categoryPills = [
    { id: "ALL", label: "Todos", count: items.length },
    ...categories.map((cat) => ({
      id: cat.id,
      label: cat.name,
      count: items.filter((i) => i.categoryId === cat.id).length,
    })),
  ];

  return (
    <div className="flex flex-col gap-3">
      {order.courses.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Tiempo destino
          </span>
          <PillBar
            ariaLabel="Tiempo de servicio"
            value={activeCourseId}
            onValueChange={setSelectedCourseId}
            items={order.courses.map((c) => ({ id: c.id, label: c.name }))}
            className="w-full"
          />
        </div>
      ) : null}

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
          aria-hidden="true"
        />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar platillo o bebida..."
          aria-label="Buscar platillo o bebida"
          className="pl-10"
        />
      </div>

      <PillBar
        ariaLabel="Categorías del menú"
        value={selectedCategoryId}
        onValueChange={setSelectedCategoryId}
        items={categoryPills}
        className="w-full"
      />

      {filteredItems.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title="Sin platillos coincidentes"
            description="Limpia la búsqueda o elige otra categoría del menú."
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredItems.map((item) => {
            const draftCount = draftLines
              .filter((d) => d.menuItem.id === item.id)
              .reduce((acc, d) => acc + d.qty, 0);
            const hasAllergens =
              item.hasMedicalAllergyWarning || item.allergenTags.length > 0;

            return (
              <GlassPanel
                key={item.id}
                plane={2}
                radius="card"
                className={cn(
                  "flex items-center justify-between gap-3 border border-[var(--border-subtle)] p-3",
                  item.snoozed && "opacity-65",
                )}
              >
                <button
                  type="button"
                  disabled={item.snoozed}
                  onClick={() => setCustomizingItem(item)}
                  className="spatial-focus-ring flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center rounded-[var(--radius-control)] px-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {item.name}
                    </span>
                    {draftCount > 0 ? (
                      <Badge variant="occupied" className="tabular-nums">
                        {draftCount} en ronda
                      </Badge>
                    ) : null}
                    {hasAllergens ? (
                      <Badge variant="warning">
                        <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                        <span>Alérgeno</span>
                      </Badge>
                    ) : null}
                    {item.snoozed ? (
                      <Badge variant="danger">
                        <Ban className="h-3 w-3" aria-hidden="true" />
                        <span>Agotado</span>
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                    <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                      {formatMxn(item.basePriceCents)}
                    </span>
                    {isComplexItem(item) ? <span>· Toca para opciones</span> : null}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={item.snoozed}
                  onClick={() => handleQuickAdd(item)}
                  aria-label={`Agregar ${item.name}`}
                  className={cn(
                    "spatial-focus-ring inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] shadow-[var(--elevation-1)] transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94] motion-reduce:transition-none",
                    item.snoozed ? "cursor-not-allowed opacity-40" : "cursor-pointer spatial-hover-cta",
                  )}
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
              </GlassPanel>
            );
          })}
        </div>
      )}

      <DraftRoundTray
        draftLines={draftLines}
        roundNote={roundNote}
        allergy={allergy}
        onAllergyChange={setAllergy}
        onRoundNoteChange={setRoundNote}
        onAdjustQty={adjustDraftQty}
        onSubmit={handleSendRound}
        submitting={submitting}
        isOnline={isOnline}
      />

      <WaiterItemSheet
        item={customizingItem}
        courses={order.courses}
        defaultCourseId={activeCourseId || null}
        onClose={() => setCustomizingItem(null)}
        onConfirm={handleCustomConfirm}
      />
    </div>
  );
}
