"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Flame, Play, Plus } from "lucide-react";
import { explodeRecipe, formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { createPrepBatchOrderAction } from "@/actions/inventory-prep-batches";
import { toDomainUom } from "@/schemas/inventory";
import { describeQuantity } from "@/lib/quantities";
import { buildClientDomainMaps, isOpenBatch } from "./inventory-utils";
import { PrepBatchListPanel } from "./PrepBatchListPanel";
import type {
  InventoryItemDto,
  PrepBatchOrderDto,
  RecipeDto,
  StorageZoneDto,
  UomDto,
} from "./types";

interface PrepFormProps {
  recipes: RecipeDto[];
  batches: PrepBatchOrderDto[];
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  uoms: UomDto[];
  timezone: string;
  canOperateFloor: boolean;
  onGoToRecipes: () => void;
}

function PrepForm({
  recipes,
  batches,
  items,
  zones,
  uoms,
  timezone,
  canOperateFloor,
  onGoToRecipes,
}: PrepFormProps) {
  const router = useRouter();
  const prepRecipes = useMemo(
    () => recipes.filter((r) => r.isActive && Boolean(r.outputInventoryItemId)),
    [recipes],
  );
  const defaultZoneId = zones.find((z) => z.isDefaultStock)?.id ?? zones[0]?.id ?? "";

  const [recipeId, setRecipeId] = useState(prepRecipes.length === 1 ? (prepRecipes[0]?.id ?? "") : "");
  const [plannedQty, setPlannedQty] = useState("");
  const [srcZoneId, setSrcZoneId] = useState(defaultZoneId);
  const [destZoneId, setDestZoneId] = useState(defaultZoneId);
  const [creating, setCreating] = useState(false);

  const selectedRecipe = useMemo(
    () => prepRecipes.find((r) => r.id === recipeId),
    [prepRecipes, recipeId],
  );

  const openBatches = batches.filter((batch) => isOpenBatch(batch.state));
  const finishedBatches = batches.filter((batch) => !isOpenBatch(batch.state));

  const ingredientPreview = useMemo(() => {
    if (!selectedRecipe || !selectedRecipe.outputInventoryItemId) return null;
    const outUom = uoms.find((u) => u.id === selectedRecipe.outputUomId);
    if (!outUom) return null;
    try {
      const { itemsById, recipesByItemId } = buildClientDomainMaps(items, recipes, uoms);
      const qtyNum = Number(plannedQty);
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) return null;
      return explodeRecipe({
        rootItemId: selectedRecipe.outputInventoryItemId,
        qty: plannedQty,
        requestedUom: toDomainUom(outUom),
        mode: "POS_BACKFLUSH",
        recipesByItemId,
        itemsById,
      });
    } catch {
      return null;
    }
  }, [items, plannedQty, recipes, selectedRecipe, uoms]);

  async function handleStartBatch(event: FormEvent) {
    event.preventDefault();
    if (!selectedRecipe) return;
    setCreating(true);
    try {
      const res = await createPrepBatchOrderAction({
        recipeId: selectedRecipe.id,
        plannedQty,
        srcZoneId,
        destZoneId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Empezó. Cuando termine, dinos cuánto salió.");
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-6">
      {openBatches.length > 0 ? (
        <PrepBatchListPanel
          title="Se está preparando"
          batches={openBatches}
          timezone={timezone}
          canOperateFloor={canOperateFloor}
        />
      ) : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Nueva producción</h3>
        {prepRecipes.length === 0 ? (
          <EmptyState
            icon={<Flame className="h-6 w-6" aria-hidden="true" />}
            title="Aún no hay preparaciones"
            description="Crea el insumo, marca en Más opciones que lo preparan ustedes y escribe su receta."
            action={
              <Button type="button" variant="brand" onClick={onGoToRecipes}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ir a Recetas</span>
              </Button>
            }
          />
        ) : (
          <form onSubmit={handleStartBatch} className="flex flex-col gap-3.5">
            <FormField label="¿Qué vas a preparar?" required>
              <Select
                value={selectedRecipe?.id ?? ""}
                onValueChange={setRecipeId}
                disabled={!canOperateFloor}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Elige" />
                </SelectTrigger>
                <SelectContent>
                  {prepRecipes.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.outputInventoryItemName ?? r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label={
                selectedRecipe ? `¿Cuánto? (${selectedRecipe.outputUomSymbol})` : "¿Cuánto?"
              }
              required
            >
              <Input
                tabularNums
                inputMode="decimal"
                value={plannedQty}
                onChange={(e) => setPlannedQty(e.target.value)}
                disabled={!canOperateFloor}
                required
              />
            </FormField>

            {zones.length > 1 ? (
              <MoreOptions hint="De dónde salen los insumos y dónde se guarda">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="De dónde salen los insumos">
                    <Select value={srcZoneId} onValueChange={setSrcZoneId} disabled={!canOperateFloor}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {zones.map((z) => (
                          <SelectItem key={z.id} value={z.id}>
                            {z.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField label="Dónde se guarda">
                    <Select
                      value={destZoneId}
                      onValueChange={setDestZoneId}
                      disabled={!canOperateFloor}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {zones.map((z) => (
                          <SelectItem key={z.id} value={z.id}>
                            {z.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
              </MoreOptions>
            ) : null}

            {ingredientPreview ? (
              <GlassPanel plane={2} radius="control" className="flex flex-col gap-2 p-3">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-[var(--ink-secondary)]">Vas a usar</span>
                  <span className="tabular-nums text-[var(--ink-primary)]">
                    Cuesta {formatCentsToMxn(ingredientPreview.totalCostCents)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  {ingredientPreview.ingredients.map((ing) => (
                    <div key={ing.itemId} className="flex items-center justify-between text-sm">
                      <span className="text-[var(--ink-primary)]">{ing.name}</span>
                      <span className="tabular-nums text-[var(--ink-secondary)]">
                        {describeQuantity(ing.grossQty.toString(), ing.stockUom.code)}
                      </span>
                    </div>
                  ))}
                </div>
              </GlassPanel>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              loading={creating}
              disabled={!canOperateFloor || !selectedRecipe || !(Number(plannedQty) > 0)}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Empezar</span>
            </Button>
          </form>
        )}
      </section>

      {finishedBatches.length > 0 ? (
        <PrepBatchListPanel
          title="Lo que ya hicieron"
          batches={finishedBatches}
          timezone={timezone}
          canOperateFloor={canOperateFloor}
        />
      ) : null}
    </div>
  );
}

interface PrepSheetProps extends PrepFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PrepSheet({ open, onOpenChange, ...formProps }: PrepSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl">
        <SheetHeader>
          <SheetTitle>Producción</SheetTitle>
          <SheetDescription>
            Salsas, fondos y bases. Se descuenta lo que usas y se suma lo que haces.
          </SheetDescription>
        </SheetHeader>
        <PrepForm {...formProps} />
      </SheetContent>
    </Sheet>
  );
}
