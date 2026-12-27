"use client";

import { History, Pencil, Trash2 } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusPill,
} from "@dolphin/ui";
import { describeQuantity, getPricingUnit } from "@/lib/quantities";
import { formatAvcoUnitCost } from "./inventory-utils";
import { StockMoveList } from "./StockMoveList";
import { STOCK_STATUS_META, toStockRow } from "./stock-rows";
import type { InventoryItemDto, StockMoveDto } from "./types";

const RECENT_MOVES = 5;

interface ItemDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: InventoryItemDto | null;
  moves: StockMoveDto[];
  timezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
  onEdit: () => void;
  onWaste: () => void;
  onOpenMoves: () => void;
}

export function ItemDetailSheet({
  open,
  onOpenChange,
  item,
  moves,
  timezone,
  canManageInventory,
  canOperateFloor,
  onEdit,
  onWaste,
  onOpenMoves,
}: ItemDetailSheetProps) {
  return (
    <Sheet open={open && item !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl">
        {item ? (
          <>
            <SheetHeader>
              <SheetTitle>{item.name}</SheetTitle>
              <SheetDescription>
                {item.categoryName}
                {item.isPrepBatch ? ", lo preparan ustedes" : ""}
              </SheetDescription>
            </SheetHeader>
            <ItemDetailBody
              item={item}
              itemMoves={moves.filter((move) => move.itemId === item.id)}
              timezone={timezone}
              onEdit={canManageInventory ? onEdit : null}
              onWaste={canOperateFloor && item.isActive && item.trackInventory ? onWaste : null}
              onOpenMoves={onOpenMoves}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ItemDetailBody({
  item,
  itemMoves,
  timezone,
  onEdit,
  onWaste,
  onOpenMoves,
}: {
  item: InventoryItemDto;
  itemMoves: StockMoveDto[];
  timezone: string;
  onEdit: (() => void) | null;
  onWaste: (() => void) | null;
  onOpenMoves: () => void;
}) {
  const symbol = item.stockUomSymbol;
  const pricing = getPricingUnit(symbol);
  const { status } = toStockRow(item);
  const needsAttention = status === "low" || status === "negative";
  const zoneIds = new Set([
    ...item.balances.map((b) => b.zoneId),
    ...item.reorderRules.map((r) => r.zoneId),
  ]);
  const facts = [
    {
      label: `Te cuesta cada ${pricing.unit}`,
      value: formatAvcoUnitCost(item.avgUnitCostCents, item.avgCostSubCents, pricing.factor),
    },
    { label: "Todo vale", value: formatCentsToMxn(item.valuationCents) },
    ...(toDecimal(item.incomingQty).gt(0)
      ? [{ label: "Por llegar", value: describeQuantity(item.incomingQty, symbol) }]
      : []),
  ];

  return (
    <div className="mt-4 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="tabular-nums text-3xl font-semibold text-[var(--ink-primary)]">
          {describeQuantity(item.onHandQty, symbol)}
        </span>
        {needsAttention ? (
          <StatusPill variant={STOCK_STATUS_META[status].variant}>
            {STOCK_STATUS_META[status].label}
          </StatusPill>
        ) : null}
      </div>

      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-[var(--ink-secondary)]">{fact.label}</dt>
            <dd className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>

      {onEdit || onWaste ? (
        <div className="flex flex-wrap gap-2">
          {onEdit ? (
            <Button type="button" size="sm" variant="brand" onClick={onEdit}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Editar</span>
            </Button>
          ) : null}
          {onWaste ? (
            <Button type="button" size="sm" variant="glass" onClick={onWaste}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Registrar merma</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      {zoneIds.size > 0 ? (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Dónde está</h3>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {[...zoneIds].map((zoneId) => {
              const balance = item.balances.find((b) => b.zoneId === zoneId);
              const rule = item.reorderRules.find((r) => r.zoneId === zoneId);
              return (
                <li key={zoneId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex flex-col">
                    <span className="text-[var(--ink-primary)]">
                      {balance?.zoneName ?? rule?.zoneName}
                    </span>
                    {rule ? (
                      <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                        Te avisamos cuando queden {describeQuantity(rule.minQty, symbol)}
                      </span>
                    ) : null}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                    {describeQuantity(balance?.quantity ?? "0", symbol)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2.5">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Últimos movimientos</h3>
          {itemMoves.length > RECENT_MOVES ? (
            <Button type="button" size="sm" variant="ghost" onClick={onOpenMoves}>
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Ver más</span>
            </Button>
          ) : null}
        </div>
        {itemMoves.length === 0 ? (
          <p className="text-sm text-[var(--ink-secondary)]">Sin movimientos recientes.</p>
        ) : (
          <StockMoveList
            moves={itemMoves.slice(0, RECENT_MOVES)}
            timezone={timezone}
            showItemName={false}
          />
        )}
      </section>
    </div>
  );
}
