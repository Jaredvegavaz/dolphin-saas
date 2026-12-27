"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import { Button, EmptyState, toast } from "@dolphin/ui";
import { generateReorderPosAction } from "@/actions/purchasing-orders";
import { esMxMessages } from "@/lib/i18n";
import { parsePositiveQtyString } from "@/schemas/purchasing";
import {
  ReorderSupplierCard,
  type ReorderDraftItem,
} from "./ReorderSupplierCard";
import type {
  ReorderSuggestionDto,
  ReorderSupplierGroupDto,
  SupplierDto,
} from "./types";

interface ReorderTabProps {
  groups: ReorderSupplierGroupDto[];
  suppliers: SupplierDto[];
  canManagePurchasing: boolean;
  onGeneratedOrders: () => void;
}

export function ReorderTab({
  groups,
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

  const stepQty = (item: ReorderSuggestionDto, delta: number) => {
    const current = Number(
      qtyOverrides[item.itemId] ?? item.suggestedPurchaseQty,
    );
    const base = Number.isFinite(current) ? current : item.suggestedPurchaseQty;
    const next = Math.max(1, Math.round((base + delta) * 1000) / 1000);
    setQtyOverrides((prev) => ({ ...prev, [item.itemId]: String(next) }));
  };

  // One order per supplier.
  const supplierCount = Math.max(
    1,
    new Set(selectedPayload.list.map((line) => line.supplierId)).size,
  );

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
      toast.error("Marca al menos un insumo");
      return;
    }
    startTransition(async () => {
      const res = await generateReorderPosAction({ items: payloadItems });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.createdOrders.length === 1
          ? "Pedido creado. Ábrelo para enviarlo a tu proveedor."
          : `${res.data.createdOrders.length} pedidos creados. Ábrelos para enviarlos.`,
      );
      router.refresh();
      onGeneratedOrders();
    });
  };

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="h-6 w-6" aria-hidden="true" />}
        title={esMxMessages.purchasing.reorder.allGood}
        description="Cuando un insumo llegue a su mínimo, aparece aquí con la cantidad sugerida."
      />
    );
  }

  const problem =
    selectedPayload.missingSupplierCount > 0
      ? "Elige a quién comprarle lo que marcaste."
      : selectedPayload.invalidQtyCount > 0
        ? "Revisa las cantidades marcadas."
        : null;

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <ReorderSupplierCard
          key={group.supplierId}
          group={group}
          activeSuppliers={activeSuppliers}
          selectedIds={selectedIds}
          canManagePurchasing={canManagePurchasing}
          resolveItemDraft={resolveItemDraft}
          onToggleItem={toggleItem}
          onSupplierChange={(itemId, supplierId) => {
            setSupplierOverrides((prev) => ({ ...prev, [itemId]: supplierId }));
            toggleItem(itemId, true);
          }}
          onQtyChange={(itemId, qty) => setQtyOverrides((prev) => ({ ...prev, [itemId]: qty }))}
          onStepQty={stepQty}
        />
      ))}

      {canManagePurchasing ? (
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-subtle)] bg-[var(--glass-plane-2)] py-3">
          {problem ? (
            <p role="status" className="mr-auto text-sm text-[var(--status-warning)]">
              {problem}
            </p>
          ) : null}
          <Button
            type="button"
            variant="primary"
            loading={isPending}
            disabled={selectedPayload.list.length === 0 || problem !== null}
            onClick={() => submitDraftPos(selectedPayload.list)}
          >
            {supplierCount === 1 ? "Crear pedido" : `Crear ${supplierCount} pedidos`} por{" "}
            {formatCentsToMxn(selectedPayload.totalCents)}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
