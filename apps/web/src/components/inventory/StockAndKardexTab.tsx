"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  StatusPill,
  type PillBarItem,
} from "@dolphin/ui";
import { computeLiveStockValuationCents } from "@/schemas/inventory";
import { formatAvcoUnitCost, formatQty } from "./inventory-utils";
import type { InventoryItemDto, StorageZoneDto } from "./types";

type StockFilter = "all" | "low" | "negative" | "prep";

interface StockAndKardexTabProps {
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  canManageInventory: boolean;
  canOperateFloor: boolean;
  onOpenCreateItem: () => void;
  onOpenEditItem: (item: InventoryItemDto) => void;
  onOpenKardex: (item: InventoryItemDto | null) => void;
  onQuickWaste: (item: InventoryItemDto) => void;
}

export function StockAndKardexTab({
  items,
  zones,
  canManageInventory,
  canOperateFloor,
  onOpenCreateItem,
  onOpenEditItem,
  onOpenKardex,
  onQuickWaste,
}: StockAndKardexTabProps) {
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StockFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const zonePills = useMemo<PillBarItem[]>(() => {
    return [
      { id: "all", label: "Todas", count: items.length },
      ...zones.map((z) => ({
        id: z.id,
        label: z.name,
        count: items.filter((it) =>
          it.balances.some((b) => b.zoneId === z.id && toDecimal(b.quantity).gt(0)),
        ).length,
      })),
    ];
  }, [items, zones]);

  const rows = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return items
      .map((item) => {
        const zoneBal =
          zoneFilter === "all"
            ? null
            : item.balances.find((b) => b.zoneId === zoneFilter) ?? null;
        const displayQty =
          zoneFilter === "all" ? item.onHandQty : zoneBal?.quantity ?? "0.0000";
        const displayValuationCents =
          zoneFilter === "all"
            ? item.valuationCents
            : computeLiveStockValuationCents(
                displayQty,
                item.avgUnitCostCents,
                item.avgCostSubCents,
              );
        return { item, displayQty, displayValuationCents };
      })
      .filter(({ item, displayQty }) => {
        if (zoneFilter !== "all") {
          const hasBal = item.balances.some((b) => b.zoneId === zoneFilter);
          const hasRule = item.reorderRules.some((r) => r.zoneId === zoneFilter);
          if (!hasBal && !hasRule && toDecimal(displayQty).isZero()) return false;
        }
        if (statusFilter === "low" && !item.isLowStock) return false;
        if (statusFilter === "negative" && !item.isNegativeStock) return false;
        if (statusFilter === "prep" && !item.isPrepBatch) return false;

        if (needle.length > 0) {
          const haystack = [
            item.name,
            item.sku ?? "",
            item.barcode ?? "",
            item.categoryName,
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      });
  }, [items, searchQuery, statusFilter, zoneFilter]);

  const totalFilteredValuationCents = useMemo(
    () => rows.reduce((sum, row) => sum + row.displayValuationCents, 0),
    [rows],
  );

  const lowCount = items.filter((it) => it.isLowStock).length;
  const negativeCount = items.filter((it) => it.isNegativeStock).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] max-w-md flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar insumo, código o categoría..."
            aria-label="Buscar insumo, código o categoría"
            className="pl-10 pr-10"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Limpiar búsqueda"
              className="spatial-focus-ring absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[var(--radius-pill)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "low", label: `Por acabarse (${lowCount})` },
              { id: "negative", label: `Negativos (${negativeCount})` },
              { id: "prep", label: "Preparaciones" },
            ] as const
          ).map((f) => (
            <Button
              key={f.id}
              type="button"
              size="sm"
              variant={statusFilter === f.id ? "brand" : "glass"}
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}

          <Button
            type="button"
            size="sm"
            variant="glass"
            onClick={() => onOpenKardex(null)}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Todos los movimientos</span>
          </Button>

          {canManageInventory ? (
            <Button type="button" size="sm" variant="primary" onClick={onOpenCreateItem}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nuevo insumo</span>
            </Button>
          ) : null}
        </div>
      </div>

      <PillBar
        items={zonePills}
        value={zoneFilter}
        onValueChange={setZoneFilter}
        ariaLabel="Filtrar existencias por zona de almacén"
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-4">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Valor {zoneFilter === "all" ? "total de sucursal" : "de zona"}
          </span>
          <span className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(totalFilteredValuationCents)}
          </span>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-4">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Insumos visibles
          </span>
          <span className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
            {rows.length}
          </span>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-4">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Alertas de existencia
          </span>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Badge variant={lowCount > 0 ? "warning" : "available"} dot>
              {lowCount} debajo del mínimo
            </Badge>
            {negativeCount > 0 ? (
              <Badge variant="danger" dot>
                {negativeCount} negativos
              </Badge>
            ) : null}
          </div>
        </GlassPanel>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" aria-hidden="true" />}
          title="No hay insumos en esta vista"
          description="Ajusta los filtros o registra un nuevo insumo para comenzar a controlar existencias y costos."
          action={
            canManageInventory ? (
              <Button type="button" variant="primary" onClick={onOpenCreateItem}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nuevo insumo</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ item, displayQty, displayValuationCents }) => {
            const qtyDec = toDecimal(displayQty);
            const isNeg = qtyDec.lt(0);
            const rule =
              zoneFilter === "all"
                ? item.reorderRules[0]
                : item.reorderRules.find((r) => r.zoneId === zoneFilter) ??
                  item.reorderRules[0];

            return (
              <GlassPanel
                key={item.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-[var(--ink-primary)]">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {item.categoryName}
                        {item.sku ? ` · ${item.sku}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {item.isPrepBatch ? (
                        <Badge variant="occupied">Preparación</Badge>
                      ) : null}
                      {isNeg ? (
                        <StatusPill variant="danger">Negativo</StatusPill>
                      ) : item.isLowStock ? (
                        <StatusPill variant="warning">Por acabarse</StatusPill>
                      ) : (
                        <StatusPill variant="available">Óptimo</StatusPill>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-2.5">
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Disponible</div>
                      <div
                        className={
                          isNeg
                            ? "tabular-nums text-sm font-semibold text-[var(--status-danger)]"
                            : "tabular-nums text-sm font-semibold text-[var(--ink-primary)]"
                        }
                      >
                        {formatQty(displayQty, 2)} {item.stockUomSymbol}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Costo promedio</div>
                      <div className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                        {formatAvcoUnitCost(item.avgUnitCostCents, item.avgCostSubCents)}/{item.stockUomSymbol}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Valor</div>
                      <div className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                        {formatCentsToMxn(displayValuationCents)}
                      </div>
                    </div>
                  </div>

                  {zoneFilter === "all" && item.balances.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {item.balances.map((b) => (
                        <Badge key={b.zoneId} variant="neutral">
                          {b.zoneName}: {formatQty(b.quantity, 2)} {item.stockUomSymbol}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  {rule ? (
                    <div className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                      {item.isLowStock ? (
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-[var(--status-warning)]"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="tabular-nums">
                        Mín: {formatQty(rule.minQty, 2)} · Máx: {formatQty(rule.maxQty, 2)}{" "}
                        {item.stockUomSymbol}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1 border-t border-[var(--border-subtle)] pt-2.5">
                  <Button
                    type="button"
                    size="sm"
                    className="px-2.5"
                    variant="ghost"
                    shape="control"
                    onClick={() => onOpenKardex(item)}
                  >
                    <History className="h-4 w-4" aria-hidden="true" />
                    <span>Movimientos</span>
                  </Button>
                  {canOperateFloor ? (
                    <Button
                      type="button"
                      size="sm"
                      className="px-2.5"
                      variant="ghost"
                      shape="control"
                      onClick={() => onQuickWaste(item)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                      <span>Merma</span>
                    </Button>
                  ) : null}
                  {canManageInventory ? (
                    <Button
                      type="button"
                      size="sm"
                      className="px-2.5"
                      variant="glass"
                      shape="control"
                      onClick={() => onOpenEditItem(item)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Editar</span>
                    </Button>
                  ) : null}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
