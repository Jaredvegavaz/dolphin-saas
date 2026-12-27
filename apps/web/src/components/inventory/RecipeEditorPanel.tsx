"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Plus } from "lucide-react";
import type { RecipeMode } from "@dolphin/db";
import { Button, EmptyState, FormField, Input, Textarea, toast } from "@dolphin/ui";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { BackButton } from "@/components/screen/ScreenHeader";
import { UnsavedChangesDialog } from "@/components/screen/UnsavedChangesDialog";
import { upsertRecipeAction } from "@/actions/inventory-recipes";
import { computeLiveRecipePreview } from "./inventory-utils";
import { RecipeCostCard } from "./RecipeCostCard";
import { RecipeLineRow, type RecipeDraftLine } from "./RecipeLineRow";
import { RecipeTargetSelect, type RecipeTarget } from "./RecipeTargetSelect";
import { RecipeYieldField } from "./RecipeYieldField";
import type { InventoryItemDto, MenuItemChoiceDto, RecipeDto, UomDto } from "./types";
import { useStartAtTop } from "@/components/screen/useStartAtTop";

export interface RecipeEditorSeed {
  recipeId?: string;
  mode: RecipeMode;
  /** Empty while it takes the name of what it makes. */
  name: string;
  menuItemId: string;
  outputInventoryItemId: string;
  outputQty: string;
  outputUomId: string;
  batchYieldPct: string;
  prepMinutes: string;
  notes: string;
  lines: RecipeDraftLine[];
}

interface RecipeEditorPanelProps {
  initialSeed: RecipeEditorSeed;
  recipes: RecipeDto[];
  activeItems: InventoryItemDto[];
  prepItems: InventoryItemDto[];
  menuItems: MenuItemChoiceDto[];
  uoms: UomDto[];
  canManageInventory: boolean;
  onClose: () => void;
}

function getTarget(draft: RecipeEditorSeed): RecipeTarget | null {
  if (draft.mode === "BATCH_PREP") {
    return draft.outputInventoryItemId ? { kind: "prep", id: draft.outputInventoryItemId } : null;
  }
  return draft.menuItemId ? { kind: "dish", id: draft.menuItemId } : null;
}

