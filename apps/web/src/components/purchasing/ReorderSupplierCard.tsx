"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Checkbox,
  cn,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { describeQuantity } from "@/lib/quantities";
import {
  type ReorderSuggestionDto,
  type ReorderSupplierGroupDto,
  type SupplierDto,
} from "./types";

export interface ReorderDraftItem {
  chosenSupplierId: string;
  unitPriceCents: number;
  rawQty: string;
  parsedQty: string | null;
  qtyNumber: number;
  lineCents: number;
}

interface ReorderSupplierCardProps {
  group: ReorderSupplierGroupDto;
  activeSuppliers: SupplierDto[];
  selectedIds: Set<string>;
  canManagePurchasing: boolean;
  resolveItemDraft: (item: ReorderSuggestionDto) => ReorderDraftItem;
  onToggleItem: (itemId: string, checked: boolean) => void;
  onSupplierChange: (itemId: string, supplierId: string) => void;
  onQtyChange: (itemId: string, qty: string) => void;
  onStepQty: (item: ReorderSuggestionDto, delta: number) => void;
}

/** What is left, said in one sentence. */
function describeStock(item: ReorderSuggestionDto): string {
  const left =
    item.urgency === "STOCKOUT"
      ? "Ya no hay"
      : `Quedan ${describeQuantity(item.onHandQty, item.stockUomSymbol)}`;
  return [
    left,
    `el mínimo es ${describeQuantity(item.minQty, item.stockUomSymbol)}`,
    item.incomingQty > 0
      ? `vienen ${describeQuantity(item.incomingQty, item.stockUomSymbol)} en camino`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** What to buy from one supplier. */
export function ReorderSupplierCard({
  group,
  activeSuppliers,
  selectedIds,
  canManagePurchasing,
  resolveItemDraft,
  onToggleItem,
  onSupplierChange,
  onQtyChange,
  onStepQty,
}: ReorderSupplierCardProps) {
  const [changingSupplier, setChangingSupplier] = useState(false);
  const choosesSupplier = group.isUnassigned || changingSupplier;

  return (
    <section
      aria-labelledby={`reorder-${group.supplierId}`}
      className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)]"
    >
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4">
        <h2
          id={`reorder-${group.supplierId}`}
          className="text-base font-semibold text-[var(--ink-primary)]"
        >
          {group.isUnassigned ? "Sin proveedor" : group.supplierName}
        </h2>
        {canManagePurchasing && !group.isUnassigned && activeSuppliers.length > 1 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-mr-3"
            aria-expanded={changingSupplier}
            onClick={() => setChangingSupplier((current) => !current)}
          >
            {changingSupplier ? "Listo" : "Cambiar proveedor"}
          </Button>
        ) : null}
      </div>

      <ul className="divide-y divide-[var(--border-subtle)]">
        {group.items.map((item) => {
          const draft = resolveItemDraft(item);
          const selected = selectedIds.has(item.itemId);
          return (
            <li
              key={item.itemId}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
            >
              <label className="flex min-h-11 min-w-56 flex-1 cursor-pointer items-center gap-3">
                <Checkbox
                  checked={selected}
                  disabled={!canManagePurchasing}
                  onCheckedChange={(checked) => onToggleItem(item.itemId, Boolean(checked))}
                  aria-label={`Comprar ${item.itemName}`}
                />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {item.itemName}
                  </span>
                  <span
                    className={cn(
                      "tabular-nums text-sm",
                      item.urgency === "STOCKOUT"
                        ? "text-[var(--status-danger)]"
                        : "text-[var(--ink-secondary)]",
                    )}
                  >
                    {describeStock(item)}
                  </span>
                </span>
              </label>

              {choosesSupplier ? (
                <div className="w-52">
                  <Select
                    value={draft.chosenSupplierId}
                    onValueChange={(value) => onSupplierChange(item.itemId, value)}
                    disabled={!canManagePurchasing}
                  >
                    <SelectTrigger aria-label={`Proveedor de ${item.itemName}`}>
                      <SelectValue placeholder="¿A quién le compras?" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSuppliers.map((supplier) => (
                        <SelectItem key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {selected && canManagePurchasing ? (
                <>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onStepQty(item, -1)}
                      aria-label={`Menos ${item.itemName}`}
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Input
                      inputMode="decimal"
                      tabularNums
                      value={draft.rawQty}
                      onChange={(e) => onQtyChange(item.itemId, e.target.value)}
                      aria-label={`Cantidad de ${item.itemName}`}
                      className="w-20 text-center font-semibold"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onStepQty(item, 1)}
                      aria-label={`Más ${item.itemName}`}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <span className="min-w-8 text-sm text-[var(--ink-secondary)]">
                      {item.purchaseUomSymbol}
                    </span>
                  </div>
                  <span className="tabular-nums ml-auto min-w-24 text-right text-sm font-semibold text-[var(--ink-primary)]">
                    {formatCentsToMxn(draft.lineCents)}
                  </span>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
