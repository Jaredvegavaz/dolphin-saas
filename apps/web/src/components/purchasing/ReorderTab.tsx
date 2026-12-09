"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  toast,
} from "@dolphin/ui";
import { generateReorderPosAction } from "@/actions/purchasing-orders";
import { esMxMessages } from "@/lib/i18n";
import { parsePositiveQtyString } from "@/schemas/purchasing";
import {
  ReorderSupplierCard,
  type ReorderDraftItem,
} from "./ReorderSupplierCard";
import type {
  ReorderSuggestionDto,
  ReorderSummaryDto,
  ReorderSupplierGroupDto,
  SupplierDto,
} from "./types";

interface ReorderTabProps {
  groups: ReorderSupplierGroupDto[];
  summary: ReorderSummaryDto;
  suppliers: SupplierDto[];
  canManagePurchasing: boolean;
  onGeneratedOrders: () => void;
}

export function ReorderTab({
  groups,
  summary,
  suppliers,
  canManagePurchasing,
  onGeneratedOrders,
}: ReorderTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const allItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive),
    [suppliers],
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const item of allItems) {
      if (item.preferredSupplierId) {
        initial.add(item.itemId);
      }
    }
    return initial;
  });

  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>(
    () => {
      const map: Record<string, string> = {};
      for (const item of allItems) {
        map[item.itemId] = String(item.suggestedPurchaseQty);
      }
      return map;
    },
  );

  const [supplierOverrides, setSupplierOverrides] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const item of allItems) {
      if (item.preferredSupplierId) {
        map[item.itemId] = item.preferredSupplierId;
      }
    }
    return map;
  });

  const resolveItemDraft = useCallback(
    (item: ReorderSuggestionDto): ReorderDraftItem => {
      const chosenSupplierId =
        supplierOverrides[item.itemId] ?? item.preferredSupplierId ?? "";
      const chosenSupplier = activeSuppliers.find(
        (s) => s.id === chosenSupplierId,
      );
      const matchingPrice = chosenSupplier?.priceEntries.find(
        (pe) =>
          pe.itemId === item.itemId && pe.purchaseUomId === item.purchaseUomId,
      );
      const unitPriceCents =
        matchingPrice?.unitPriceCents ?? item.unitPriceCents;
      const rawQty =
        qtyOverrides[item.itemId] ?? String(item.suggestedPurchaseQty);
      const parsedQty = parsePositiveQtyString(rawQty);
      const qtyNumber = parsedQty ? Number(parsedQty) : 0;
      const lineCents =
        qtyNumber > 0
          ? toDecimal(unitPriceCents)
              .mul(qtyNumber)
              .toDecimalPlaces(0)
              .toNumber()
          : 0;
      return {
        chosenSupplierId,
        unitPriceCents,
        rawQty,
        parsedQty,
        qtyNumber,
        lineCents,
      };
    },
    [activeSuppliers, qtyOverrides, supplierOverrides],
  );

  const selectedPayload = useMemo(() => {
    const list: Array<{
      itemId: string;
      supplierId: string;
      purchaseUomId: string;
      qty: string;
      unitPriceCents: number;
    }> = [];
    let missingSupplierCount = 0;
    let invalidQtyCount = 0;
    let totalCents = 0;

    for (const item of allItems) {
      if (!selectedIds.has(item.itemId)) continue;
      const draft = resolveItemDraft(item);
      if (!draft.chosenSupplierId) {
        missingSupplierCount += 1;
        continue;
      }
      if (!draft.parsedQty) {
        invalidQtyCount += 1;
        continue;
      }
      totalCents += draft.lineCents;
      list.push({
        itemId: item.itemId,
        supplierId: draft.chosenSupplierId,
        purchaseUomId: item.purchaseUomId,
        qty: draft.parsedQty,
        unitPriceCents: draft.unitPriceCents,
      });
    }
    return { list, missingSupplierCount, invalidQtyCount, totalCents };
  }, [allItems, resolveItemDraft, selectedIds]);

  const toggleItem = (itemId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  };

  const toggleGroup = (group: ReorderSupplierGroupDto, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of group.items) {
        if (checked) next.add(item.itemId);
        else next.delete(item.itemId);
      }
      return next;
    });
  };

  const stepQty = (item: ReorderSuggestionDto, delta: number) => {
    const current = Number(
      qtyOverrides[item.itemId] ?? item.suggestedPurchaseQty,
    );
    const base = Number.isFinite(current) ? current : item.suggestedPurchaseQty;
    const next = Math.max(1, Math.round((base + delta) * 1000) / 1000);
    setQtyOverrides((prev) => ({ ...prev, [item.itemId]: String(next) }));
  };

  const submitDraftPos = (
    payloadItems: Array<{
      itemId: string;
      supplierId: string;
      purchaseUomId: string;
      qty: string;
      unitPriceCents: number;
    }>,
  ) => {
    if (payloadItems.length === 0) {
      toast.error(
        "Selecciona al menos un insumo con proveedor y cantidad válidos",
      );
      return;
    }
    startTransition(async () => {
      const res = await generateReorderPosAction({ items: payloadItems });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const folios = res.data.createdOrders
        .map((o) => o.orderNumber)
        .join(", ");
      toast.success(
        `Se generaron ${res.data.createdOrders.length} órdenes borrador: ${folios}`,
      );
      router.refresh();
      onGeneratedOrders();
    });
  };

  if (groups.length === 0) {
    return (
      <GlassPanel plane={1} radius="card" className="p-4">
        <EmptyState
          icon={<CheckCircle2 className="h-7 w-7" />}
          title={esMxMessages.purchasing.reorder.allGood}
          description={`Se evaluaron ${summary.evaluatedCount} reglas de reorden activas en esta sucursal y todas tienen cobertura suficiente.`}
        />
      </GlassPanel>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-wrap items-center justify-between gap-4 p-4"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="neutral" size="md">
            {summary.evaluatedCount} insumos evaluados
          </Badge>
          {summary.countsByUrgency.STOCKOUT > 0 ? (
            <Badge variant="danger" size="md" dot>
              {summary.countsByUrgency.STOCKOUT} sin existencias
            </Badge>
          ) : null}
          {summary.countsByUrgency.BELOW_MIN > 0 ? (
            <Badge variant="warning" size="md" dot>
              {summary.countsByUrgency.BELOW_MIN} debajo del mínimo
            </Badge>
          ) : null}
          {summary.countsByUrgency.LEAD_RISK > 0 ? (
            <Badge variant="occupied" size="md" dot>
              {summary.countsByUrgency.LEAD_RISK} riesgo por entrega
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-[var(--ink-muted)]">
              Selección estimada
            </p>
            <p className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
              {formatCentsToMxn(selectedPayload.totalCents)}
            </p>
          </div>
          {canManagePurchasing ? (
            <Button
              variant="primary"
              loading={isPending}
              disabled={
                selectedPayload.list.length === 0 ||
                selectedPayload.missingSupplierCount > 0 ||
                selectedPayload.invalidQtyCount > 0
              }
              onClick={() => submitDraftPos(selectedPayload.list)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                Generar órdenes de compra borrador (
                {selectedPayload.list.length})
              </span>
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      {selectedPayload.missingSupplierCount > 0 ||
      selectedPayload.invalidQtyCount > 0 ? (
        <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-4 py-2.5 text-sm text-[var(--ink-primary)]">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-[var(--status-warning)]"
            aria-hidden="true"
          />
          <span>
            {selectedPayload.missingSupplierCount > 0
              ? `Hay ${selectedPayload.missingSupplierCount} insumo(s) seleccionados sin proveedor asignado.`
              : "Revisa las cantidades marcadas con formato inválido."}
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-4">
        {groups.map((group) => (
          <ReorderSupplierCard
            key={group.supplierId}
            group={group}
            activeSuppliers={activeSuppliers}
            selectedIds={selectedIds}
            canManagePurchasing={canManagePurchasing}
            isPending={isPending}
            resolveItemDraft={resolveItemDraft}
            onToggleGroup={toggleGroup}
            onToggleItem={toggleItem}
            onSupplierChange={(itemId, supplierId) =>
              setSupplierOverrides((prev) => ({ ...prev, [itemId]: supplierId }))
            }
            onQtyChange={(itemId, qty) =>
              setQtyOverrides((prev) => ({ ...prev, [itemId]: qty }))
            }
            onStepQty={stepQty}
            onGenerateGroup={submitDraftPos}
          />
        ))}
      </div>
    </div>
  );
}
