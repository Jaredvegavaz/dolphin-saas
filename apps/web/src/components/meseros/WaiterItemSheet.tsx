"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Button,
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
import { MoreOptions } from "@/components/screen/MoreOptions";
import { ComboGroupPicker } from "@/components/shared/ComboGroupPicker";
import { ModifierGroupPicker } from "@/components/shared/ModifierGroupPicker";
import { useDishPicks } from "@/components/shared/useDishPicks";
import type { ComboSelectionInput, ModifierSelectionInput } from "@/schemas/pos";

const QUICK_NOTES = [
  "Sin cebolla",
  "Sin picante",
  "Alergia a mariscos",
  "Alergia a nueces",
] as const;

const CHIP =
  "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-3 text-sm font-medium text-[var(--ink-primary)]";

/** Each group of options sits in its own card. */
const GROUP_PANEL =
  "rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-3";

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
  onClose,
  onConfirm,
}: {
  item: PosCatalogItemDto | null;
  courses: PosOrderCourseDto[];
  onClose: () => void;
  onConfirm: (selection: WaiterDraftSelection) => void;
}) {
  const [variantId, setVariantId] = useState("");
  /** Empty: the course of the dish's category. */
  const [courseId, setCourseId] = useState("");
  const [qty, setQty] = useState(1);
  const [kitchenNote, setKitchenNote] = useState("");
  const picks = useDishPicks();

  function resetState() {
    setVariantId("");
    setCourseId("");
    setQty(1);
    setKitchenNote("");
    picks.reset();
  }

  if (!item) {
    return <Sheet open={false} onOpenChange={() => undefined} />;
  }

  const resolvedVariantId = variantId || item.variants[0]?.id || "";
  const activeVariant = item.variants.find((v) => v.id === resolvedVariantId) ?? null;

  const summary = picks.summarize(item);
  const baseUnitCents = activeVariant ? activeVariant.priceCents : item.basePriceCents;
  const unitEstimatedCents = baseUnitCents + summary.extraCents;

  function handleConfirm() {
    if (!item) return;
    if (summary.missing) {
      toast.error(summary.missing);
      return;
    }

    onConfirm({
      menuItem: item,
      variantId: activeVariant?.id ?? null,
      variantName: activeVariant?.name ?? null,
      orderCourseId: courseId || null,
      qty,
      selectedModifiers: summary.selectedModifiers,
      comboSelections: summary.comboSelections,
      modifierSummary: summary.names.length > 0 ? summary.names.join(", ") : null,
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
          <SheetDescription className={item.description ? undefined : "sr-only"}>
            {item.description || "Elige cómo lo quieren"}
          </SheetDescription>
        </SheetHeader>

        {item.hasMedicalAllergyWarning || item.allergenTags.length > 0 ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-xs text-[var(--ink-primary)]">
            <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
            <span>Alérgenos: {item.allergenTags.join(", ") || "Revisar con el comensal"}</span>
          </div>
        ) : null}

        {item.variants.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">Tamaño</span>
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

        <ModifierGroupPicker
          groups={item.modifierGroups}
          picks={picks.modifierPicks}
          onChange={picks.setModifierPicks}
          groupClassName={GROUP_PANEL}
        />

        <ComboGroupPicker groups={item.comboGroups} picks={picks} groupClassName={GROUP_PANEL} />

        <MoreOptions
          title="Nota para la cocina"
          hint={kitchenNote || "Sin cebolla, una alergia o cuándo sale"}
        >
          <Input
            value={kitchenNote}
            onChange={(e) => setKitchenNote(e.target.value)}
            placeholder="Ej. Sin cebolla, alergia a mariscos"
            aria-label="Nota para la cocina"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_NOTES.map((quickNote) => (
              <button
                key={quickNote}
                type="button"
                onClick={() =>
                  setKitchenNote((prev) => (prev ? `${prev}, ${quickNote}` : quickNote))
                }
                className={cn(CHIP, "border-[var(--border-subtle)] bg-[var(--surface-subtle)]")}
              >
                {quickNote}
              </button>
            ))}
          </div>
          {courses.length > 1 ? (
            <div role="group" aria-label="¿Cuándo sale?" className="flex flex-col gap-2">
              <span className="text-sm font-medium text-[var(--ink-primary)]">¿Cuándo sale?</span>
              <div className="flex flex-wrap gap-1.5">
                {[{ id: "", name: "Como siempre" }, ...courses].map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    aria-pressed={courseId === course.id}
                    onClick={() => setCourseId(course.id)}
                    className={cn(
                      CHIP,
                      courseId === course.id
                        ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)]",
                    )}
                  >
                    {course.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </MoreOptions>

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
            Agregar <span className="tabular-nums">{formatMxn(unitEstimatedCents * qty)}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
