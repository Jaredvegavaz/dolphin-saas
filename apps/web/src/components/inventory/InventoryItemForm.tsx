"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toCentsFromPesos } from "@dolphin/domain";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetFooter,
  Switch,
  toast,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { upsertInventoryItemAction } from "@/actions/inventory-items";
import { formatQty } from "./inventory-utils";
import type { InventoryItemDto, MenuItemChoiceDto, StorageZoneDto, UomDto } from "./types";

interface InventoryItemFormProps {
  item: InventoryItemDto | null;
  uoms: UomDto[];
  zones: StorageZoneDto[];
  menuItems: MenuItemChoiceDto[];
  onClose: () => void;
}

function parsePesosInputToCents(raw: string): number {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return -1;
  try {
    return toCentsFromPesos(cleaned);
  } catch {
    return -1;
  }
}

export function InventoryItemForm({
  item,
  uoms,
  zones,
  menuItems,
  onClose,
}: InventoryItemFormProps) {
  const router = useRouter();
  const defaultZoneId = zones.find((z) => z.isDefaultStock)?.id ?? zones[0]?.id ?? "";
  const defaultGramId = uoms.find((u) => u.symbol === "g")?.id ?? uoms[0]?.id ?? "";
  const defaultKgId = uoms.find((u) => u.symbol === "kg")?.id ?? defaultGramId;
  const firstAlias = item?.aliases[0] ?? null;
  const firstRule = item?.reorderRules[0] ?? null;

  const [name, setName] = useState(item?.name ?? "");
  const [sku, setSku] = useState(item?.sku ?? "");
  const [barcode, setBarcode] = useState(item?.barcode ?? "");
  const [categoryName, setCategoryName] = useState(item?.categoryName ?? "Ingredientes");
  const [menuItemId, setMenuItemId] = useState<string>(item?.menuItemId ?? "__none__");
  const [stockUomId, setStockUomId] = useState(item?.stockUomId ?? defaultGramId);
  const [purchaseUomId, setPurchaseUomId] = useState(item?.purchaseUomId ?? defaultKgId);
  const [isIngredient, setIsIngredient] = useState(item?.isIngredient ?? true);
  const [isPrepBatch, setIsPrepBatch] = useState(item?.isPrepBatch ?? false);
  const [isPurchasable, setIsPurchasable] = useState(item?.isPurchasable ?? true);
  const [trackInventory, setTrackInventory] = useState(item?.trackInventory ?? true);
  const [isActive] = useState(item?.isActive ?? true);

  const [useAlias, setUseAlias] = useState(Boolean(firstAlias));
  const [aliasUomId, setAliasUomId] = useState(
    firstAlias?.uomId ?? uoms.find((u) => u.id !== (item?.stockUomId ?? defaultGramId))?.id ?? "",
  );
  const [aliasFactor, setAliasFactor] = useState(
    firstAlias ? formatQty(firstAlias.customToStock, 4) : "180",
  );
  const [aliasBarcode, setAliasBarcode] = useState(firstAlias?.barcode ?? "");

  const [useReorder, setUseReorder] = useState(item ? Boolean(firstRule) : true);
  const [reorderZoneId, setReorderZoneId] = useState(firstRule?.zoneId ?? defaultZoneId);
  const [minQty, setMinQty] = useState(firstRule ? formatQty(firstRule.minQty, 2) : "0");
  const [maxQty, setMaxQty] = useState(firstRule ? formatQty(firstRule.maxQty, 2) : "0");
  const [safetyDays] = useState(firstRule ? String(firstRule.safetyDays) : "2");

  const [initZoneId, setInitZoneId] = useState(defaultZoneId);
  const [initQty, setInitQty] = useState("0");
  const [initCostPesos, setInitCostPesos] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  const stockUomSymbol = useMemo(
    () => uoms.find((u) => u.id === stockUomId)?.symbol ?? "",
    [stockUomId, uoms],
  );
  const aliasUomSymbol = useMemo(
    () => uoms.find((u) => u.id === aliasUomId)?.symbol ?? "",
    [aliasUomId, uoms],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const initialUnitCostCents = parsePesosInputToCents(initCostPesos);
    if (!item && initialUnitCostCents < 0) {
      toast.error("Costo inicial inválido (usa formato decimal ej. 38.50)");
      return;
    }

    setSubmitting(true);
    try {
      const res = await upsertInventoryItemAction({
        id: item?.id,
        name,
        sku: sku || null,
        barcode: barcode || null,
        categoryName,
        menuItemId: menuItemId === "__none__" ? null : menuItemId,
        isIngredient,
        isPrepBatch,
        isPurchasable,
        trackInventory,
        stockUomId,
        purchaseUomId,
        isActive,
        alias:
          useAlias && aliasUomId
            ? { uomId: aliasUomId, customToStock: aliasFactor, barcode: aliasBarcode || null }
            : null,
        reorderRule:
          useReorder && reorderZoneId
            ? {
                zoneId: reorderZoneId,
                minQty,
                maxQty,
                safetyDays: Number.parseInt(safetyDays, 10) || 2,
              }
            : null,
        initialStock:
          !item && initZoneId && Number(initQty) > 0
            ? { zoneId: initZoneId, quantity: initQty, unitCostCents: initialUnitCostCents }
            : null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(item ? `Insumo "${name}" actualizado` : `Insumo "${name}" registrado`);
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar el insumo");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label="Nombre del insumo" required>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Aguacate Hass"
          required
        />
      </FormField>

      <FormField label="Categoría" required>
        <Input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} required />
      </FormField>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Unidad en almacén" required>
          <Select value={stockUomId} onValueChange={setStockUomId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona unidad" />
            </SelectTrigger>
            <SelectContent>
              {uoms.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Unidad de compra" required>
          <Select value={purchaseUomId} onValueChange={setPurchaseUomId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona unidad" />
            </SelectTrigger>
            <SelectContent>
              {uoms.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <label className="flex min-h-11 items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
        <span>Lo preparamos aquí (salsas, fondos)</span>
        <Switch checked={isPrepBatch} onCheckedChange={setIsPrepBatch} />
      </label>

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-[var(--ink-primary)]">
            Avisar cuando se esté acabando
          </span>
          <Switch checked={useReorder} onCheckedChange={setUseReorder} />
        </div>
        {useReorder ? (
          <div className="grid gap-3 sm:grid-cols-4">
            <FormField label="Zona" className="sm:col-span-2">
              <Select value={reorderZoneId} onValueChange={setReorderZoneId}>
                <SelectTrigger>
                  <SelectValue placeholder="Zona" />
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
            <FormField label={`Mínimo (${stockUomSymbol})`}>
              <Input
                tabularNums
                inputMode="decimal"
                value={minQty}
                onChange={(e) => setMinQty(e.target.value)}
              />
            </FormField>
            <FormField label={`Máximo (${stockUomSymbol})`}>
              <Input
                tabularNums
                inputMode="decimal"
                value={maxQty}
                onChange={(e) => setMaxQty(e.target.value)}
              />
            </FormField>
          </div>
        ) : null}
      </GlassPanel>

      {!item ? (
        <GlassPanel plane={1} radius="card" className="grid gap-3 p-3.5 sm:grid-cols-3">
          <span className="text-sm font-medium text-[var(--ink-primary)] sm:col-span-3">
            Lo que ya tienes
          </span>
          <FormField label="Zona">
            <Select value={initZoneId} onValueChange={setInitZoneId}>
              <SelectTrigger>
                <SelectValue placeholder="Zona" />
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
          <FormField label={`Cantidad (${stockUomSymbol})`}>
            <Input
              tabularNums
              inputMode="decimal"
              value={initQty}
              onChange={(e) => setInitQty(e.target.value)}
            />
          </FormField>
          <FormField label={`Costo en pesos por ${stockUomSymbol}`}>
            <Input
              tabularNums
              inputMode="decimal"
              value={initCostPesos}
              onChange={(e) => setInitCostPesos(e.target.value)}
            />
          </FormField>
        </GlassPanel>
      ) : null}

      <MoreOptions hint="Códigos, equivalencias y venta directa">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Código interno">
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Ej. ING-AGUACATE"
            />
          </FormField>
          <FormField label="Código de barras">
            <Input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Opcional"
            />
          </FormField>
          <FormField label="Se vende tal cual como" className="sm:col-span-2">
            <Select value={menuItemId} onValueChange={setMenuItemId}>
              <SelectTrigger>
                <SelectValue placeholder="Ninguno" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No se vende directo</SelectItem>
                {menuItems.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <GlassPanel plane={1} radius="card" className="grid gap-3 p-3.5 sm:grid-cols-2">
          <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span>Es ingrediente</span>
            <Switch checked={isIngredient} onCheckedChange={setIsIngredient} />
          </label>
          <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span>Se compra a proveedor</span>
            <Switch checked={isPurchasable} onCheckedChange={setIsPurchasable} />
          </label>
          <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span>Controlar existencias</span>
            <Switch checked={trackInventory} onCheckedChange={setTrackInventory} />
          </label>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                Equivalencias entre unidades
              </span>
              <span className="text-xs text-[var(--ink-secondary)]">Ej. 1 pieza = 180 g</span>
            </div>
            <Switch checked={useAlias} onCheckedChange={setUseAlias} />
          </div>
          {useAlias ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField label="Unidad alterna">
                <Select value={aliasUomId} onValueChange={setAliasUomId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Unidad" />
                  </SelectTrigger>
                  <SelectContent>
                    {uoms
                      .filter((u) => u.id !== stockUomId)
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.symbol} ({u.name})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label={`1 ${aliasUomSymbol || "u"} = (${stockUomSymbol})`}>
                <Input
                  tabularNums
                  inputMode="decimal"
                  value={aliasFactor}
                  onChange={(e) => setAliasFactor(e.target.value)}
                />
              </FormField>
              <FormField label="Código de barras">
                <Input
                  value={aliasBarcode}
                  onChange={(e) => setAliasBarcode(e.target.value)}
                  placeholder="Opcional"
                />
              </FormField>
            </div>
          ) : null}
        </GlassPanel>
      </MoreOptions>

      <SheetFooter>
        <Button type="button" variant="glass" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {item ? "Guardar cambios" : "Crear insumo"}
        </Button>
      </SheetFooter>
    </form>
  );
}
