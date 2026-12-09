"use client";

import { Plus, Trash2 } from "lucide-react";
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
  Switch,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import type { CatalogMenuItemDto } from "./types";

export interface ComboItemDraft {
  key: string;
  itemId: string;
  extraPricePesos: string;
}

export interface ComboGroupDraft {
  key: string;
  id?: string;
  name: string;
  basePricePesos: string;
  qtyFree: string;
  qtyMax: string;
  isUpsell: boolean;
  sequence: string;
  items: ComboItemDraft[];
}

export function MenuItemComboEditor({
  groups,
  onGroupsChange,
  availableItems,
  disabled,
}: {
  groups: ComboGroupDraft[];
  onGroupsChange: (next: ComboGroupDraft[]) => void;
  availableItems: CatalogMenuItemDto[];
  disabled: boolean;
}) {
  const firstItemId = availableItems[0]?.id ?? "";

  function addGroup() {
    onGroupsChange([
      ...groups,
      {
        key: `cg-${Date.now()}-${groups.length}`,
        name: "",
        basePricePesos: "0.00",
        qtyFree: "1",
        qtyMax: "1",
        isUpsell: false,
        sequence: String((groups.length + 1) * 10),
        items: firstItemId
          ? [{ key: `ci-${Date.now()}`, itemId: firstItemId, extraPricePesos: "0.00" }]
          : [],
      },
    ]);
  }

  function updateGroup(key: string, patch: Partial<ComboGroupDraft>) {
    onGroupsChange(groups.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  }

  function removeGroup(key: string) {
    onGroupsChange(groups.filter((g) => g.key !== key));
  }

  function addComboItem(groupKey: string) {
    if (!firstItemId) return;
    onGroupsChange(
      groups.map((g) => {
        if (g.key !== groupKey) return g;
        const usedIds = new Set(g.items.map((i) => i.itemId));
        const nextChoice = availableItems.find((it) => !usedIds.has(it.id)) ?? availableItems[0];
        if (!nextChoice) return g;
        return {
          ...g,
          items: [
            ...g.items,
            {
              key: `ci-${Date.now()}-${g.items.length}`,
              itemId: nextChoice.id,
              extraPricePesos: "0.00",
            },
          ],
        };
      }),
    );
  }

  function updateComboItem(
    groupKey: string,
    itemKey: string,
    patch: Partial<ComboItemDraft>,
  ) {
    onGroupsChange(
      groups.map((g) =>
        g.key !== groupKey
          ? g
          : {
              ...g,
              items: g.items.map((ci) =>
                ci.key === itemKey ? { ...ci, ...patch } : ci,
              ),
            },
      ),
    );
  }

  function removeComboItem(groupKey: string, itemKey: string) {
    onGroupsChange(
      groups.map((g) =>
        g.key !== groupKey
          ? g
          : { ...g, items: g.items.filter((ci) => ci.key !== itemKey) },
      ),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            {esMxMessages.catalog.combos.components}
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            Configura los tiempos o grupos de elección del paquete y sus cargos extra.
          </p>
        </div>
        <Button
          type="button"
          variant="glass"
          size="sm"
          shape="control"
          disabled={disabled || availableItems.length === 0}
          onClick={addGroup}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Agregar grupo</span>
        </Button>
      </div>

      {availableItems.length === 0 ? (
        <p className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-3.5 py-2.5 text-xs text-[var(--ink-primary)]">
          Primero registra platillos o bebidas individuales para poder incluirlos en combos.
        </p>
      ) : null}

      {groups.map((group) => (
        <GlassPanel
          key={group.key}
          plane={1}
          radius="control"
          className="flex flex-col gap-3 p-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <FormField label="Nombre del espacio" required>
                <Input
                  placeholder="Ej. Elige tu bebida"
                  value={group.name}
                  onChange={(e) => updateGroup(group.key, { name: e.target.value })}
                  disabled={disabled}
                />
              </FormField>
            </div>
            <div className="sm:col-span-3">
              <FormField label="Valor base (MXN)">
                <Input
                  tabularNums
                  inputMode="decimal"
                  value={group.basePricePesos}
                  onChange={(e) => updateGroup(group.key, { basePricePesos: e.target.value })}
                  disabled={disabled}
                />
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField label="Incluidos">
                <Input
                  tabularNums
                  type="number"
                  min={0}
                  max={20}
                  value={group.qtyFree}
                  onChange={(e) => updateGroup(group.key, { qtyFree: e.target.value })}
                  disabled={disabled}
                />
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField label="Máximo">
                <Input
                  tabularNums
                  type="number"
                  min={1}
                  max={20}
                  value={group.qtyMax}
                  onChange={(e) => updateGroup(group.key, { qtyMax: e.target.value })}
                  disabled={disabled}
                />
              </FormField>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Opciones del grupo
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                shape="control"
                disabled={disabled || availableItems.length === 0}
                onClick={() => addComboItem(group.key)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.catalog.combos.addComponent}</span>
              </Button>
            </div>

            {group.items.map((ci) => (
              <div key={ci.key} className="grid items-end gap-2 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <Select
                    value={ci.itemId}
                    onValueChange={(val) => updateComboItem(group.key, ci.key, { itemId: val })}
                    disabled={disabled}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un platillo" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableItems.map((it) => (
                        <SelectItem key={it.id} value={it.id}>
                          {it.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    tabularNums
                    inputMode="decimal"
                    aria-label="Cargo extra en MXN"
                    placeholder="Extra 0.00"
                    value={ci.extraPricePesos}
                    onChange={(e) =>
                      updateComboItem(group.key, ci.key, { extraPricePesos: e.target.value })
                    }
                    disabled={disabled}
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    shape="control"
                    disabled={disabled || group.items.length <= 1}
                    onClick={() => removeComboItem(group.key, ci.key)}
                    aria-label="Quitar platillo del combo"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <Switch
                checked={group.isUpsell}
                onCheckedChange={(checked) => updateGroup(group.key, { isUpsell: checked })}
                disabled={disabled}
              />
              <span>Grupo adicional con costo (upsell)</span>
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              shape="control"
              disabled={disabled}
              onClick={() => removeGroup(group.key)}
            >
              <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
              <span>Quitar grupo</span>
            </Button>
          </div>
        </GlassPanel>
      ))}
    </div>
  );
}
