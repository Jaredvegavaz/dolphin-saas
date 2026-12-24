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
  toast,
} from "@dolphin/ui";
import { createPrepBatchOrderAction } from "@/actions/inventory-prep-batches";
import { toDomainUom } from "@/schemas/inventory";
import { buildClientDomainMaps, formatQty } from "./inventory-utils";
import { PrepBatchListPanel } from "./PrepBatchListPanel";
import type {
  InventoryItemDto,
  PrepBatchOrderDto,
  RecipeDto,
  StorageZoneDto,
  UomDto,
} from "./types";

interface PrepBatchesTabProps {
  recipes: RecipeDto[];
  batches: PrepBatchOrderDto[];
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  uoms: UomDto[];
  timezone: string;
  canOperateFloor: boolean;
  onGoToRecipes: () => void;
}

export function PrepBatchesTab({
  recipes,
  batches,
  items,
  zones,
  uoms,
  timezone,
  canOperateFloor,
  onGoToRecipes,
}: PrepBatchesTabProps) {
  const router = useRouter();
  const prepRecipes = useMemo(
    () => recipes.filter((r) => r.isActive && Boolean(r.outputInventoryItemId)),
    [recipes],
  );
  const defaultZoneId =
    zones.find((z) => z.isDefaultStock)?.id ?? zones[0]?.id ?? "";

  const [recipeId, setRecipeId] = useState(prepRecipes[0]?.id ?? "");
  const [plannedQty, setPlannedQty] = useState("10");
  const [srcZoneId, setSrcZoneId] = useState(defaultZoneId);
  const [destZoneId, setDestZoneId] = useState(defaultZoneId);
  const [creating, setCreating] = useState(false);

  const selectedRecipe = useMemo(
    () => prepRecipes.find((r) => r.id === recipeId) ?? prepRecipes[0],
    [prepRecipes, recipeId],
  );

  const ingredientPreview = useMemo(() => {
    if (!selectedRecipe || !selectedRecipe.outputInventoryItemId) return null;
    const outUom = uoms.find((u) => u.id === selectedRecipe.outputUomId);
    if (!outUom) return null;
    try {
      const { itemsById, recipesByItemId } = buildClientDomainMaps(
        items,
        recipes,
        uoms,
      );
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
      toast.success(`Lote ${res.data.reference} iniciado`);
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-4 p-4 sm:p-5 lg:col-span-5"
      >
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
            Nueva producción en lote
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Consume insumos crudos, produce una preparación en almacén y recalcula su costo promedio.
          </p>
        </div>

        {prepRecipes.length === 0 ? (
          <EmptyState
            icon={<Flame className="h-6 w-6" aria-hidden="true" />}
            title="Sin preparaciones configuradas"
            description="Crea un insumo marcado como Preparación y agrega sus ingredientes en Recetas y costos."
            action={
              <Button type="button" variant="brand" onClick={onGoToRecipes}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ir a Recetas y costos</span>
              </Button>
            }
          />
        ) : (
          <form onSubmit={handleStartBatch} className="flex flex-col gap-3.5">
            <FormField label="Preparación a producir" required>
              <Select
                value={selectedRecipe?.id ?? ""}
                onValueChange={setRecipeId}
                disabled={!canOperateFloor}
              >
                <SelectTrigger><SelectValue placeholder="Selecciona preparación" /></SelectTrigger>
                <SelectContent>
                  {prepRecipes.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name} ({r.outputUomSymbol})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label={`Cantidad planeada (${selectedRecipe?.outputUomSymbol ?? ""})`}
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

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Zona de ingredientes">
                <Select value={srcZoneId} onValueChange={setSrcZoneId} disabled={!canOperateFloor}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {zones.map((z) => (
                      <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Dónde se guarda la preparación">
                <Select value={destZoneId} onValueChange={setDestZoneId} disabled={!canOperateFloor}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {zones.map((z) => (
                      <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {ingredientPreview ? (
              <GlassPanel plane={2} radius="control" className="flex flex-col gap-2 p-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--ink-secondary)]">Insumos a consumir</span>
                  <span className="tabular-nums text-[var(--ink-primary)]">
                    Costo est. {formatCentsToMxn(ingredientPreview.totalCostCents)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  {ingredientPreview.ingredients.map((ing) => (
                    <div key={ing.itemId} className="flex items-center justify-between text-xs">
                      <span className="text-[var(--ink-primary)]">{ing.name}</span>
                      <span className="tabular-nums text-[var(--ink-secondary)]">
                        {formatQty(ing.grossQty.toString(), 2)} {ing.stockUom.code ?? ""}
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
              disabled={!canOperateFloor || !selectedRecipe}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar producción</span>
            </Button>
          </form>
        )}
      </GlassPanel>

      <PrepBatchListPanel
        batches={batches}
        timezone={timezone}
        canOperateFloor={canOperateFloor}
      />
    </div>
  );
}
