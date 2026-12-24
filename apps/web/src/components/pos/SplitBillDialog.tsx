"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { splitBillByItems, splitBillCustom, splitBillEqual } from "@dolphin/domain";
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  Input,
  PillBar,
  QuantityStepper,
  toast,
} from "@dolphin/ui";
import { splitBillAction } from "@/actions/pos-split";
import { getOrderTitleWithFolio } from "./order-title";
import {
  formatMxn,
  parsePesosInputToCents,
  type PosOrderDetailDto,
} from "./types";

type SplitMode = "EQUAL" | "BY_ITEMS" | "CUSTOM";

export function SplitBillDialog({
  open,
  onOpenChange,
  order,
  onOrderUpdated,
  onChargeShare,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PosOrderDetailDto;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
  onChargeShare: (amountCents: number) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<SplitMode>("EQUAL");
  const [parts, setParts] = useState(2);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customInputs, setCustomInputs] = useState<string[]>(["", ""]);
  const [submitting, setSubmitting] = useState(false);

  const alreadyPaidBill = order.payments
    .filter((p) => p.status === "DONE" && !p.isChange)
    .reduce((sum, p) => sum + (p.amountCents - p.tipCents), 0);
  const pendingBillCents = Math.max(
    0,
    order.totalCents - order.tipCents - order.roundingDiffCents - alreadyPaidBill,
  );

  const equalShares = pendingBillCents > 0 ? splitBillEqual(pendingBillCents, parts) : [];

  const topLines = order.lines.filter((l) => l.qty > 0 && !l.comboParentLineId);
  let byItemsPreviewCents = 0;
  if (selectedIds.length > 0) {
    try {
      const expanded = [...selectedIds];
      const selSet = new Set(selectedIds);
      for (const l of order.lines) {
        if (l.comboParentLineId && selSet.has(l.comboParentLineId) && !selSet.has(l.id)) {
          expanded.push(l.id);
        }
      }
      byItemsPreviewCents = splitBillByItems(
        order.lines
          .filter((l) => l.qty > 0)
          .map((l) => ({
            id: l.id,
            totalPriceCents: l.subtotalInclCents,
            name: l.productNameSnapshot,
            comboParentLineId: l.comboParentLineId,
          })),
        expanded,
      ).amountCents;
    } catch {
      byItemsPreviewCents = 0;
    }
  }

  const parsedCustom = customInputs.map((raw, idx) => ({
    label: `Parte ${idx + 1}`,
    amountCents: parsePesosInputToCents(raw),
  }));
  const customCheck =
    pendingBillCents > 0 && parsedCustom.every((c) => c.amountCents > 0)
      ? splitBillCustom(pendingBillCents, parsedCustom)
      : null;

  async function handleSplitByItems() {
    if (selectedIds.length === 0) {
      toast.error("Selecciona al menos un platillo para separar");
      return;
    }
    setSubmitting(true);
    try {
      const res = await splitBillAction({
        mode: "BY_ITEMS",
        orderId: order.id,
        selectedLineIds: selectedIds,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOrderUpdated(res.data.parentOrder);
      setSelectedIds([]);
      onOpenChange(false);
      toast.success(
        `Sub-cuenta creada por ${formatMxn(res.data.amountCents ?? 0)}`,
        res.data.childOrderId
          ? {
              action: {
                label: "Cobrar sub-cuenta",
                onClick: () => router.push(`/pos?orderId=${res.data.childOrderId}`),
              },
            }
          : undefined,
      );
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  function handleSelectShareToPay(amountCents: number) {
    onOpenChange(false);
    onChargeShare(amountCents);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Dividir cuenta de {getOrderTitleWithFolio(order)}</DialogTitle>
          <DialogDescription>
            Saldo pendiente por dividir:{" "}
            <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatMxn(pendingBillCents)}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 flex flex-col gap-4">
          <PillBar
            ariaLabel="Modo de división"
            value={mode}
            onValueChange={(v) => setMode(v as SplitMode)}
            items={[
              { id: "EQUAL", label: "Partes iguales" },
              { id: "BY_ITEMS", label: "Por artículos" },
              { id: "CUSTOM", label: "Personalizado" },
            ]}
          />

          {mode === "EQUAL" ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--ink-secondary)]">
                  Número de comensales / partes
                </span>
                <QuantityStepper value={parts} min={2} max={20} onValueChange={setParts} />
              </div>

              <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
                {equalShares.map((shareCents, idx) => (
                  <GlassPanel
                    key={idx}
                    plane={1}
                    radius="card"
                    className="flex items-center justify-between gap-2 p-3"
                  >
                    <div>
                      <p className="text-xs text-[var(--ink-muted)]">Parte {idx + 1}</p>
                      <p className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                        {formatMxn(shareCents)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="brand"
                      onClick={() => handleSelectShareToPay(shareCents)}
                    >
                      Cobrar
                    </Button>
                  </GlassPanel>
                ))}
              </div>
            </div>
          ) : null}

          {mode === "BY_ITEMS" ? (
            <div className="flex flex-col gap-3">
              {order.payments.length > 0 ? (
                <p className="text-xs text-[var(--status-warning)]">
                  Esta cuenta ya tiene abonos parciales; usa Partes iguales o Personalizado.
                </p>
              ) : null}
              <div className="flex max-h-60 flex-col gap-2 overflow-y-auto">
                {topLines.map((line) => {
                  const checked = selectedIds.includes(line.id);
                  return (
                    <label
                      key={line.id}
                      className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-3 py-2 text-sm"
                    >
                      <span className="flex items-center gap-2.5">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            if (v) setSelectedIds((prev) => [...prev, line.id]);
                            else setSelectedIds((prev) => prev.filter((id) => id !== line.id));
                          }}
                        />
                        <span className="tabular-nums font-semibold">{line.qty}x</span>
                        <span>{line.productNameSnapshot}</span>
                      </span>
                      <span className="tabular-nums font-semibold">
                        {formatMxn(line.subtotalInclCents)}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--ink-secondary)]">Total sub-cuenta seleccionada</span>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {formatMxn(byItemsPreviewCents)}
                </span>
              </div>
            </div>
          ) : null}

          {mode === "CUSTOM" ? (
            <div className="flex flex-col gap-3">
              <div className="flex max-h-56 flex-col gap-2 overflow-y-auto">
                {customInputs.map((raw, idx) => {
                  const shareCents = parsePesosInputToCents(raw);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-16 text-xs text-[var(--ink-secondary)]">
                        Parte {idx + 1}
                      </span>
                      <Input
                        value={raw}
                        onChange={(e) =>
                          setCustomInputs((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder="0.00"
                        className="tabular-nums flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="brand"
                        disabled={shareCents <= 0 || !customCheck?.isValid}
                        onClick={() => handleSelectShareToPay(shareCents)}
                      >
                        Cobrar
                      </Button>
                      {customInputs.length > 2 ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label="Quitar parte"
                          onClick={() =>
                            setCustomInputs((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="glass"
                  onClick={() => setCustomInputs((prev) => [...prev, ""])}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Agregar parte
                </Button>

                {customCheck ? (
                  <Badge variant={customCheck.isValid ? "available" : "warning"}>
                    {customCheck.isValid
                      ? "Montos cuadrados"
                      : `Diferencia: ${formatMxn(customCheck.remainingCents)}`}
                  </Badge>
                ) : (
                  <Badge variant="neutral">Ingresa los montos en MXN</Badge>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          {mode === "BY_ITEMS" ? (
            <Button
              type="button"
              variant="primary"
              disabled={selectedIds.length === 0 || order.payments.length > 0}
              loading={submitting}
              onClick={handleSplitByItems}
            >
              Crear sub-cuenta
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
