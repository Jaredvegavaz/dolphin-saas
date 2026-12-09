"use client";

import { Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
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
} from "@dolphin/ui";
import { getCompatibleUomsForItem } from "./inventory-utils";
import type { InventoryItemDto, UomDto } from "./types";

export interface RecipeDraftLine {
  clientKey: string;
  id?: string;
  componentItemId: string;
  netQty: string;
  yieldPct: string;
  uomId: string;
  isOptional: boolean;
}

interface RecipeLineRowProps {
  line: RecipeDraftLine;
  activeItems: InventoryItemDto[];
  itemById: Map<string, InventoryItemDto>;
  uoms: UomDto[];
  preview?: { grossQty: string; costCents: number };
  canManageInventory: boolean;
  canDelete: boolean;
  onChange: (next: RecipeDraftLine) => void;
  onDelete: () => void;
}

export function RecipeLineRow({
  line,
  activeItems,
  itemById,
  uoms,
  preview,
  canManageInventory,
  canDelete,
  onChange,
  onDelete,
}: RecipeLineRowProps) {
  const compItem = itemById.get(line.componentItemId);
  const compatibleUoms = getCompatibleUomsForItem(compItem, uoms);

  return (
    <GlassPanel
      plane={2}
      radius="control"
      className="grid items-end gap-2.5 p-3 sm:grid-cols-12"
    >
      <FormField label="Ingrediente" className="sm:col-span-4">
        <Select
          value={line.componentItemId}
          disabled={!canManageInventory}
          onValueChange={(val) => {
            const nextComp = itemById.get(val);
            onChange({
              ...line,
              componentItemId: val,
              uomId: nextComp?.stockUomId ?? line.uomId,
            });
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {activeItems.map((it) => (
              <SelectItem key={it.id} value={it.id}>
                {it.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Cant. neta" className="sm:col-span-2">
        <Input
          tabularNums
          inputMode="decimal"
          value={line.netQty}
          disabled={!canManageInventory}
          onChange={(e) => onChange({ ...line, netQty: e.target.value })}
        />
      </FormField>

      <FormField label="Unidad" className="sm:col-span-2">
        <Select
          value={line.uomId}
          disabled={!canManageInventory}
          onValueChange={(val) => onChange({ ...line, uomId: val })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {compatibleUoms.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.symbol}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Rend. %" className="sm:col-span-2">
        <Input
          tabularNums
          inputMode="decimal"
          value={line.yieldPct}
          disabled={!canManageInventory}
          onChange={(e) => onChange({ ...line, yieldPct: e.target.value })}
        />
      </FormField>

      <div className="flex items-center justify-between gap-2 sm:col-span-2">
        <div className="text-right">
          <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
            {preview ? formatCentsToMxn(preview.costCents) : "—"}
          </div>
          <div className="tabular-nums text-[11px] text-[var(--ink-muted)]">
            {preview ? `Bruto ${preview.grossQty}` : ""}
          </div>
        </div>
        {canManageInventory && canDelete ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            shape="control"
            aria-label="Eliminar ingrediente"
            onClick={onDelete}
          >
            <Trash2
              className="h-4 w-4 text-[var(--status-danger)]"
              aria-hidden="true"
            />
          </Button>
        ) : null}
      </div>
    </GlassPanel>
  );
}
