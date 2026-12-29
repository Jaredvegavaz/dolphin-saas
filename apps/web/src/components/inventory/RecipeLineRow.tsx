"use client";

import { Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { getCompatibleUomsForItem, getRecipeUomId } from "./inventory-utils";
import type { InventoryItemDto, UomDto } from "./types";

export interface RecipeDraftLine {
  clientKey: string;
  id?: string;
  /** Empty until someone chooses the ingredient. */
  componentItemId: string;
  netQty: string;
  yieldPct: string;
  uomId: string;
  isOptional: boolean;
}

interface RecipeLineRowProps {
  line: RecipeDraftLine;
  activeItems: InventoryItemDto[];
  uoms: UomDto[];
  costCents: number | undefined;
  canManageInventory: boolean;
  canDelete: boolean;
  onChange: (next: RecipeDraftLine) => void;
  onDelete: () => void;
}

export function RecipeLineRow({
  line,
  activeItems,
  uoms,
  costCents,
  canManageInventory,
  canDelete,
  onChange,
  onDelete,
}: RecipeLineRowProps) {
  const item = activeItems.find((candidate) => candidate.id === line.componentItemId);
  const name = item?.name ?? "ingrediente";

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4.5rem_2.75rem] items-center gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_6rem_8.5rem_5rem_2.75rem]">
      <Select
        value={line.componentItemId}
        disabled={!canManageInventory}
        onValueChange={(itemId) => {
          const next = activeItems.find((candidate) => candidate.id === itemId);
          onChange({
            ...line,
            componentItemId: itemId,
            uomId: next ? getRecipeUomId(next, uoms) : line.uomId,
          });
        }}
      >
        <SelectTrigger aria-label="Ingrediente" className="col-span-4 sm:col-span-1">
          <SelectValue placeholder="Elige un ingrediente" />
        </SelectTrigger>
        <SelectContent>
          {activeItems.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id}>
              {candidate.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Input
        tabularNums
        inputMode="decimal"
        aria-label={`Cantidad de ${name}`}
        placeholder="Cuánto"
        value={line.netQty}
        disabled={!canManageInventory}
        onChange={(event) => onChange({ ...line, netQty: event.target.value })}
      />

      {item ? (
        <Select
          value={line.uomId}
          disabled={!canManageInventory}
          onValueChange={(uomId) => onChange({ ...line, uomId })}
        >
          <SelectTrigger aria-label={`Medida de ${name}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {getCompatibleUomsForItem(item, uoms).map((uom) => (
              <SelectItem key={uom.id} value={uom.id}>
                {uom.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span />
      )}

      <span className="tabular-nums text-right text-sm text-[var(--ink-secondary)]">
        {costCents === undefined ? "" : formatCentsToMxn(costCents)}
      </span>

      {canManageInventory && canDelete ? (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={`Quitar ${name}`}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
        </Button>
      ) : (
        <span />
      )}
    </li>
  );
}
