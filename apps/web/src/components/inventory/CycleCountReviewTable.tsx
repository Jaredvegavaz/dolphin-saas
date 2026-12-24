"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import { Button, GlassPanel } from "@dolphin/ui";
import { formatQty } from "./inventory-utils";
import type { StockCountSessionDto } from "./types";

interface CycleCountReviewTableProps {
  session: StockCountSessionDto;
  canManageInventory: boolean;
  busyAction: string | null;
  onRequestCancel: () => void;
  onPostAdjustments: () => void;
}

export function CycleCountReviewTable({
  session,
  canManageInventory,
  busyAction,
  onRequestCancel,
  onPostAdjustments,
}: CycleCountReviewTableProps) {
  let surplusCents = 0;
  let shortageCents = 0;
  for (const line of session.lines) {
    const v = line.varianceCents ?? 0;
    if (v > 0) surplusCents += v;
    if (v < 0) shortageCents += v;
  }
  const netCents = surplusCents + shortageCents;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <GlassPanel plane={2} radius="control" className="p-3">
          <div className="text-xs text-[var(--ink-secondary)]">Sobrantes</div>
          <div className="tabular-nums text-base font-semibold text-[var(--status-available)]">
            {formatCentsToMxn(surplusCents, { showPlusSign: true })}
          </div>
        </GlassPanel>
        <GlassPanel plane={2} radius="control" className="p-3">
          <div className="text-xs text-[var(--ink-secondary)]">Faltantes</div>
          <div className="tabular-nums text-base font-semibold text-[var(--status-danger)]">
            {formatCentsToMxn(shortageCents)}
          </div>
        </GlassPanel>
        <GlassPanel plane={2} radius="control" className="p-3">
          <div className="text-xs text-[var(--ink-secondary)]">Diferencia neta</div>
          <div className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(netCents, { showPlusSign: true })}
          </div>
        </GlassPanel>
      </div>

      {session.state === "REVIEW" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!canManageInventory ? (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <ShieldAlert className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
              <span>Requiere rol Gerente o Propietario para aplicar ajustes.</span>
            </div>
          ) : (
            <span className="text-xs text-[var(--ink-secondary)]">
              Revisa las diferencias antes de generar los movimientos COUNT_ADJUST.
            </span>
          )}
          {canManageInventory ? (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="glass"
                onClick={onRequestCancel}
                disabled={busyAction !== null}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={busyAction === "post"}
                onClick={onPostAdjustments}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Aplicar ajustes al inventario</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)]">
              <th className="py-2 pr-3 font-medium">Insumo</th>
              <th className="py-2 px-2 font-medium">Zona</th>
              <th className="py-2 px-2 text-right font-medium">Esperado</th>
              <th className="py-2 px-2 text-right font-medium">Contado</th>
              <th className="py-2 px-2 text-right font-medium">Diferencia</th>
              <th className="py-2 pl-2 text-right font-medium">Impacto ($)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {session.lines.map((line) => {
              const diffDec = toDecimal(line.diffStockQty ?? "0");
              return (
                <tr key={line.id}>
                  <td className="py-2.5 pr-3 font-medium text-[var(--ink-primary)]">{line.itemName}</td>
                  <td className="py-2.5 px-2 text-xs text-[var(--ink-secondary)]">{line.zoneName}</td>
                  <td className="tabular-nums py-2.5 px-2 text-right text-[var(--ink-secondary)]">
                    {line.theoreticalQty !== null
                      ? `${formatQty(line.theoreticalQty, 2)} ${line.stockUomSymbol}`
                      : "—"}
                  </td>
                  <td className="tabular-nums py-2.5 px-2 text-right text-[var(--ink-primary)]">
                    {line.countedQty !== null
                      ? `${formatQty(line.countedQty, 2)} ${line.countUomSymbol}`
                      : "—"}
                  </td>
                  <td
                    className={
                      diffDec.gt(0)
                        ? "tabular-nums py-2.5 px-2 text-right font-semibold text-[var(--status-available)]"
                        : diffDec.lt(0)
                          ? "tabular-nums py-2.5 px-2 text-right font-semibold text-[var(--status-danger)]"
                          : "tabular-nums py-2.5 px-2 text-right text-[var(--ink-muted)]"
                    }
                  >
                    {diffDec.gt(0) ? "+" : ""}
                    {formatQty(diffDec.toString(), 2)} {line.stockUomSymbol}
                  </td>
                  <td className="tabular-nums py-2.5 pl-2 text-right font-semibold text-[var(--ink-primary)]">
                    {formatCentsToMxn(line.varianceCents ?? 0, { showPlusSign: true })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
