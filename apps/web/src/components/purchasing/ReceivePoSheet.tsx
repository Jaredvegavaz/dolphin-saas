"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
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
  SheetHeader,
  SheetTitle,
  toast,
} from "@dolphin/ui";
import { postGoodsReceiptAction } from "@/actions/purchasing-receiving";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import {
  formatCentsToInput,
  parseNonNegativeQtyString,
  parsePesosToCents,
} from "@/schemas/purchasing";
import { describeQuantity } from "@/lib/quantities";
import { useActionTransition } from "@/lib/use-action-transition";
import {
  type PurchaseOrderDto,
  type PurchasingZoneDto,
} from "./types";

interface LineReceiveState {
  receivedQty: string;
  unitCostPesos: string;
}

interface ReceivePoSheetProps {
  order: PurchaseOrderDto | null;
  internalZones: PurchasingZoneDto[];
  onClose: () => void;
}

export function ReceivePoSheet({
  order,
  internalZones,
  onClose,
}: ReceivePoSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();

  const defaultZoneId = useMemo(
    () =>
      internalZones.find((z) => z.isDefaultStock)?.id ??
      internalZones[0]?.id ??
      "",
    [internalZones],
  );

  const [destZoneId, setDestZoneId] = useState(defaultZoneId);
  const [deliveryNoteRef, setDeliveryNoteRef] = useState("");
  const [closePartial, setClosePartial] = useState(false);
  const [lineInputs, setLineInputs] = useState<
    Record<string, LineReceiveState>
  >(() => {
    const map: Record<string, LineReceiveState> = {};
    if (!order) return map;
    for (const line of order.lines) {
      map[line.id] = {
        receivedQty: line.remainingQty > 0 ? String(line.remainingQty) : "0",
        unitCostPesos: formatCentsToInput(line.unitPriceCents),
      };
    }
    return map;
  });

  if (!order) return null;

  const effectiveZoneId = destZoneId || defaultZoneId;

  const updateLine = (lineId: string, patch: Partial<LineReceiveState>) => {
    setLineInputs((prev) => ({
      ...prev,
      [lineId]: {
        receivedQty: prev[lineId]?.receivedQty ?? "0",
        unitCostPesos: prev[lineId]?.unitCostPesos ?? "0.00",
        ...patch,
      },
    }));
  };

  const totalReceivingCents = order.lines.reduce((acc, line) => {
    const state = lineInputs[line.id];
    const qty = state ? parseNonNegativeQtyString(state.receivedQty) : null;
    const cents = state ? parsePesosToCents(state.unitCostPesos) : null;
    if (!qty || cents === null) return acc;
    return (
      acc +
      toDecimal(cents)
        .mul(qty)
        .toDecimalPlaces(0)
        .toNumber()
    );
  }, 0);

  const handleConfirm = () => {
    if (!effectiveZoneId) {
      toast.error("Elige dónde se guarda");
      return;
    }

    const linesPayload: Array<{
      purchaseOrderLineId: string;
      receivedQty: string;
      unitCostCents: number;
    }> = [];

    for (const line of order.lines) {
      const state = lineInputs[line.id] ?? {
        receivedQty: "0",
        unitCostPesos: formatCentsToInput(line.unitPriceCents),
      };
      const qty = parseNonNegativeQtyString(state.receivedQty);
      const unitCostCents = parsePesosToCents(state.unitCostPesos);
      if (qty === null) {
        toast.error(`Cantidad recibida inválida en ${line.itemName}`);
        return;
      }
      if (unitCostCents === null) {
        toast.error(`Costo real inválido en ${line.itemName}`);
        return;
      }
      linesPayload.push({
        purchaseOrderLineId: line.id,
        receivedQty: qty,
        unitCostCents,
      });
    }

    startTransition(async () => {
      const res = await postGoodsReceiptAction({
        purchaseOrderId: order.id,
        destZoneId: effectiveZoneId,
        deliveryNoteRef: deliveryNoteRef || null,
        closePartial,
        lines: linesPayload,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${esMxMessages.purchasing.receiving.success} (${res.data.receiptNumber})`,
      );
      onClose();
      router.refresh();
    });
  };

  const someMissing = order.lines.some((line) => {
    const received = Number(lineInputs[line.id]?.receivedQty ?? line.remainingQty);
    return Number.isFinite(received) && received < line.remainingQty;
  });

  return (
    <Sheet open={Boolean(order)} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="max-w-xl">
        <SheetHeader>
          <SheetTitle>¿Qué llegó de {order.supplierName}?</SheetTitle>
          <SheetDescription>
            Ya pusimos lo que pediste. Cambia solo lo que llegó distinto.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-col gap-5">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {order.lines.map((line) => {
              const state = lineInputs[line.id] ?? {
                receivedQty: String(line.remainingQty),
                unitCostPesos: formatCentsToInput(line.unitPriceCents),
              };
              return (
                <li key={line.id} className="flex flex-col gap-2 py-3">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {line.itemName}
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label={`Llegó (${line.purchaseUomSymbol})`}>
                      <Input
                        inputMode="decimal"
                        tabularNums
                        value={state.receivedQty}
                        onChange={(e) => updateLine(line.id, { receivedQty: e.target.value })}
                      />
                    </FormField>
                    <FormField label={`Precio por ${line.purchaseUomSymbol}`}>
                      <Input
                        inputMode="decimal"
                        tabularNums
                        value={state.unitCostPesos}
                        onChange={(e) => updateLine(line.id, { unitCostPesos: e.target.value })}
                      />
                    </FormField>
                  </div>
                  <span className="tabular-nums text-sm text-[var(--ink-secondary)]">
                    Pediste {describeQuantity(line.orderedQty, line.purchaseUomSymbol)}
                    {line.receivedQty > 0
                      ? `, ya habían llegado ${describeQuantity(line.receivedQty, line.purchaseUomSymbol)}`
                      : ""}
                  </span>
                </li>
              );
            })}
          </ul>

          {someMissing ? (
            <SettingRow
              label="Seguir esperando lo que falta"
              description={
                closePartial
                  ? esMxMessages.purchasing.receiving.closePartialHint
                  : esMxMessages.purchasing.receiving.backorderHint
              }
              checked={!closePartial}
              onCheckedChange={(waiting) => setClosePartial(!waiting)}
            />
          ) : null}

          {internalZones.length > 1 ? (
            <FormField label="Se guarda en" required>
              <Select value={effectiveZoneId} onValueChange={setDestZoneId}>
                <SelectTrigger>
                  <SelectValue placeholder="Elige dónde" />
                </SelectTrigger>
                <SelectContent>
                  {internalZones.map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : null}

          <FormField label={`${esMxMessages.purchasing.receiving.invoiceRef} (opcional)`}>
            <Input
              value={deliveryNoteRef}
              onChange={(e) => setDeliveryNoteRef(e.target.value)}
              placeholder="Ej. Factura B-91"
            />
          </FormField>

          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={isPending}
            onClick={handleConfirm}
          >
            Guardar en inventario, {formatCentsToMxn(totalReceivingCents)}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