export function RecipeEditorPanel({
  initialSeed,
  recipes,
  activeItems,
  prepItems,
  menuItems,
  uoms,
  canManageInventory,
  onClose,
}: RecipeEditorPanelProps) {
  const router = useRouter();
  const nextLine = useRef(1);
  const topRef = useStartAtTop<HTMLDivElement>();
  const [draft, setDraft] = useState(initialSeed);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const patch = (change: Partial<RecipeEditorSeed>) => {
    setError(null);
    setDraft((current) => ({ ...current, ...change }));
  };

  const isDish = draft.mode === "BACKFLUSH_ON_SALE";
  const target = getTarget(draft);
  const dish = isDish ? menuItems.find((item) => item.id === draft.menuItemId) : undefined;
  const prep = isDish ? undefined : prepItems.find((it) => it.id === draft.outputInventoryItemId);
  const targetName = dish?.name ?? prep?.name ?? "";
  // Opened from a dish of the list, there is nothing to choose.
  const [cameWithTarget] = useState(target !== null);
  const filledLines = draft.lines.filter((line) => line.componentItemId !== "");

  const { costing, lineCosts, error: costError } = useMemo(
    () =>
      computeLiveRecipePreview({
        editingRecipeId: draft.recipeId,
        mode: draft.mode,
        menuItemId: draft.menuItemId,
        outputInventoryItemId: draft.outputInventoryItemId,
        outputQty: draft.outputQty,
        outputUomId: draft.outputUomId,
        batchYieldPct: draft.batchYieldPct,
        sellingPriceCents: dish?.basePriceCents ?? 0,
        lines: draft.lines.filter((line) => line.componentItemId !== "" && Number(line.netQty) > 0),
        activeItems,
        recipes,
        uoms,
      }),
    [activeItems, dish, draft, recipes, uoms],
  );

  function handleBack() {
    const hasChanges = JSON.stringify(draft) !== JSON.stringify(initialSeed);
    if (canManageInventory && hasChanges) setConfirmLeave(true);
    else onClose();
  }

  function chooseTarget(next: RecipeTarget) {
    const nextPrep = next.kind === "prep" ? prepItems.find((it) => it.id === next.id) : undefined;
    patch({
      mode: next.kind === "dish" ? "BACKFLUSH_ON_SALE" : "BATCH_PREP",
      menuItemId: next.kind === "dish" ? next.id : "",
      outputInventoryItemId: next.kind === "prep" ? next.id : "",
      ...(nextPrep ? { outputUomId: nextPrep.stockUomId } : {}),
    });
  }

  function changeLine(next: RecipeDraftLine) {
    patch({
      lines: draft.lines.map((line) => (line.clientKey === next.clientKey ? next : line)),
    });
  }

  function addLine() {
    nextLine.current += 1;
    patch({
      lines: [
        ...draft.lines,
        {
          clientKey: `added-${nextLine.current}`,
          componentItemId: "",
          netQty: "",
          yieldPct: "100",
          uomId: "",
          isOptional: false,
        },
      ],
    });
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!target) return setError("Elige de qué es la receta.");
    if (filledLines.length === 0) return setError("Agrega al menos un ingrediente.");
    const incomplete = filledLines.find((line) => !(Number(line.netQty) > 0));
    if (incomplete) {
      const missing = activeItems.find((item) => item.id === incomplete.componentItemId);
      return setError(`Escribe cuánto lleva de ${missing?.name ?? "cada ingrediente"}.`);
    }
    setError(null);
    setSaving(true);
    try {
      const res = await upsertRecipeAction({
        id: draft.recipeId,
        name: draft.name.trim() || `Receta de ${targetName}`,
        mode: draft.mode,
        menuItemId: isDish ? draft.menuItemId : null,
        outputInventoryItemId: isDish ? null : draft.outputInventoryItemId,
        outputQty: draft.outputQty,
        outputUomId: draft.outputUomId,
        batchYieldPct: draft.batchYieldPct,
        prepMinutes: Number.parseInt(draft.prepMinutes, 10) || 0,
        notes: draft.notes || null,
        isActive: true,
        lines: filledLines.map((line, index) => ({
          id: line.id,
          componentItemId: line.componentItemId,
          netQty: line.netQty,
          yieldPct: line.yieldPct,
          uomId: line.uomId,
          isOptional: line.isOptional,
          sortOrder: (index + 1) * 10,
        })),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Receta guardada");
      router.refresh();
      onClose();
    } catch {
      setError("No pudimos guardar la receta. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  const yieldField = (
    <RecipeYieldField
      label={isDish ? "¿Para cuántos alcanza?" : "¿Cuánto sale?"}
      qty={draft.outputQty}
      uomId={draft.outputUomId}
      uoms={uoms}
      disabled={!canManageInventory}
      onChange={patch}
    />
  );
  const targetSelect = (label: string) => (
    <RecipeTargetSelect
      label={label}
      menuItems={menuItems}
      prepItems={prepItems}
      value={target}
      disabled={!canManageInventory}
      onChange={chooseTarget}
    />
  );

  return (
    <div ref={topRef} className="flex scroll-mt-20 flex-col gap-3">
      <BackButton label="Recetas" onClick={handleBack} />
      {activeItems.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
          title="Primero agrega tus insumos"
          description="Con lo que usas para cocinar armas la receta y ves cuánto te cuesta."
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <form onSubmit={handleSave} className="flex min-w-0 flex-col gap-4">
            {cameWithTarget ? (
              <h2 className="text-xl font-semibold text-[var(--ink-primary)]">{targetName}</h2>
            ) : (
              targetSelect("¿De qué es la receta?")
            )}
            {isDish ? null : yieldField}

            <div className="flex flex-col">
              <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                {isDish ? "¿Qué lleva cada uno?" : "¿Qué lleva?"}
              </h3>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {draft.lines.map((line) => (
                  <RecipeLineRow
                    key={line.clientKey}
                    line={line}
                    activeItems={activeItems}
                    uoms={uoms}
                    costCents={lineCosts[line.clientKey]?.costCents}
                    canManageInventory={canManageInventory}
                    canDelete={draft.lines.length > 1}
                    onChange={changeLine}
                    onDelete={() =>
                      patch({
                        lines: draft.lines.filter((row) => row.clientKey !== line.clientKey),
                      })
                    }
                  />
                ))}
              </ul>
              {canManageInventory ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="-ml-3 self-start"
                  onClick={addLine}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Agregar otro ingrediente</span>
                </Button>
              ) : null}
            </div>

            <MoreOptions hint="Cuánto se aprovecha de cada ingrediente, porciones y notas">
              {filledLines.length > 0 ? (
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="mb-2 text-sm text-[var(--ink-secondary)]">
                    De lo que compras, ¿cuánto se aprovecha al limpiarlo? (%)
                  </legend>
                  {filledLines.map((line) => (
                    <FormField
                      key={line.clientKey}
                      label={activeItems.find((it) => it.id === line.componentItemId)?.name ?? ""}
                    >
                      <Input
                        tabularNums
                        inputMode="decimal"
                        value={line.yieldPct}
                        disabled={!canManageInventory}
                        onChange={(event) => changeLine({ ...line, yieldPct: event.target.value })}
                      />
                    </FormField>
                  ))}
                </fieldset>
              ) : null}
              <div className="grid items-end gap-3 sm:grid-cols-2">
                {isDish ? yieldField : null}
                <FormField label="¿Cuánto queda después de cocinar? (%)">
                  <Input
                    tabularNums
                    inputMode="decimal"
                    value={draft.batchYieldPct}
                    onChange={(event) => patch({ batchYieldPct: event.target.value })}
                    disabled={!canManageInventory}
                  />
                </FormField>
              </div>
              {cameWithTarget ? targetSelect("Es la receta de") : null}
              <FormField label="Nombre de la receta">
                <Input
                  value={draft.name}
                  placeholder={targetName ? `Receta de ${targetName}` : undefined}
                  onChange={(event) => patch({ name: event.target.value })}
                  disabled={!canManageInventory}
                />
              </FormField>
              <FormField label="Notas">
                <Textarea
                  value={draft.notes}
                  onChange={(event) => patch({ notes: event.target.value })}
                  rows={2}
                  disabled={!canManageInventory}
                />
              </FormField>
            </MoreOptions>

            <FormError message={error} />
            {canManageInventory ? (
              <Button type="submit" variant="primary" className="self-end" loading={saving}>
                Guardar receta
              </Button>
            ) : null}
          </form>
          <div className="lg:sticky lg:top-4">
            <RecipeCostCard
              costing={costing}
              priceCents={isDish ? (dish?.basePriceCents ?? null) : null}
              unitLabel={uoms.find((uom) => uom.id === draft.outputUomId)?.symbol ?? "porción"}
              errorMessage={costError}
            />
          </div>
        </div>
      )}
      <UnsavedChangesDialog
        open={confirmLeave}
        onStay={() => setConfirmLeave(false)}
        onLeave={onClose}
      />
    </div>
  );
}
