"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PackageCheck, Warehouse } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Badge,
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
  Switch,
  toast,
} from "@dolphin/ui";
import { postGoodsReceiptAction } from "@/actions/purchasing-receiving";
import { esMxMessages } from "@/lib/i18n";
import {
  formatCentsToInput,
  parseNonNegativeQtyString,
  parsePesosToCents,
} from "@/schemas/purchasing";
import {
  formatQty,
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
  const [isPending, startTransition] = useTransition();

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
      toast.error("Selecciona la zona destino de almacén");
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

  return (
    <Sheet open={Boolean(order)} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full max-w-2xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <PackageCheck
              className="h-5 w-5 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
            <span>
              {esMxMessages.purchasing.receiving.title} · {order.orderNumber}
            </span>
          </SheetTitle>
          <SheetDescription>
            {order.supplierName} —{" "}
            {esMxMessages.purchasing.receiving.subtitle}.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={esMxMessages.purchasing.receiving.targetZone} required>
              <div>
                <Select value={effectiveZoneId} onValueChange={setDestZoneId}>
                  <SelectTrigger>
                    <Warehouse className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                    <SelectValue placeholder="Zona destino" />
                  </SelectTrigger>
                  <SelectContent>
                    {internalZones.map((zone) => (
                      <SelectItem key={zone.id} value={zone.id}>
                        {zone.name}
                        {zone.isDefaultStock ? " (Principal)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </FormField>

            <FormField label={esMxMessages.purchasing.receiving.invoiceRef}>
              <Input
                value={deliveryNoteRef}
                onChange={(e) => setDeliveryNoteRef(e.target.value)}
                placeholder="Ej. REM-4420 / Factura B-91"
              />
            </FormField>
          </div>

          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center justify-between gap-4 p-3.5"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                {closePartial
                  ? esMxMessages.purchasing.receiving.closePartial
                  : `Dejar pendiente (${esMxMessages.purchasing.receiving.backorder})`}
              </span>
              <span className="text-xs text-[var(--ink-secondary)]">
                {closePartial
                  ? esMxMessages.purchasing.receiving.closePartialHint
                  : esMxMessages.purchasing.receiving.backorderHint}
              </span>
            </div>
            <Switch
              checked={closePartial}
              onCheckedChange={setClosePartial}
              aria-label="Cerrar orden parcial al recibir"
            />
          </GlassPanel>

          <div className="flex flex-col gap-3">
            {order.lines.map((line) => {
              const state = lineInputs[line.id] ?? {
                receivedQty: String(line.remainingQty),
                unitCostPesos: formatCentsToInput(line.unitPriceCents),
              };
              const recNum = Number(state.receivedQty);
              const isShort =
                Number.isFinite(recNum) &&
                recNum < line.remainingQty &&
                line.remainingQty > 0;

              return (
                <GlassPanel
                  key={line.id}
                  plane={1}
                  radius="card"
                  className="flex flex-col gap-3 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-[var(--ink-primary)]">
                        {line.itemName}
                      </p>
                      <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                        Pedido:{" "}
                        {formatQty(line.orderedQty, line.purchaseUomSymbol)} ·{" "}
                        Previo:{" "}
                        {formatQty(line.receivedQty, line.purchaseUomSymbol)} ·{" "}
                        Pendiente:{" "}
                        <strong className="text-[var(--ink-primary)]">
                          {formatQty(line.remainingQty, line.purchaseUomSymbol)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isShort ? (
                        <Badge variant="warning" size="sm">
                          Faltante
                        </Badge>
                      ) : null}
                      <Button
                        variant="glass"
                        size="sm"
                        onClick={() =>
                          updateLine(line.id, {
                            receivedQty: String(line.remainingQty),
                          })
                        }
                      >
                        Todo
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          updateLine(line.id, { receivedQty: "0" })
                        }
                      >
                        0
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField
                      label={`${esMxMessages.purchasing.receiving.receivedNow} (${line.purchaseUomSymbol})`}
                    >
                      <Input
                        type="text"
                        inputMode="decimal"
                        tabularNums
                        value={state.receivedQty}
                        onChange={(e) =>
                          updateLine(line.id, { receivedQty: e.target.value })
                        }
                      />
                    </FormField>

                    <FormField
                      label={`${esMxMessages.purchasing.receiving.unitPrice} ($ MXN / ${line.purchaseUomSymbol})`}
                    >
                      <Input
                        type="text"
                        inputMode="decimal"
                        tabularNums
                        value={state.unitCostPesos}
                        onChange={(e) =>
                          updateLine(line.id, {
                            unitCostPesos: e.target.value,
                          })
                        }
                      />
                    </FormField>
                  </div>
                </GlassPanel>
              );
            })}
          </div>

          <GlassPanel
            plane={1}
            radius="card"
            className="tabular-nums flex items-center justify-between p-3.5"
          >
            <span className="text-sm text-[var(--ink-secondary)]">
              Valor total de entrada a inventario (AVCO)
            </span>
            <span className="text-lg font-semibold text-[var(--ink-primary)]">
              {formatCentsToMxn(totalReceivingCents)}
            </span>
          </GlassPanel>
        </div>

        <SheetFooter className="mt-6">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={isPending}
            onClick={handleConfirm}
          >
            {esMxMessages.purchasing.receiving.confirmReceipt}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
