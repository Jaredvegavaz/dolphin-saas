"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Button,
  FormField,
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
import { ComboGroupPicker } from "@/components/shared/ComboGroupPicker";
import { ModifierGroupPicker } from "@/components/shared/ModifierGroupPicker";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { useDishPicks } from "@/components/shared/useDishPicks";
import type { AddOrderItemInput } from "@/schemas/pos";
import { formatMxn, type PosCatalogItemDto, type PosOrderCourseDto } from "./types";

/** Each group of options sits in its own card. */
const GROUP_PANEL =
  "rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-3";

export function ItemCustomizerSheet({
  item,
  courses,
  canApplyDiscount,
  onClose,
  onConfirm,
}: {
  item: PosCatalogItemDto | null;
  courses: PosOrderCourseDto[];
  canApplyDiscount: boolean;
  onClose: () => void;
  onConfirm: (payload: Omit<AddOrderItemInput, "orderId">) => Promise<boolean>;
}) {
  const [variantId, setVariantId] = useState<string>("");
  const [courseId, setCourseId] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [kitchenNote, setKitchenNote] = useState("");
  const [discountPct, setDiscountPct] = useState("0");
  const picks = useDishPicks();
  const [submitting, setSubmitting] = useState(false);

  function resetState() {
    setVariantId("");
    setCourseId("");
    setQty(1);
    setKitchenNote("");
    setDiscountPct("0");
    picks.reset();
  }

  if (!item) {
    return <Sheet open={false} onOpenChange={() => undefined} />;
  }

  const resolvedVariantId = variantId || item.variants[0]?.id || "";
  const activeVariant = item.variants.find((v) => v.id === resolvedVariantId) ?? null;

  const summary = picks.summarize(item);
  const baseUnitCents = activeVariant ? activeVariant.priceCents : item.basePriceCents;
  const estimatedTotalCents = (baseUnitCents + summary.extraCents) * qty;

  async function handleConfirm() {
    if (!item) return;
    if (summary.missing) {
      toast.error(summary.missing);
      return;
    }
    const parsedDiscPct = Number.parseFloat(discountPct) || 0;
    const discountBps = canApplyDiscount
      ? Math.max(0, Math.min(10000, Math.round(parsedDiscPct * 100)))
      : 0;

    setSubmitting(true);
    try {
      const added = await onConfirm({
        menuItemId: item.id,
        variantId: activeVariant ? activeVariant.id : null,
        orderCourseId: courseId || null,
        qty,
        selectedModifiers: summary.selectedModifiers,
        comboSelections: summary.comboSelections,
        kitchenNote: kitchenNote.trim() || null,
        discountBps,
      });
      // What was chosen stays on screen when the dish could not be added.
      if (!added) return;
      resetState();
    } finally {
      setSubmitting(false);
    }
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
      <SheetContent side="right" className="max-w-lg gap-4">
        <SheetHeader>
          <SheetTitle>{item.name}</SheetTitle>
          <SheetDescription>
            {item.description || "Elige cómo lo quiere"}
          </SheetDescription>
        </SheetHeader>

        {item.hasMedicalAllergyWarning || item.allergenTags.length > 0 ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]">
            <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
            <span>
              Alérgenos: {item.allergenTags.join(", ") || "Revisar con el comensal"}
            </span>
          </div>
        ) : null}

        {item.variants.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              Tamaño
            </span>
            <div className="grid grid-cols-2 gap-2">
              {item.variants.map((v) => {
                const active = v.id === resolvedVariantId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantId(v.id)}
                    className={cn(
                      "spatial-focus-ring flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm",
                      active
                        ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] font-semibold text-[var(--ink-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
                    )}
                  >
                    <span className="truncate">{v.name}</span>
                    <span className="tabular-nums">{formatMxn(v.priceCents)}</span>
                  </button>
                );
              })}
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

        <FormField label="Nota para cocina o alergia">
          <Input
            value={kitchenNote}
            onChange={(e) => setKitchenNote(e.target.value)}
            placeholder="Ej. Sin cebolla, término medio, alergia..."
          />
        </FormField>

        <FormField label="Cantidad">
          <QuantityStepper value={qty} min={1} max={99} onValueChange={setQty} />
        </FormField>

        {courses.length > 0 || canApplyDiscount ? (
          <MoreOptions
            hint={canApplyDiscount ? "Tiempo en que sale y descuento" : "Tiempo en que sale"}
          >
            {courses.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">Tiempo</span>
                <div className="flex flex-wrap gap-2">
                  {courses.map((crs) => (
                    <button
                      key={crs.id}
                      type="button"
                      onClick={() => setCourseId(crs.id)}
                      className={cn(
                        "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-3 text-sm font-medium",
                        courseId === crs.id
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
            {canApplyDiscount ? (
              <FormField label="Descuento (%)" className="w-32">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(e.target.value)}
                />
              </FormField>
            ) : null}
          </MoreOptions>
        ) : null}

        <SheetFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              resetState();
              onClose();
            }}
          >
            Cancelar
          </Button>
          <Button type="button" variant="primary" loading={submitting} onClick={handleConfirm}>
            Agregar · <span className="tabular-nums">{formatMxn(estimatedTotalCents)}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
