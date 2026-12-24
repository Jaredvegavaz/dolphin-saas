"use client";

import { useMemo, useState } from "react";
import { Package } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import { EmptyState, StatusPill, cn } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import {
  ALL_ZONES,
  STOCK_STATUS_META,
  buildStockRows,
  formatStockQty,
  type StockStatusFilter,
} from "./stock-rows";
import type { InventoryItemDto, StorageZoneDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_9rem_9rem_8.5rem_1rem]";

interface StockListTabProps {
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  onOpenItem: (itemId: string) => void;
}

export function StockListTab({ items, zones, onOpenItem }: StockListTabProps) {
  const [zoneId, setZoneId] = useState(ALL_ZONES);
  const [status, setStatus] = useState<StockStatusFilter>("all");
  const [search, setSearch] = useState("");

  const rows = useMemo(
    () => buildStockRows(items, { zoneId, status, search }),
    [items, search, status, zoneId],
  );
  const valuationCents = rows.reduce((sum, row) => sum + row.valuationCents, 0);
  const lowRows = rows.filter((row) => row.status === "low").length;

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        search={{ value: search, label: "Buscar insumo", onChange: setSearch }}
        filters={[
          {
            id: "status",
            label: "Mostrar",
            value: status,
            defaultValue: "all",
            options: [
              { value: "all", label: "Todos" },
              {
                value: "low",
                label: "Por acabarse",
                count: items.filter((item) => item.isLowStock).length,
              },
              {
                value: "negative",
                label: "Negativos",
                count: items.filter((item) => item.isNegativeStock).length,
              },
              { value: "prep", label: "Preparaciones" },
            ],
            onChange: (value) => setStatus(value as StockStatusFilter),
          },
          {
            id: "zone",
            label: "Zona",
            value: zoneId,
            defaultValue: ALL_ZONES,
            options: [
              { value: ALL_ZONES, label: "Todas las zonas" },
              ...zones.map((zone) => ({ value: zone.id, label: zone.name })),
            ],
            onChange: setZoneId,
          },
        ]}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" aria-hidden="true" />}
          title={items.length === 0 ? "Aún no hay insumos" : "Ningún insumo coincide"}
          description={
            items.length === 0
              ? "Registra tu primer insumo para controlar existencias y costos."
              : "Cambia la búsqueda o quita los filtros."
          }
        />
      ) : (
        <>
          <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
            {rows.length} {rows.length === 1 ? "insumo" : "insumos"} · Valor{" "}
            <span className="font-semibold text-[var(--ink-primary)]">
              {formatCentsToMxn(valuationCents)}
            </span>
            {lowRows > 0 ? ` · ${lowRows} por acabarse` : ""}
          </p>
          <RowList
            label="Insumos"
            gridClassName={GRID}
            columns={[
              { label: "Insumo" },
              { label: "Existencia", align: "right" },
              { label: "Mínimo", align: "right" },
              { label: "Estado" },
            ]}
          >
            {rows.map(({ item, qty, rule, status: rowStatus }) => {
              const minimum =
                rule && rowStatus !== "unset"
                  ? formatStockQty(rule.minQty, item.stockUomSymbol)
                  : null;
              const meta = STOCK_STATUS_META[rowStatus];
              return (
                <RowButton
                  key={item.id}
                  gridClassName={GRID}
                  title={item.name}
                  subtitle={
                    <>
                      {item.isPrepBatch ? "Preparación" : item.categoryName}
                      {minimum ? (
                        <>
                          {" "}
                          <span className="tabular-nums whitespace-nowrap md:hidden">
                            · Mín. {minimum}
                          </span>
                        </>
                      ) : null}
                    </>
                  }
                  onOpen={() => onOpenItem(item.id)}
                >
                  <span
                    className={cn(
                      "tabular-nums text-right text-sm font-semibold",
                      rowStatus === "negative"
                        ? "text-[var(--status-danger)]"
                        : "text-[var(--ink-primary)]",
                    )}
                  >
                    {formatStockQty(qty, item.stockUomSymbol)}
                  </span>
                  <span className="tabular-nums hidden text-right text-sm text-[var(--ink-secondary)] md:block">
                    {minimum ?? "—"}
                  </span>
                  <span>
                    <StatusPill variant={meta.variant}>{meta.label}</StatusPill>
                  </span>
                </RowButton>
              );
            })}
          </RowList>
        </>
      )}
    </div>
  );
}
