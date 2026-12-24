"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Plus, Save } from "lucide-react";
import type { RecipeMode } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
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
  Textarea,
  toast,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { BackButton } from "@/components/screen/ScreenHeader";
import { UnsavedChangesDialog } from "@/components/screen/UnsavedChangesDialog";
import { upsertRecipeAction } from "@/actions/inventory-recipes";
import { FoodCostGauge } from "./FoodCostGauge";
import { computeLiveRecipePreview } from "./inventory-utils";
import { RecipeTargetField } from "./RecipeTargetField";
import { RecipeLineRow, type RecipeDraftLine } from "./RecipeLineRow";
import type { InventoryItemDto, MenuItemChoiceDto, RecipeDto, UomDto } from "./types";

export interface RecipeEditorSeed {
  recipeId?: string;
  mode: RecipeMode;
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
  const seqRef = useRef(1);

  const editingRecipeId = initialSeed.recipeId;
  const [mode, setMode] = useState<RecipeMode>(initialSeed.mode);
  const [name, setName] = useState(initialSeed.name);
  const [menuItemId, setMenuItemId] = useState(initialSeed.menuItemId);
  const [outputInventoryItemId, setOutputInventoryItemId] = useState(
    initialSeed.outputInventoryItemId,
  );
  const [outputQty, setOutputQty] = useState(initialSeed.outputQty);
  const [outputUomId, setOutputUomId] = useState(initialSeed.outputUomId);
  const [batchYieldPct, setBatchYieldPct] = useState(initialSeed.batchYieldPct);
  const [prepMinutes] = useState(initialSeed.prepMinutes);
  const [notes, setNotes] = useState(initialSeed.notes);
  const [lines, setLines] = useState<RecipeDraftLine[]>(initialSeed.lines);
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const draft: RecipeEditorSeed = {
    recipeId: editingRecipeId,
    mode,
    name,
    menuItemId,
    outputInventoryItemId,
    outputQty,
    outputUomId,
    batchYieldPct,
    prepMinutes,
    notes,
    lines,
  };
  const [savedSnapshot] = useState(() => JSON.stringify(draft));

  function handleBack() {
    if (canManageInventory && JSON.stringify(draft) !== savedSnapshot) setConfirmLeave(true);
    else onClose();
  }

  function selectDish(dishId: string) {
    setMenuItemId(dishId);
    const dish = menuItems.find((m) => m.id === dishId);
    if (dish && !name.trim()) setName(`Receta de ${dish.name}`);
  }

  const itemById = useMemo(() => new Map(activeItems.map((it) => [it.id, it])), [activeItems]);
  const menuItemById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const uomById = useMemo(() => new Map(uoms.map((u) => [u.id, u])), [uoms]);

  const liveCosting = useMemo(() => {
    const sellingPriceCents =
      mode === "BACKFLUSH_ON_SALE" && menuItemId
        ? (menuItemById.get(menuItemId)?.basePriceCents ?? 0)
        : 0;
    return computeLiveRecipePreview({
      editingRecipeId,
      mode,
      menuItemId,
      outputInventoryItemId,
      outputQty,
      outputUomId,
      batchYieldPct,
      sellingPriceCents,
      lines,
      activeItems,
      recipes,
      uoms,
    });
  }, [
    activeItems,
    batchYieldPct,
    editingRecipeId,
    lines,
    menuItemById,
    menuItemId,
    mode,
    outputInventoryItemId,
    outputQty,
    outputUomId,
    recipes,
    uoms,
  ]);

