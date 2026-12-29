"use client";

import { formatCentsToMxn } from "@dolphin/domain";
import { Button } from "@dolphin/ui";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { describeQuantity } from "@/lib/quantities";
import type { StockCountLineDto, StockCountSessionDto } from "./types";

interface CycleCountReviewTableProps {
  session: StockCountSessionDto;
  canManageInventory: boolean;
  busyAction: string | null;
  onPostAdjustments: () => void;
}

function sumCents(lines: readonly StockCountLineDto[], sign: 1 | -1): number {
  return lines.reduce((sum, line) => {
    const cents = line.varianceCents ?? 0;
    return Math.sign(cents) === sign ? sum + Math.abs(cents) : sum;
  }, 0);
}

/** "Faltan $90.00 y sobran $12.00." */
function describeDifference(lines: readonly StockCountLineDto[]): string {
  const missing = sumCents(lines, -1);
  const extra = sumCents(lines, 1);
  const parts = [
    missing > 0 ? `faltan ${formatCentsToMxn(missing)}` : null,
    extra > 0 ? `sobran ${formatCentsToMxn(extra)}` : null,
  ].filter((part) => part !== null);
  if (parts.length === 0) return "Todo cuadró";
  const text = parts.join(" y ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function CountedLine({ line }: { line: StockCountLineDto }) {
  const difference = Number(line.diffStockQty ?? 0);
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 tabular-nums text-sm">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium text-[var(--ink-primary)]">{line.itemName}</span>
        <span className="text-[var(--ink-secondary)]">
          {line.theoreticalQty === null
            ? null
            : `Debía haber ${describeQuantity(line.theoreticalQty, line.stockUomSymbol)}`}
          {line.countedQty === null
            ? null
            : `, contaron ${describeQuantity(line.countedQty, line.countUomSymbol)}`}
        </span>
      </span>
      {difference === 0 ? null : (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="font-semibold text-[var(--ink-primary)]">
            {difference > 0 ? "Sobran" : "Faltan"}{" "}
            {describeQuantity(Math.abs(difference), line.stockUomSymbol)}
          </span>
          <span className="text-[var(--ink-secondary)]">
            {formatCentsToMxn(Math.abs(line.varianceCents ?? 0))}
          </span>
        </span>
      )}
    </li>
  );
}

/** What does not match first; what does is only a tap away. */
export function CycleCountReviewTable({
  session,
  canManageInventory,
  busyAction,
  onPostAdjustments,
}: CycleCountReviewTableProps) {
  const different = session.lines.filter((line) => Number(line.diffStockQty ?? 0) !== 0);
  const matching = session.lines.filter((line) => Number(line.diffStockQty ?? 0) === 0);
  const list = "flex flex-col divide-y divide-[var(--border-subtle)]";

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="tabular-nums text-2xl font-semibold text-[var(--ink-primary)]">
        {describeDifference(session.lines)}
      </p>

      {different.length > 0 ? (
        <ul className={list}>
          {different.map((line) => (
            <CountedLine key={line.id} line={line} />
          ))}
        </ul>
      ) : null}

      {matching.length > 0 ? (
        <MoreOptions
          title={`${matching.length} ${matching.length === 1 ? "insumo cuadró" : "insumos cuadraron"}`}
          hint="Ver cuáles"
        >
          <ul className={list}>
            {matching.map((line) => (
              <CountedLine key={line.id} line={line} />
            ))}
          </ul>
        </MoreOptions>
      ) : null}

      {session.state === "REVIEW" ? (
        canManageInventory ? (
          <div className="flex flex-col items-start gap-2">
            <Button
              type="button"
              variant="primary"
              loading={busyAction === "post"}
              onClick={onPostAdjustments}
            >
              Corregir el inventario
            </Button>
            <p className="text-sm text-[var(--ink-secondary)]">
              Las cantidades quedan como se contaron.
            </p>
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-secondary)]">
            Listo. Un gerente lo revisa y corrige el inventario.
          </p>
        )
      ) : null}
    </div>
  );
}
