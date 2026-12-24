"use client";

import { FormField, Input, Switch } from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import type { MenuItemFormDraft } from "./menu-item-form-helpers";
import { MenuItemTaxes } from "./MenuItemTaxes";
import type { CatalogTaxDto } from "./types";

const ADVANCED_FIELDS = [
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
  disabled,
  onUpdate,
}: {
  draft: MenuItemFormDraft;
  errors: Record<string, string>;
  taxes: CatalogTaxDto[];
  disabled: boolean;
  onUpdate: <K extends keyof MenuItemFormDraft>(key: K, value: MenuItemFormDraft[K]) => void;
}) {
  return (
    <MoreOptions
      hint="Disponibilidad, alérgenos, costo, impuestos y códigos"
      hasErrors={ADVANCED_FIELDS.some((field) => Boolean(errors[field]))}
    >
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
