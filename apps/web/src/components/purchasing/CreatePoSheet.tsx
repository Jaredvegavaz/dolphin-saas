"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  addCents,
  applyBasisPoints,
  formatCentsToMxn,
  multiplyCentsByQty,
} from "@dolphin/domain";
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Textarea,
  toast,
} from "@dolphin/ui";
import { createPurchaseOrderAction } from "@/actions/purchasing-orders";
import {
  formatCentsToInput,
  parsePesosToCents,
  parsePositiveQtyString,
} from "@/schemas/purchasing";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { CreatePoLineRow, type DraftPoLine } from "./CreatePoLineRow";
import type {
  PurchasingItemOptionDto,
  PurchasingUomDto,
  SupplierDto,
} from "./types";

interface CreatePoSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suppliers: SupplierDto[];
  items: PurchasingItemOptionDto[];
  uoms: PurchasingUomDto[];
}

function defaultExpectedDateStr(leadDays: number): string {
  const date = new Date(Date.now() + Math.max(1, leadDays) * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function CreatePoSheet({
  open,
  onOpenChange,
  suppliers,
  items,
  uoms,
}: CreatePoSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive),
    [suppliers],
  );

  const initialSupplier = activeSuppliers[0];
  const initialItem = items[0];

  const [supplierId, setSupplierId] = useState(initialSupplier?.id ?? "");
  const [vendorRef, setVendorRef] = useState("");
  const [expectedDate, setExpectedDate] = useState(() =>
    defaultExpectedDateStr(initialSupplier?.leadDays ?? 1),
  );
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPoLine[]>(() => {
    if (!initialItem) return [];
    const priceEntry = initialSupplier?.priceEntries.find(
      (pe) => pe.itemId === initialItem.id,
    );
    const priceCents =
      priceEntry?.unitPriceCents ?? initialItem.lastCostCents ?? 0;
    return [
      {
        key: "line-1",
        itemId: initialItem.id,
        purchaseUomId:
          priceEntry?.purchaseUomId ?? initialItem.purchaseUom.id,
        orderedQty: "1",
        unitPricePesos: formatCentsToInput(priceCents),
        taxRateBps: 0,
      },
    ];
  });

  const selectedSupplier = activeSuppliers.find((s) => s.id === supplierId);

  const handleSupplierChange = (nextId: string) => {
    setSupplierId(nextId);
    const sup = activeSuppliers.find((s) => s.id === nextId);
    if (sup) {
      setExpectedDate(defaultExpectedDateStr(sup.leadDays));
      setLines((prev) =>
        prev.map((line) => {
          const matchedPrice = sup.priceEntries.find(
            (pe) => pe.itemId === line.itemId,
          );
          if (!matchedPrice) return line;
          return {
            ...line,
            purchaseUomId: matchedPrice.purchaseUomId,
            unitPricePesos: formatCentsToInput(matchedPrice.unitPriceCents),
          };
        }),
      );
    }
  };

  const handleItemChange = (lineKey: string, nextItemId: string) => {
    const item = items.find((i) => i.id === nextItemId);
    if (!item) return;
    const priceEntry = selectedSupplier?.priceEntries.find(
      (pe) => pe.itemId === nextItemId,
    );
    const fallbackCents = priceEntry?.unitPriceCents ?? item.lastCostCents ?? 0;
    setLines((prev) =>
      prev.map((l) =>
        l.key === lineKey
          ? {
              ...l,
              itemId: nextItemId,
              purchaseUomId: priceEntry?.purchaseUomId ?? item.purchaseUom.id,
              unitPricePesos: formatCentsToInput(fallbackCents),
            }
          : l,
      ),
    );
  };

  const patchLine = (lineKey: string, patch: Partial<DraftPoLine>) => {
    setLines((prev) =>
      prev.map((l) => (l.key === lineKey ? { ...l, ...patch } : l)),
    );
  };

  const addLine = () => {
    if (!initialItem) return;
    const priceEntry = selectedSupplier?.priceEntries.find(
      (pe) => pe.itemId === initialItem.id,
    );
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        itemId: initialItem.id,
        purchaseUomId: priceEntry?.purchaseUomId ?? initialItem.purchaseUom.id,
        orderedQty: "1",
        unitPricePesos: formatCentsToInput(
          priceEntry?.unitPriceCents ?? initialItem.lastCostCents ?? 0,
        ),
        taxRateBps: prev[0]?.taxRateBps ?? 0,
      },
    ]);
  };

  // One rate for the whole order: what a supplier charges rarely changes from line to line.
  const taxValue = String(lines[0]?.taxRateBps ?? 0);
  const handleTaxChange = (value: string) => {
    setLines((prev) => prev.map((l) => ({ ...l, taxRateBps: Number(value) })));
  };

  const totals = useMemo(() => {
    let subtotalCents = 0;
    let taxCents = 0;
    for (const line of lines) {
      const qty = parsePositiveQtyString(line.orderedQty);
      const unitCents = parsePesosToCents(line.unitPricePesos);
      if (!qty || unitCents === null) continue;
      const sub = multiplyCentsByQty(unitCents, qty);
      const tax = applyBasisPoints(sub, line.taxRateBps);
      subtotalCents = addCents(subtotalCents, sub);
      taxCents = addCents(taxCents, tax);
    }
    return {
      subtotalCents,
      taxCents,
      totalCents: addCents(subtotalCents, taxCents),
    };
  }, [lines]);

  const handleSubmit = () => {
    if (!supplierId) {
      toast.error("Elige un proveedor");
      return;
    }
    const parsedLines: Array<{
      itemId: string;
      purchaseUomId: string;
      orderedQty: string;
      unitPriceCents: number;
      taxRateBps: number;
    }> = [];

    for (const line of lines) {
      const qty = parsePositiveQtyString(line.orderedQty);
      const unitPriceCents = parsePesosToCents(line.unitPricePesos);
      if (!qty) {
        toast.error("Escribe cuánto vas a pedir de cada insumo");
        return;
      }
      if (unitPriceCents === null) {
        toast.error("Revisa los precios");
        return;
      }
      parsedLines.push({
        itemId: line.itemId,
        purchaseUomId: line.purchaseUomId,
        orderedQty: qty,
        unitPriceCents,
        taxRateBps: line.taxRateBps,
      });
    }

    startTransition(async () => {
      const res = await createPurchaseOrderAction({
        supplierId,
        expectedAt: expectedDate ? `${expectedDate}T12:00:00` : null,
        vendorRef: vendorRef || null,
        notes: notes || null,
        lines: parsedLines,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Pedido guardado. Mándaselo a tu proveedor cuando esté listo.");
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-2xl">
        <SheetHeader>
          <SheetTitle>Nuevo pedido</SheetTitle>
          <SheetDescription>Qué le vas a pedir y a quién.</SheetDescription>
        </SheetHeader>

        <div className="mt-5 flex flex-col gap-4">
          <FormField label="Proveedor" htmlFor="po-supplier" required>
            <Select value={supplierId} onValueChange={handleSupplierChange}>
              <SelectTrigger id="po-supplier">
                <SelectValue placeholder="Elige un proveedor" />
              </SelectTrigger>
              <SelectContent>
                {activeSuppliers.map((sup) => (
                  <SelectItem key={sup.id} value={sup.id}>
                    {sup.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <ul className="flex flex-col divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {lines.map((line) => (
              <CreatePoLineRow
                key={line.key}
                line={line}
                canRemove={lines.length > 1}
                items={items}
                uoms={uoms}
                onItemChange={handleItemChange}
                onPatchLine={patchLine}
                onRemoveLine={(key) => setLines((prev) => prev.filter((l) => l.key !== key))}
              />
            ))}
          </ul>
          <Button
            type="button"
            variant="ghost"
            className="-mt-2 -ml-3 self-start"
            onClick={addLine}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Agregar otro insumo</span>
          </Button>

          <MoreOptions hint="Fecha de entrega, IVA y notas">
            <FormField label="¿Cuándo debe llegar?" htmlFor="po-expected">
              <Input
                id="po-expected"
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
              />
            </FormField>
            <FormField label="IVA de este pedido" htmlFor="po-tax">
              <Select value={taxValue} onValueChange={handleTaxChange}>
                <SelectTrigger id="po-tax">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Sin IVA</SelectItem>
                  <SelectItem value="1600">16%</SelectItem>
                  <SelectItem value="800">8%</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Número de cotización" htmlFor="po-ref">
              <Input id="po-ref" value={vendorRef} onChange={(e) => setVendorRef(e.target.value)} />
            </FormField>
            <FormField label="Notas" htmlFor="po-notes">
              <Textarea
                id="po-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Entregar por la puerta de atrás"
                rows={2}
              />
            </FormField>
          </MoreOptions>

          <p className="tabular-nums flex justify-between text-lg font-semibold text-[var(--ink-primary)]">
            <span>Total</span>
            <span>{formatCentsToMxn(totals.totalCents)}</span>
          </p>
          {totals.taxCents > 0 ? (
            <p className="tabular-nums -mt-3 text-right text-sm text-[var(--ink-secondary)]">
              Incluye {formatCentsToMxn(totals.taxCents)} de IVA
            </p>
          ) : null}
        </div>

        <SheetFooter className="mt-6">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" loading={isPending} onClick={handleSubmit}>
            Guardar pedido
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
