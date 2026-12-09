"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  QuantityStepper,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  cn,
  toast,
} from "@dolphin/ui";
import {
  formatMxn,
  type PosCatalogItemDto,
  type PosOrderCourseDto,
} from "@/components/pos/types";
import type { ComboSelectionInput, ModifierSelectionInput } from "@/schemas/pos";

const QUICK_ALLERGY_CHIPS = [
  "Sin cebolla",
  "Sin picante",
  "Alergia a mariscos",
  "Alergia a nueces",
] as const;

export interface WaiterDraftSelection {
  menuItem: PosCatalogItemDto;
  variantId: string | null;
  variantName: string | null;
  orderCourseId: string | null;
  qty: number;
  selectedModifiers: ModifierSelectionInput[];
  comboSelections: ComboSelectionInput[];
  modifierSummary: string | null;
  unitEstimatedCents: number;
  kitchenNote: string | null;
}

export function WaiterItemSheet({
  item,
  courses,
  defaultCourseId,
  onClose,
  onConfirm,
}: {
  item: PosCatalogItemDto | null;
  courses: PosOrderCourseDto[];
  defaultCourseId: string | null;
  onClose: () => void;
  onConfirm: (selection: WaiterDraftSelection) => void;
}) {
  const [variantId, setVariantId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [qty, setQty] = useState(1);
  const [kitchenNote, setKitchenNote] = useState("");
  const [selectedMods, setSelectedMods] = useState<Record<string, string[]>>({});
  const [comboPicks, setComboPicks] = useState<Record<string, string[]>>({});

  function resetState() {
    setVariantId("");
    setCourseId("");
    setQty(1);
    setKitchenNote("");
    setSelectedMods({});
    setComboPicks({});
  }

  if (!item) {
    return <Sheet open={false} onOpenChange={() => undefined} />;
  }

  const resolvedVariantId = variantId || item.variants[0]?.id || "";
  const activeVariant = item.variants.find((v) => v.id === resolvedVariantId) ?? null;
  const resolvedCourseId = courseId || defaultCourseId || courses[0]?.id || "";

  const allSelectedIds = new Set<string>(Object.values(selectedMods).flat());
  const excludedIds = new Set<string>();
  for (const grp of item.modifierGroups) {
    for (const opt of grp.options) {
      if (allSelectedIds.has(opt.id)) {
        for (const ex of opt.excludedOptionIds) excludedIds.add(ex);
      }
    }
  }

  function toggleModifier(
    groupId: string,
    optionId: string,
    selectionType: "SINGLE" | "MULTI",
    maxSelect: number,
  ) {
    setSelectedMods((prev) => {
      const current = prev[groupId] ?? [];
      if (selectionType === "SINGLE") {
        return { ...prev, [groupId]: current.includes(optionId) ? [] : [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (maxSelect > 0 && current.length >= maxSelect) {
        toast.error(`Máximo ${maxSelect} opciones en este grupo`);
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  }

  function toggleComboPick(groupId: string, comboItemId: string, qtyMax: number) {
    setComboPicks((prev) => {
      const current = prev[groupId] ?? [];
      if (qtyMax === 1) {
        return { ...prev, [groupId]: current.includes(comboItemId) ? [] : [comboItemId] };
      }
      if (current.includes(comboItemId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== comboItemId) };
      }
      if (current.length >= qtyMax) {
        toast.error(`Máximo ${qtyMax} selección(es) en este grupo`);
        return prev;
      }
      return { ...prev, [groupId]: [...current, comboItemId] };
    });
  }

  let extraCents = 0;
  const modNames: string[] = [];
  const flatModifiers: ModifierSelectionInput[] = [];

  for (const grp of item.modifierGroups) {
    for (const optId of selectedMods[grp.id] ?? []) {
      const opt = grp.options.find((o) => o.id === optId);
      if (opt) {
        extraCents += opt.priceExtraCents;
        modNames.push(opt.name);
      }
      flatModifiers.push({ groupId: grp.id, optionId: optId });
    }
  }

  const comboSelections: ComboSelectionInput[] = [];
  for (const cg of item.comboGroups) {
    const picks = comboPicks[cg.id] ?? [];
    picks.forEach((comboItemId, idx) => {
      const ci = cg.items.find((c) => c.id === comboItemId);
      if (!ci) return;
      const isIncluded = !cg.isUpsell && idx < cg.qtyFree;
      extraCents += (isIncluded ? 0 : cg.basePriceCents) + ci.extraPriceCents;
      modNames.push(ci.name);
      comboSelections.push({
        groupId: cg.id,
        comboItemId: ci.id,
        menuItemId: ci.itemId,
        selectedModifiers: [],
      });
    });
  }

  const baseUnitCents = activeVariant ? activeVariant.priceCents : item.basePriceCents;
  const unitEstimatedCents = baseUnitCents + extraCents;

  function handleConfirm() {
    if (!item) return;
    for (const grp of item.modifierGroups) {
      const picks = selectedMods[grp.id] ?? [];
      const minReq = grp.isRequired ? Math.max(1, grp.minSelect) : grp.minSelect;
      if (picks.length < minReq) {
        toast.error(`Selecciona al menos ${minReq} opción(es) en ${grp.name}`);
        return;
      }
    }

    onConfirm({
      menuItem: item,
      variantId: activeVariant?.id ?? null,
      variantName: activeVariant?.name ?? null,
      orderCourseId: resolvedCourseId || null,
      qty,
      selectedModifiers: flatModifiers,
      comboSelections,
      modifierSummary: modNames.length > 0 ? modNames.join(", ") : null,
      unitEstimatedCents,
      kitchenNote: kitchenNote.trim() || null,
    });
    resetState();
    onClose();
  }

  return (
    <Sheet
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) {
          resetState();
          onClose();
        }
      }}
    >
      <SheetContent side="bottom" className="mx-auto max-h-[88dvh] max-w-lg gap-4 pb-8">
        <SheetHeader>
          <SheetTitle>{item.name}</SheetTitle>
          <SheetDescription>{item.description || item.effectiveTaxRateLabel}</SheetDescription>
        </SheetHeader>

        {item.hasMedicalAllergyWarning || item.allergenTags.length > 0 ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-xs text-[var(--ink-primary)]">
            <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
            <span>Alérgenos: {item.allergenTags.join(", ") || "Revisar con el comensal"}</span>
          </div>
        ) : null}

        {item.variants.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">Tamaño / variante</span>
            <div className="grid grid-cols-2 gap-2">
              {item.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariantId(v.id)}
                  className={cn(
                    "spatial-focus-ring flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm",
                    v.id === resolvedVariantId
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] font-semibold text-[var(--ink-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
                  )}
                >
                  <span className="truncate">{v.name}</span>
                  <span className="tabular-nums">{formatMxn(v.priceCents)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {item.modifierGroups.map((grp) => {
          const picks = selectedMods[grp.id] ?? [];
          return (
            <GlassPanel key={grp.id} plane={1} radius="card" className="flex flex-col gap-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">{grp.name}</span>
                <Badge variant={grp.isRequired ? "warning" : "neutral"}>
                  {grp.isRequired
                    ? `Obligatorio (${grp.minSelect || 1})`
                    : grp.selectionType === "SINGLE"
                      ? "Opcional · 1"
                      : `Hasta ${grp.maxSelect}`}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {grp.options.map((opt) => {
                  const selected = picks.includes(opt.id);
                  const blocked = !selected && excludedIds.has(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={blocked}
                      onClick={() =>
                        toggleModifier(grp.id, opt.id, grp.selectionType, grp.maxSelect)
                      }
                      className={cn(
                        "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 text-xs font-medium",
                        selected
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                          : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                        blocked && "cursor-not-allowed opacity-40",
                      )}
                    >
                      <span>{opt.name}</span>
                      {opt.priceExtraCents > 0 ? (
                        <span className="tabular-nums">+{formatMxn(opt.priceExtraCents)}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </GlassPanel>
          );
        })}

        {item.comboGroups.map((cg) => {
          const picks = comboPicks[cg.id] ?? [];
          return (
            <GlassPanel key={cg.id} plane={1} radius="card" className="flex flex-col gap-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">{cg.name}</span>
                <Badge variant={cg.qtyFree > 0 ? "available" : "neutral"}>
                  {cg.isUpsell
                    ? `Extra (${formatMxn(cg.basePriceCents)})`
                    : `Incluye ${cg.qtyFree} · Máx ${cg.qtyMax}`}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {cg.items.map((ci) => (
                  <button
                    key={ci.id}
                    type="button"
                    disabled={ci.snoozed}
                    onClick={() => toggleComboPick(cg.id, ci.id, cg.qtyMax)}
                    className={cn(
                      "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 text-xs font-medium",
                      picks.includes(ci.id)
                        ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                        : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                      ci.snoozed && "cursor-not-allowed line-through opacity-40",
                    )}
                  >
                    <span>{ci.name}</span>
                    {ci.extraPriceCents > 0 ? (
                      <span className="tabular-nums">+{formatMxn(ci.extraPriceCents)}</span>
                    ) : null}
                  </button>
                ))}
              </div>
            </GlassPanel>
          );
        })}

        {courses.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">Tiempo de servicio</span>
            <div className="flex flex-wrap gap-2">
              {courses.map((crs) => (
                <button
                  key={crs.id}
                  type="button"
                  onClick={() => setCourseId(crs.id)}
                  className={cn(
                    "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-3 text-xs font-medium",
                    resolvedCourseId === crs.id
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
                  )}
                >
                  {crs.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ALLERGY_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() =>
                  setKitchenNote((prev) => (prev ? `${prev}, ${chip}` : chip))
                }
                className="spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink-primary)]"
              >
                + {chip}
              </button>
            ))}
          </div>
          <FormField label="Nota para cocina o alergia">
            <Input
              value={kitchenNote}
              onChange={(e) => setKitchenNote(e.target.value)}
              placeholder="Ej. Sin cebolla, alergia a mariscos..."
            />
          </FormField>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-[var(--ink-secondary)]">Cantidad</span>
          <QuantityStepper value={qty} min={1} max={99} onValueChange={setQty} />
        </div>

        <SheetFooter className="flex-row gap-2 pt-1">
          <Button type="button" variant="glass" onClick={onClose} className="min-h-12 flex-1">
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleConfirm}
            className="min-h-12 flex-[2]"
          >
            Agregar · <span className="tabular-nums">{formatMxn(unitEstimatedCents * qty)}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
