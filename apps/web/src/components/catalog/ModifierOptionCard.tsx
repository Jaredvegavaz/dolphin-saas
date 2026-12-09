"use client";

import { Trash2 } from "lucide-react";
import {
  Button,
  Checkbox,
  FormField,
  GlassPanel,
  Input,
  Switch,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

export interface ModifierOptionDraft {
  clientKey: string;
  id?: string;
  name: string;
  priceExtraPesos: string;
  excludedKeys: string[];
  sequence: number;
  isActive: boolean;
}

export function ModifierOptionCard({
  option,
  siblings,
  canDelete,
  disabled,
  onUpdate,
  onRemove,
  onToggleExclusion,
}: {
  option: ModifierOptionDraft;
  siblings: ModifierOptionDraft[];
  canDelete: boolean;
  disabled: boolean;
  onUpdate: (patch: Partial<ModifierOptionDraft>) => void;
  onRemove: () => void;
  onToggleExclusion: (targetKey: string) => void;
}) {
  return (
    <GlassPanel plane={1} radius="control" className="flex flex-col gap-3 p-3">
      <div className="grid items-end gap-3 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <FormField label={esMxMessages.catalog.modifiers.optionName} required>
            <Input
              placeholder="Ej. Extra aguacate"
              value={option.name}
              onChange={(e) => onUpdate({ name: e.target.value })}
              disabled={disabled}
            />
          </FormField>
        </div>
        <div className="sm:col-span-4">
          <FormField label={`${esMxMessages.catalog.modifiers.extraPrice} (MXN)`}>
            <Input
              tabularNums
              inputMode="decimal"
              value={option.priceExtraPesos}
              onChange={(e) => onUpdate({ priceExtraPesos: e.target.value })}
              disabled={disabled}
            />
          </FormField>
        </div>
        <div className="flex items-center justify-end gap-1 sm:col-span-2">
          <Switch
            checked={option.isActive}
            onCheckedChange={(c) => onUpdate({ isActive: c })}
            disabled={disabled}
            aria-label={`Activar ${option.name || "opción"}`}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            shape="control"
            disabled={disabled || !canDelete}
            onClick={onRemove}
            aria-label={`Eliminar ${option.name || "opción"}`}
          >
            <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {siblings.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2">
          <span className="text-xs text-[var(--ink-muted)]">Incompatible con:</span>
          {siblings.map((other) => (
            <label
              key={other.clientKey}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2.5 py-1 text-xs text-[var(--ink-primary)]"
            >
              <Checkbox
                checked={option.excludedKeys.includes(other.clientKey)}
                onCheckedChange={() => onToggleExclusion(other.clientKey)}
                disabled={disabled}
              />
              <span>{other.name || "Sin nombre"}</span>
            </label>
          ))}
        </div>
      ) : null}
    </GlassPanel>
  );
}
