"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Checkbox,
  FormField,
  GlassPanel,
  Input,
  Switch,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import type { CatalogModifierGroupDto } from "./types";

export interface VariantDraft {
  key: string;
  id?: string;
  name: string;
  sku: string;
  barcode: string;
  pricePesos: string;
  isActive: boolean;
}

export function MenuItemVariantsAndModifiers({
  variants,
  onVariantsChange,
  modifierGroups,
  selectedModifierGroupIds,
  onToggleModifierGroup,
  disabled,
}: {
  variants: VariantDraft[];
  onVariantsChange: (next: VariantDraft[]) => void;
  modifierGroups: CatalogModifierGroupDto[];
  selectedModifierGroupIds: string[];
  onToggleModifierGroup: (groupId: string) => void;
  disabled: boolean;
}) {
  function handleAddVariant() {
    onVariantsChange([
      ...variants,
      {
        key: `var-${Date.now()}-${variants.length}`,
        name: "",
        sku: "",
        barcode: "",
        pricePesos: "0.00",
        isActive: true,
      },
    ]);
  }

  function updateVariant(key: string, patch: Partial<VariantDraft>) {
    onVariantsChange(
      variants.map((v) => (v.key === key ? { ...v, ...patch } : v)),
    );
  }

  function removeVariant(key: string) {
    onVariantsChange(variants.filter((v) => v.key !== key));
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              {esMxMessages.catalog.variants.title}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Tamaños o presentaciones con precio independiente en MXN.
            </p>
          </div>
          <Button
            type="button"
            variant="glass"
            size="sm"
            shape="control"
            disabled={disabled}
            onClick={handleAddVariant}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.catalog.variants.add}</span>
          </Button>
        </div>

        {variants.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
            {esMxMessages.catalog.variants.empty}
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {variants.map((variant) => (
              <GlassPanel
                key={variant.key}
                plane={1}
                radius="control"
                className="flex flex-col gap-3 p-3"
              >
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <FormField label={esMxMessages.catalog.variants.name} required>
                      <Input
                        placeholder={esMxMessages.catalog.variants.namePlaceholder}
                        value={variant.name}
                        onChange={(e) => updateVariant(variant.key, { name: e.target.value })}
                        disabled={disabled}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-4">
                    <FormField label={`${esMxMessages.catalog.variants.price} (MXN)`} required>
                      <Input
                        tabularNums
                        inputMode="decimal"
                        placeholder="0.00"
                        value={variant.pricePesos}
                        onChange={(e) =>
                          updateVariant(variant.key, { pricePesos: e.target.value })
                        }
                        disabled={disabled}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-3">
                    <FormField label="SKU">
                      <Input
                        placeholder="Opcional"
                        value={variant.sku}
                        onChange={(e) => updateVariant(variant.key, { sku: e.target.value })}
                        disabled={disabled}
                      />
                    </FormField>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                    <Switch
                      checked={variant.isActive}
                      onCheckedChange={(checked) =>
                        updateVariant(variant.key, { isActive: checked })
                      }
                      disabled={disabled}
                    />
                    <span>{esMxMessages.common.active}</span>
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    shape="control"
                    disabled={disabled}
                    onClick={() => removeVariant(variant.key)}
                    aria-label={`Eliminar variante ${variant.name || "sin nombre"}`}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                  </Button>
                </div>
              </GlassPanel>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            {esMxMessages.catalog.modifiers.groups}
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            Vincula modificadores disponibles al capturar este platillo en POS.
          </p>
        </div>

        {modifierGroups.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
            Aún no hay grupos de modificadores configurados.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {modifierGroups.map((group) => {
              const checked = selectedModifierGroupIds.includes(group.id);
              return (
                <label
                  key={group.id}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => onToggleModifierGroup(group.id)}
                      disabled={disabled}
                    />
                    <span className="truncate font-medium">{group.name}</span>
                  </span>
                  <Badge variant={group.isRequired ? "warning" : "neutral"} size="sm">
                    {group.options.length} opc.
                  </Badge>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
