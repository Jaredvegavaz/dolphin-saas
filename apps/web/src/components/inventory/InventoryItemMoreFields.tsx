"use client";

import { useId } from "react";
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { NOT_SOLD_AS_IS, type ItemDraft } from "./item-draft";
import type { MenuItemChoiceDto, StorageZoneDto, UomDto } from "./types";

interface MoreFieldsProps {
  draft: ItemDraft;
  patch: (change: Partial<ItemDraft>) => void;
  uoms: UomDto[];
  zones: StorageZoneDto[];
  menuItems: MenuItemChoiceDto[];
  categoryNames: string[];
  isNew: boolean;
}

function UnitSelect({
  value,
  uoms,
  onChange,
}: {
  value: string;
  uoms: UomDto[];
  onChange: (uomId: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Elige" />
      </SelectTrigger>
      <SelectContent>
        {uoms.map((uom) => (
          <SelectItem key={uom.id} value={uom.id}>
            {uom.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Everything a supply can have and most kitchens never touch. */
export function InventoryItemMoreFields({
  draft,
  patch,
  uoms,
  zones,
  menuItems,
  categoryNames,
  isNew,
}: MoreFieldsProps) {
  const categoriesId = useId();
  const symbolOf = (uomId: string) => uoms.find((uom) => uom.id === uomId)?.symbol ?? "";
  const stockSymbol = symbolOf(draft.stockUomId);

  const switches: ReadonlyArray<{
    key: "isPrepBatch" | "isIngredient" | "isPurchasable" | "trackInventory" | "useAlias";
    label: string;
  }> = [
    { key: "isPrepBatch", label: "Lo preparamos aquí (salsas, fondos)" },
    { key: "isPurchasable", label: "Se le compra a un proveedor" },
    { key: "isIngredient", label: "Se usa en recetas" },
    { key: "trackInventory", label: "Llevar la cuenta de cuánto hay" },
    { key: "useAlias", label: "También lo cuento de otra forma (1 pieza = 180 g)" },
  ];

  return (
    <MoreOptions hint="Categoría, dónde se guarda, cómo se compra y códigos">
      <FormField label="Categoría" required>
        <Input
          list={categoriesId}
          value={draft.categoryName}
          onChange={(event) => patch({ categoryName: event.target.value })}
          required
        />
      </FormField>
      <datalist id={categoriesId}>
        {categoryNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="grid gap-3 sm:grid-cols-2">
        {zones.length > 1 ? (
          <FormField label="Dónde se guarda">
            <Select value={draft.zoneId} onValueChange={(zoneId) => patch({ zoneId })}>
              <SelectTrigger>
                <SelectValue placeholder="Elige" />
              </SelectTrigger>
              <SelectContent>
                {zones.map((zone) => (
                  <SelectItem key={zone.id} value={zone.id}>
                    {zone.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        ) : null}
        <FormField label={`Comprar hasta tener (${stockSymbol})`}>
          <Input
            tabularNums
            inputMode="decimal"
            value={draft.maxQty}
            onChange={(event) => patch({ maxQty: event.target.value })}
            placeholder="El doble del aviso"
          />
        </FormField>
        {isNew ? null : (
          <FormField label="Se mide en">
            <UnitSelect
              value={draft.stockUomId}
              uoms={uoms}
              onChange={(stockUomId) => patch({ stockUomId })}
            />
          </FormField>
        )}
        <FormField label="Se compra por">
          <UnitSelect
            value={draft.purchaseUomId}
            uoms={uoms}
            onChange={(purchaseUomId) => patch({ purchaseUomId })}
          />
        </FormField>
        <FormField label="Se vende tal cual como">
          <Select value={draft.menuItemId} onValueChange={(menuItemId) => patch({ menuItemId })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NOT_SOLD_AS_IS}>No se vende así</SelectItem>
              {menuItems.map((dish) => (
                <SelectItem key={dish.id} value={dish.id}>
                  {dish.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Código interno">
          <Input value={draft.sku} onChange={(event) => patch({ sku: event.target.value })} />
        </FormField>
        <FormField label="Código de barras">
          <Input
            value={draft.barcode}
            onChange={(event) => patch({ barcode: event.target.value })}
          />
        </FormField>
      </div>

      <div className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {switches.map(({ key, label }) => (
          <label
            key={key}
            className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm text-[var(--ink-primary)]"
          >
            <span>{label}</span>
            <Switch
              checked={draft[key]}
              onCheckedChange={(checked) => patch({ [key]: checked })}
            />
          </label>
        ))}
      </div>

      {draft.useAlias ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Otra forma de contarlo">
            <UnitSelect
              value={draft.aliasUomId}
              uoms={uoms.filter((uom) => uom.id !== draft.stockUomId)}
              onChange={(aliasUomId) => patch({ aliasUomId })}
            />
          </FormField>
          <FormField label={`1 ${symbolOf(draft.aliasUomId)} son (${stockSymbol})`}>
            <Input
              tabularNums
              inputMode="decimal"
              value={draft.aliasFactor}
              onChange={(event) => patch({ aliasFactor: event.target.value })}
            />
          </FormField>
          <FormField label="Su código de barras">
            <Input
              value={draft.aliasBarcode}
              onChange={(event) => patch({ aliasBarcode: event.target.value })}
            />
          </FormField>
        </div>
      ) : null}
    </MoreOptions>
  );
}
