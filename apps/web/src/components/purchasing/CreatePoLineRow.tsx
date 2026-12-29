"use client";

import { Trash2 } from "lucide-react";
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type { PurchasingItemOptionDto, PurchasingUomDto } from "./types";

export interface DraftPoLine {
  key: string;
  itemId: string;
  purchaseUomId: string;
  orderedQty: string;
  unitPricePesos: string;
  taxRateBps: number;
}

interface CreatePoLineRowProps {
  line: DraftPoLine;
  canRemove: boolean;
  items: PurchasingItemOptionDto[];
  uoms: PurchasingUomDto[];
  onItemChange: (lineKey: string, itemId: string) => void;
  onPatchLine: (lineKey: string, patch: Partial<DraftPoLine>) => void;
  onRemoveLine: (lineKey: string) => void;
}

export function CreatePoLineRow({
  line,
  canRemove,
  items,
  uoms,
  onItemChange,
  onPatchLine,
  onRemoveLine,
}: CreatePoLineRowProps) {
  const itemOpt = items.find((i) => i.id === line.itemId);
  const allowedUoms = itemOpt
    ? uoms.filter((u) => itemOpt.convertibleUomIds.includes(u.id))
    : uoms;

  return (
    <li className="flex items-start gap-1 py-3">
      <div className="grid min-w-0 flex-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_7rem]">
        <FormField label="Insumo" htmlFor={`${line.key}-item`}>
          <Select value={line.itemId} onValueChange={(val) => onItemChange(line.key, val)}>
            <SelectTrigger id={`${line.key}-item`}>
              <SelectValue placeholder="Elige" />
            </SelectTrigger>
            <SelectContent>
              {items.map((it) => (
                <SelectItem key={it.id} value={it.id}>
                  {it.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="Cantidad" htmlFor={`${line.key}-qty`}>
          <Input
            id={`${line.key}-qty`}
            inputMode="decimal"
            tabularNums
            value={line.orderedQty}
            onChange={(e) => onPatchLine(line.key, { orderedQty: e.target.value })}
          />
        </FormField>

        {itemOpt ? (
          <FormField label="Unidad" htmlFor={`${line.key}-uom`}>
            <Select
              value={line.purchaseUomId}
              onValueChange={(val) => onPatchLine(line.key, { purchaseUomId: val })}
            >
              <SelectTrigger id={`${line.key}-uom`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedUoms.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        ) : (
          <span className="hidden sm:block" />
        )}

        <FormField label="Precio" htmlFor={`${line.key}-price`}>
          <Input
            id={`${line.key}-price`}
            inputMode="decimal"
            tabularNums
            value={line.unitPricePesos}
            onChange={(e) => onPatchLine(line.key, { unitPricePesos: e.target.value })}
          />
        </FormField>
      </div>
      {canRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mt-6"
          aria-label={`Quitar ${itemOpt?.name ?? "insumo"}`}
          onClick={() => onRemoveLine(line.key)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  );
}
