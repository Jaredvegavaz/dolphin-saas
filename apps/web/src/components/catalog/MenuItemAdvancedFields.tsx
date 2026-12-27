"use client";

import type { MenuItemType } from "@dolphin/db";
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { ITEM_TYPE_LABELS } from "./catalog-utils";
import { KitchenSelect } from "./KitchenSelect";
import type { MenuItemFormDraft } from "./menu-item-form-helpers";
import { MenuItemTaxes } from "./MenuItemTaxes";
import type { CatalogKitchenDto, CatalogTaxDto } from "./types";

const ITEM_TYPE_OPTIONS: readonly MenuItemType[] = ["CONSUMABLE", "SERVICE", "COMBO"];

const ADVANCED_FIELDS = [
  "description",
  "imageUrl",
  "itemType",
  "costCents",
  "prepTimeMinutes",
  "allergenTags",
  "sequence",
  "taxIds",
  "sku",
  "barcode",
  "satClaveProdServ",
  "satClaveUnidad",
] as const;

const SWITCHES = [
  { key: "isActive", label: "Platillo activo" },
  { key: "availableInPos", label: "Se vende en Vender y Meseros" },
  { key: "availableInSelfOrder", label: "Aparece en el menú público y QR" },
  { key: "hasMedicalAllergyWarning", label: "Avisar alergia al pedirlo" },
] as const;

/** Everything a dish can be sold without. */
export function MenuItemAdvancedFields({
  draft,
  errors,
  taxes,
  kitchens,
  categoryKitchenName,
  disabled,
  onUpdate,
}: {
  draft: MenuItemFormDraft;
  errors: Record<string, string>;
  taxes: CatalogTaxDto[];
  kitchens: CatalogKitchenDto[];
  categoryKitchenName: string | null;
  disabled: boolean;
  onUpdate: <K extends keyof MenuItemFormDraft>(key: K, value: MenuItemFormDraft[K]) => void;
}) {
  return (
    <MoreOptions
      hint="Foto, descripción, cocina, alérgenos, impuestos y códigos"
      hasErrors={ADVANCED_FIELDS.some((field) => Boolean(errors[field]))}
    >
      <FormField label={esMxMessages.catalog.items.description} error={errors.description}>
        <Textarea
          rows={2}
          placeholder={esMxMessages.catalog.items.descriptionPlaceholder}
          value={draft.description}
          onChange={(e) => onUpdate("description", e.target.value)}
          disabled={disabled}
        />
      </FormField>

      <FormField label="Foto (enlace)" error={errors.imageUrl}>
        <Input
          type="url"
          placeholder="https://..."
          value={draft.imageUrl}
          onChange={(e) => onUpdate("imageUrl", e.target.value)}
          disabled={disabled}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Tipo" error={errors.itemType}>
          <Select
            value={draft.itemType}
            onValueChange={(value) => onUpdate("itemType", value as MenuItemType)}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ITEM_TYPE_OPTIONS.map((type) => (
                <SelectItem key={type} value={type}>
                  {ITEM_TYPE_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {draft.itemType === "COMBO" ? null : (
          <KitchenSelect
            kitchens={kitchens}
            value={draft.kitchenStationId}
            defaultLabel={
              categoryKitchenName ? `${categoryKitchenName} (por su categoría)` : "Todas las cocinas"
            }
            disabled={disabled}
            onChange={(stationId) => onUpdate("kitchenStationId", stationId)}
          />
        )}
      </div>

      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {SWITCHES.map(({ key, label }) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]"
          >
            <span>{label}</span>
            <Switch
              checked={draft[key]}
              onCheckedChange={(checked) => onUpdate(key, checked)}
              disabled={disabled}
            />
          </label>
        ))}
      </div>

      <FormField
        label={esMxMessages.catalog.items.allergens}
        hint="Sepáralos con comas"
        error={errors.allergenTags}
      >
        <Input
          placeholder={esMxMessages.catalog.items.allergensPlaceholder}
          value={draft.allergensText}
          onChange={(e) => onUpdate("allergensText", e.target.value)}
          disabled={disabled}
        />
      </FormField>

      <div className="grid items-end gap-4 sm:grid-cols-3">
        <FormField label="Costo estimado" error={errors.costCents}>
          <Input
            tabularNums
            inputMode="decimal"
            placeholder="52.00"
            value={draft.costPesos}
            onChange={(e) => onUpdate("costPesos", e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Minutos de preparación" error={errors.prepTimeMinutes}>
          <Input
            tabularNums
            type="number"
            min={0}
            max={240}
            value={draft.prepTimeMinutes}
            onChange={(e) => onUpdate("prepTimeMinutes", e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Orden en la lista" error={errors.sequence}>
          <Input
            tabularNums
            type="number"
            min={0}
            max={9999}
            value={draft.sequence}
            onChange={(e) => onUpdate("sequence", e.target.value)}
            disabled={disabled}
          />
        </FormField>
      </div>

      <MenuItemTaxes
        taxes={taxes}
        selectedTaxIds={draft.taxIds}
        disabled={disabled}
        onToggle={(taxId) =>
          onUpdate(
            "taxIds",
            draft.taxIds.includes(taxId)
              ? draft.taxIds.filter((id) => id !== taxId)
              : [...draft.taxIds, taxId],
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Código interno" error={errors.sku}>
          <Input
            placeholder="Opcional"
            value={draft.sku}
            onChange={(e) => onUpdate("sku", e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label={esMxMessages.catalog.items.barcode} error={errors.barcode}>
          <Input
            placeholder="Opcional"
            value={draft.barcode}
            onChange={(e) => onUpdate("barcode", e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Clave de producto SAT" error={errors.satClaveProdServ}>
          <Input
            tabularNums
            maxLength={8}
            value={draft.satClaveProdServ}
            onChange={(e) => onUpdate("satClaveProdServ", e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Clave de unidad SAT" error={errors.satClaveUnidad}>
          <Input
            maxLength={3}
            value={draft.satClaveUnidad}
            onChange={(e) => onUpdate("satClaveUnidad", e.target.value.toUpperCase())}
            disabled={disabled}
          />
        </FormField>
      </div>
    </MoreOptions>
  );
}
