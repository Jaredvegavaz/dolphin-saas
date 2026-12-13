"use client";

import { useState } from "react";
import { ChefHat, ChevronDown, ChevronUp } from "lucide-react";
import { Button, GlassPanel, StatusPill } from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import type { PublicQrActiveOrderSummaryDto } from "./types";

const KDS_LABEL_MAP: Record<PublicQrActiveOrderSummaryDto["kdsStatus"], string> = {
  PENDING: "Recibido",
  IN_PREP: "En preparación",
  READY: "Listo para servir",
  DELIVERED: "Servido",
};

export function QrActiveOrderBanner({
  activeOrder,
}: {
  activeOrder: PublicQrActiveOrderSummaryDto;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <GlassPanel plane={2} radius="card" className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
            <ChefHat className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                Cuenta actual #{activeOrder.dailyFolio}
              </span>
              <StatusPill
                variant={
                  activeOrder.kdsStatus === "READY" ||
                  activeOrder.kdsStatus === "DELIVERED"
                    ? "available"
                    : "occupied"
                }
                size="sm"
              >
                {KDS_LABEL_MAP[activeOrder.kdsStatus]}
              </StatusPill>
            </div>
            <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
              {activeOrder.itemCount} artículos en mesa · Total acumulado{" "}
              {formatMxn(activeOrder.totalCents)}
            </p>
          </div>
        </div>

        <Button
          variant="glass"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
        >
          <span>{expanded ? "Ocultar cuenta" : "Ver cuenta"}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>

      {expanded ? (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-3">
          {activeOrder.lines.map((line) => (
            <div
              key={line.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {line.qty}×
                </span>{" "}
                <span className="text-[var(--ink-primary)]">
                  {line.productNameSnapshot}
                </span>
                {line.modifiersText ? (
                  <span className="text-[var(--ink-muted)]">
                    {" "}
                    ({line.modifiersText})
                  </span>
                ) : null}
              </div>
              <span className="tabular-nums shrink-0 font-medium text-[var(--ink-secondary)]">
                {formatMxn(line.subtotalInclCents)}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </GlassPanel>
  );
}
