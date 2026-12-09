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
  GlassPanel,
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
        taxRateBps: 0,
      },
    ]);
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
      toast.error("Selecciona un proveedor");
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
        toast.error("Revisa las cantidades ingresadas (deben ser > 0)");
        return;
      }
      if (unitPriceCents === null) {
        toast.error("Revisa los precios unitarios ingresados");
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
      toast.success(`Orden ${res.data.orderNumber} creada en borrador`);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-2xl">
        <SheetHeader>
          <SheetTitle>Nueva orden de compra</SheetTitle>
          <SheetDescription>
            Crea un pedido manual en borrador. Al confirmarlo con el proveedor
            se sumará al tránsito de sucursal.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Proveedor" required>
              <div>
                <Select value={supplierId} onValueChange={handleSupplierChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar proveedor" />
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
            </FormField>

            <FormField label="Entrega esperada">
              <Input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="Referencia / Cotización de proveedor">
            <Input
              value={vendorRef}
              onChange={(e) => setVendorRef(e.target.value)}
              placeholder="Ej. COT-8841"
            />
          </FormField>

          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-semibold text-[var(--ink-primary)]">
              Insumos ({lines.length})
            </span>
            <Button variant="glass" size="sm" onClick={addLine}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Agregar línea</span>
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            {lines.map((line) => (
              <CreatePoLineRow
                key={line.key}
                line={line}
                canRemove={lines.length > 1}
                items={items}
                uoms={uoms}
                onItemChange={handleItemChange}
                onPatchLine={patchLine}
                onRemoveLine={(key) =>
                  setLines((prev) => prev.filter((l) => l.key !== key))
                }
              />
            ))}
          </div>

          <FormField label="Observaciones">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Horario de descarga en puerta de cocina..."
              rows={2}
            />
          </FormField>

          <GlassPanel
            plane={1}
            radius="card"
            className="flex flex-col gap-1.5 p-3.5"
          >
            <div className="tabular-nums flex justify-between text-xs text-[var(--ink-secondary)]">
              <span>Subtotal</span>
              <span>{formatCentsToMxn(totals.subtotalCents)}</span>
            </div>
            <div className="tabular-nums flex justify-between text-xs text-[var(--ink-secondary)]">
              <span>Impuestos</span>
              <span>{formatCentsToMxn(totals.taxCents)}</span>
            </div>
            <div className="tabular-nums flex justify-between text-base font-semibold text-[var(--ink-primary)]">
              <span>Total estimado</span>
              <span>{formatCentsToMxn(totals.totalCents)}</span>
            </div>
          </GlassPanel>
        </div>

        <SheetFooter className="mt-6">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="primary" loading={isPending} onClick={handleSubmit}>
            Guardar orden borrador
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