  function addLine() {
    const first = activeItems[0];
    if (!first) return;
    seqRef.current += 1;
    const key = `added-${seqRef.current}`;
    setLines((prev) => [
      ...prev,
      {
        clientKey: key,
        componentItemId: first.id,
        netQty: "50",
        yieldPct: "100",
        uomId: first.stockUomId,
        isOptional: false,
      },
    ]);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await upsertRecipeAction({
        id: editingRecipeId,
        name,
        mode,
        menuItemId: mode === "BACKFLUSH_ON_SALE" ? menuItemId || null : null,
        outputInventoryItemId: mode === "BATCH_PREP" ? outputInventoryItemId || null : null,
        outputQty,
        outputUomId,
        batchYieldPct,
        prepMinutes: Number.parseInt(prepMinutes, 10) || 0,
        notes: notes || null,
        isActive: true,
        lines: lines.map((line, index) => ({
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
        toast.error(res.error);
        return;
      }

      toast.success(`Receta guardada · Costo unitario ${formatCentsToMxn(res.data.unitCostCents)}`);
      router.refresh();
      onClose();
    } catch {
      toast.error("No pudimos guardar la receta");
    } finally {
      setSaving(false);
    }
  }

  const outputUomSymbol = uomById.get(outputUomId)?.symbol ?? "porción";

  return (
    <div className="flex flex-col gap-3">
      <BackButton label="Recetas" onClick={handleBack} />
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="lg:sticky lg:top-4 lg:order-2 lg:col-span-4">
          <FoodCostGauge
            costing={liveCosting.costing}
            hasMenuPrice={mode === "BACKFLUSH_ON_SALE" && Boolean(menuItemId)}
            outputLabel={outputUomSymbol}
            errorMessage={liveCosting.error}
          />
        </div>
        <div className="lg:order-1 lg:col-span-8">
          {activeItems.length === 0 ? (
            <EmptyState
              icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
              title="Registra insumos primero"
              description="Necesitas al menos un insumo en Existencias para armar recetas y calcular su costo."
            />
          ) : (
            <GlassPanel plane={1} radius="card" className="p-4 sm:p-5">
              <form onSubmit={handleSave} className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Nombre de la receta" required>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!canManageInventory}
                      required
                    />
                  </FormField>

                  <FormField label="Tipo de receta" required>
                    <Select
                      value={mode}
                      onValueChange={(val) => setMode(val as RecipeMode)}
                      disabled={!canManageInventory}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BACKFLUSH_ON_SALE">
                          Platillo (se descuenta al vender)
                        </SelectItem>
                        <SelectItem value="BATCH_PREP">Preparación (salsas, fondos)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <RecipeTargetField
                    mode={mode}
                    menuItems={menuItems}
                    prepItems={prepItems}
                    value={mode === "BACKFLUSH_ON_SALE" ? menuItemId : outputInventoryItemId}
                    disabled={!canManageInventory}
                    onChange={mode === "BACKFLUSH_ON_SALE" ? selectDish : setOutputInventoryItemId}
                  />

                  <FormField label="Rinde">
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        tabularNums
                        inputMode="decimal"
                        value={outputQty}
                        onChange={(e) => setOutputQty(e.target.value)}
                        disabled={!canManageInventory}
                      />
                      <Select
                        value={outputUomId}
                        onValueChange={setOutputUomId}
                        disabled={!canManageInventory}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {uoms.map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.symbol}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </FormField>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    Ingredientes
                  </span>
                  {canManageInventory ? (
                    <Button type="button" size="sm" variant="glass" onClick={addLine}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Agregar ingrediente</span>
                    </Button>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  {lines.map((line) => (
                    <RecipeLineRow
                      key={line.clientKey}
                      line={line}
                      activeItems={activeItems}
                      itemById={itemById}
                      uoms={uoms}
                      preview={liveCosting.lineCosts[line.clientKey]}
                      canManageInventory={canManageInventory}
                      canDelete={lines.length > 1}
                      onChange={(next) =>
                        setLines((prev) =>
                          prev.map((row) => (row.clientKey === line.clientKey ? next : row)),
                        )
                      }
                      onDelete={() =>
                        setLines((prev) => prev.filter((row) => row.clientKey !== line.clientKey))
                      }
                    />
                  ))}
                </div>

                <MoreOptions hint="Rendimiento al cocinar y notas">
                  <FormField label="Rendimiento al cocinar (%)">
                    <Input
                      tabularNums
                      inputMode="decimal"
                      value={batchYieldPct}
                      onChange={(e) => setBatchYieldPct(e.target.value)}
                      disabled={!canManageInventory}
                    />
                  </FormField>
                  <FormField label="Notas de preparación">
                    <Textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                      disabled={!canManageInventory}
                      placeholder="Ej. Merma de limón calculada por rendimiento de jugo 45%"
                    />
                  </FormField>
                </MoreOptions>

                {canManageInventory ? (
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={saving}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Guardar receta</span>
                    </Button>
                  </div>
                ) : null}
              </form>
            </GlassPanel>
          )}
        </div>
      </div>
      <UnsavedChangesDialog
        open={confirmLeave}
        onStay={() => setConfirmLeave(false)}
        onLeave={onClose}
      />
    </div>
  );
}
