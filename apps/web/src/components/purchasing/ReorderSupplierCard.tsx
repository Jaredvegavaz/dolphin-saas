"use client";

import { Minus, Plus, ShoppingBag } from "lucide-react";
import { formatCentsToMxn, type ReorderUrgency } from "@dolphin/domain";
import {
  Badge,
  Button,
  Checkbox,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusPill,
} from "@dolphin/ui";
import {
  formatQty,
  type ReorderSuggestionDto,
  type ReorderSupplierGroupDto,
  type SupplierDto,
} from "./types";

const URGENCY_BADGE_MAP: Record<
  ReorderUrgency,
  { variant: "danger" | "warning" | "occupied"; label: string }
> = {
  STOCKOUT: { variant: "danger", label: "Sin existencias" },
  BELOW_MIN: { variant: "warning", label: "Por acabarse" },
  LEAD_RISK: { variant: "occupied", label: "Riesgo por entrega" },
};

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
  isPending: boolean;
  resolveItemDraft: (item: ReorderSuggestionDto) => ReorderDraftItem;
  onToggleGroup: (group: ReorderSupplierGroupDto, checked: boolean) => void;
  onToggleItem: (itemId: string, checked: boolean) => void;
  onSupplierChange: (itemId: string, supplierId: string) => void;
  onQtyChange: (itemId: string, qty: string) => void;
  onStepQty: (item: ReorderSuggestionDto, delta: number) => void;
  onGenerateGroup: (
    payloadItems: Array<{
      itemId: string;
      supplierId: string;
      purchaseUomId: string;
      qty: string;
      unitPriceCents: number;
    }>,
  ) => void;
}

export function ReorderSupplierCard({
  group,
  activeSuppliers,
  selectedIds,
  canManagePurchasing,
  isPending,
  resolveItemDraft,
  onToggleGroup,
  onToggleItem,
  onSupplierChange,
  onQtyChange,
  onStepQty,
  onGenerateGroup,
}: ReorderSupplierCardProps) {
  const allGroupSelected = group.items.every((i) => selectedIds.has(i.itemId));
  const groupPayload = group.items
    .filter((i) => selectedIds.has(i.itemId))
    .map((i) => ({ item: i, draft: resolveItemDraft(i) }))
    .filter(
      (entry) =>
        entry.draft.chosenSupplierId.length > 0 &&
        entry.draft.parsedQty !== null,
    );
  const groupSelectedCents = groupPayload.reduce(
    (sum, entry) => sum + entry.draft.lineCents,
    0,
  );

  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={allGroupSelected}
            onCheckedChange={(checked) => onToggleGroup(group, Boolean(checked))}
            aria-label={`Seleccionar todos los insumos de ${group.supplierName}`}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                {group.supplierName}
              </h2>
              <Badge variant="neutral" size="sm">
                {group.items.length} insumos
              </Badge>
              {!group.isUnassigned ? (
                <Badge variant="occupied" size="sm">
                  Entrega {group.leadDays}d · Crédito {group.paymentDays}d
                </Badge>
              ) : null}
            </div>
            {group.phone || group.email ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                {[group.phone, group.email].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(groupSelectedCents)}
          </span>
          {canManagePurchasing && !group.isUnassigned ? (
            <Button
              variant="brand"
              size="sm"
              loading={isPending}
              disabled={groupPayload.length === 0}
              onClick={() =>
                onGenerateGroup(
                  groupPayload.map((entry) => ({
                    itemId: entry.item.itemId,
                    supplierId: entry.draft.chosenSupplierId,
                    purchaseUomId: entry.item.purchaseUomId,
                    qty: entry.draft.parsedQty!,
                    unitPriceCents: entry.draft.unitPriceCents,
                  })),
                )
              }
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Generar borrador ({groupPayload.length})</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {group.items.map((item) => {
          const isChecked = selectedIds.has(item.itemId);
          const draft = resolveItemDraft(item);
          const badgeInfo = URGENCY_BADGE_MAP[item.urgency];

          return (
            <div
              key={item.itemId}
              className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] p-3.5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="pt-1">
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={(checked) =>
                      onToggleItem(item.itemId, Boolean(checked))
                    }
                    aria-label={`Seleccionar ${item.itemName}`}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[var(--ink-primary)]">
                      {item.itemName}
                    </span>
                    {item.sku ? (
                      <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                        {item.sku}
                      </span>
                    ) : null}
                    <StatusPill variant={badgeInfo.variant} size="sm">
                      {badgeInfo.label}
                    </StatusPill>
                  </div>

                  <div className="tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-secondary)]">
                    <span>
                      Existencia:{" "}
                      <strong className="text-[var(--ink-primary)]">
                        {formatQty(item.onHandQty, item.stockUomSymbol)}
                      </strong>
                    </span>
                    {item.incomingQty > 0 ? (
                      <span>
                        En tránsito:{" "}
                        {formatQty(item.incomingQty, item.stockUomSymbol)}
                      </span>
                    ) : null}
                    <span>
                      Mín: {formatQty(item.minQty, item.stockUomSymbol)}
                    </span>
                    <span>
                      Máx: {formatQty(item.maxQty, item.stockUomSymbol)}
                    </span>
                    {item.daysOfStockRemaining !== null ? (
                      <span>Cobertura: {item.daysOfStockRemaining} d</span>
                    ) : null}
                    {item.zoneNames.length > 0 ? (
                      <span className="text-[var(--ink-muted)]">
                        {item.zoneNames.join(", ")}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                <div className="w-48">
                  <Select
                    value={draft.chosenSupplierId}
                    onValueChange={(val) => onSupplierChange(item.itemId, val)}
                    disabled={!canManagePurchasing}
                  >
                    <SelectTrigger
                      aria-label={`Proveedor para ${item.itemName}`}
                    >
                      <SelectValue placeholder="Elegir proveedor" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSuppliers.map((sup) => (
                        <SelectItem key={sup.id} value={sup.id}>
                          {sup.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1">
                  <button
                    type="button"
                    onClick={() => onStepQty(item, -1)}
                    disabled={!canManagePurchasing}
                    aria-label={`Disminuir cantidad de ${item.itemName}`}
                    className="spatial-focus-ring inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-primary)] spatial-hover-surface disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <Input
                    type="text"
                    inputMode="decimal"
                    tabularNums
                    value={draft.rawQty}
                    disabled={!canManagePurchasing}
                    onChange={(e) => onQtyChange(item.itemId, e.target.value)}
                    aria-label={`Cantidad a comprar para ${item.itemName}`}
                    className="min-h-9 w-20 border-0 bg-transparent px-1 text-center font-semibold shadow-none"
                  />
                  <button
                    type="button"
                    onClick={() => onStepQty(item, 1)}
                    disabled={!canManagePurchasing}
                    aria-label={`Aumentar cantidad de ${item.itemName}`}
                    className="spatial-focus-ring inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-primary)] spatial-hover-surface disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <span className="min-w-12 text-xs font-medium text-[var(--ink-secondary)]">
                  {item.purchaseUomSymbol}
                </span>

                <div className="min-w-28 text-right">
                  <p className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                    {formatCentsToMxn(draft.lineCents)}
                  </p>
                  <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                    {formatCentsToMxn(draft.unitPriceCents)} /{" "}
                    {item.purchaseUomSymbol}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </GlassPanel>
  );
}
