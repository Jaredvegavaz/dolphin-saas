"use client";

import { Trash2 } from "lucide-react";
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
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <Select
            value={line.itemId}
            onValueChange={(val) => onItemChange(line.key, val)}
          >
            <SelectTrigger aria-label="Insumo">
              <SelectValue placeholder="Insumo" />
            </SelectTrigger>
            <SelectContent>
              {items.map((it) => (
                <SelectItem key={it.id} value={it.id}>
                  {it.name}
                  {it.sku ? ` (${it.sku})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canRemove ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Eliminar línea"
            onClick={() => onRemoveLine(line.key)}
          >
            <Trash2
              className="h-4 w-4 text-[var(--status-danger)]"
              aria-hidden="true"
            />
          </Button>
        ) : null}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-4">
        <FormField label="Cantidad">
          <Input
            type="text"
            inputMode="decimal"
            tabularNums
            value={line.orderedQty}
            onChange={(e) =>
              onPatchLine(line.key, { orderedQty: e.target.value })
            }
          />
        </FormField>

        <FormField label="Unidad">
          <div>
            <Select
              value={line.purchaseUomId}
              onValueChange={(val) =>
                onPatchLine(line.key, { purchaseUomId: val })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedUoms.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.symbol} ({u.name})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </FormField>

        <FormField label="Precio ($ MXN)">
          <Input
            type="text"
            inputMode="decimal"
            tabularNums
            value={line.unitPricePesos}
            onChange={(e) =>
              onPatchLine(line.key, { unitPricePesos: e.target.value })
            }
          />
        </FormField>

        <FormField label="IVA">
          <div>
            <Select
              value={String(line.taxRateBps)}
              onValueChange={(val) =>
                onPatchLine(line.key, { taxRateBps: Number(val) })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">0% Exento</SelectItem>
                <SelectItem value="1600">IVA 16%</SelectItem>
                <SelectItem value="800">IVA 8%</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FormField>
      </div>
    </GlassPanel>
  );
}
