"use client";

import { useMemo, useState } from "react";
import { FileCode2, Globe } from "lucide-react";
import { SAT_GLOBAL_MESES_CODES, getTodayDateString } from "@dolphin/domain";
import { formatCurrency, formatNumber } from "@dolphin/i18n";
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
  toast,
} from "@dolphin/ui";
import { stampGlobalCfdiAction } from "@/actions/finance-cfdi";
import { esMxMessages } from "@/lib/i18n";
import {
  CFDI_GLOBAL_PERIODICITIES,
  GLOBAL_PERIODICITY_LABELS,
  SAT_MONTH_LABELS,
  type CfdiGlobalPeriodicityValue,
} from "@/schemas/finance";
import type {
  CfdiDocumentDto,
  EligibleGlobalOrderDto,
  FiscalConfigDto,
} from "./types";

interface GlobalCfdiPanelProps {
  fiscalConfig: FiscalConfigDto | null;
  timeZone: string;
  serverNowIso: string;
  eligibleGlobalOrders: EligibleGlobalOrderDto[];
  onGlobalStamped: (doc: CfdiDocumentDto, includedOrderIds: string[]) => void;
}

export function GlobalCfdiPanel({
  fiscalConfig,
  timeZone,
  serverNowIso,
  eligibleGlobalOrders,
  onGlobalStamped,
}: GlobalCfdiPanelProps) {
  const todayStr = useMemo(
    () => getTodayDateString(timeZone, new Date(serverNowIso)),
    [serverNowIso, timeZone],
  );
  const [periodicidad, setPeriodicidad] =
    useState<CfdiGlobalPeriodicityValue>("04");
  const [meses, setMeses] = useState<(typeof SAT_GLOBAL_MESES_CODES)[number]>(
    () => {
      const m = todayStr.slice(5, 7);
      return (SAT_GLOBAL_MESES_CODES as readonly string[]).includes(m)
        ? (m as (typeof SAT_GLOBAL_MESES_CODES)[number])
        : "01";
    },
  );
  const [anio, setAnio] = useState(() => Number(todayStr.slice(0, 4)) || 2026);
  const [stampingGlobal, setStampingGlobal] = useState(false);

  const previewTotals = useMemo(() => {
    let subtotalCents = 0;
    let taxCents = 0;
    let totalCents = 0;
    for (const o of eligibleGlobalOrders) {
      subtotalCents += o.subtotalExclCents;
      taxCents += o.taxCents;
      totalCents += o.totalCents;
    }
    return { subtotalCents, taxCents, totalCents };
  }, [eligibleGlobalOrders]);

  async function handleStampGlobal() {
    setStampingGlobal(true);
    try {
      const orderIds = eligibleGlobalOrders.map((o) => o.id);
      const res = await stampGlobalCfdiAction({
        periodicidad,
        meses,
        anio,
        orderIds,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `Factura Global timbrada (${res.data.serie}-${res.data.folio})`,
      );
      onGlobalStamped(res.data, orderIds);
    } finally {
      setStampingGlobal(false);
    }
  }

  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Globe
              className="h-4 w-4 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              {esMxMessages.cfdi.globalInvoice.title}
            </h2>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {esMxMessages.cfdi.globalInvoice.subtitle}
          </p>
        </div>

        <Badge
          variant={eligibleGlobalOrders.length > 0 ? "occupied" : "neutral"}
          size="md"
        >
          <span className="tabular-nums">
            {formatNumber(eligibleGlobalOrders.length)} tickets por facturar
          </span>
        </Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <FormField label={esMxMessages.cfdi.globalInvoice.periodicity}>
          <Select
            value={periodicidad}
            onValueChange={(v) =>
              setPeriodicidad(v as CfdiGlobalPeriodicityValue)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CFDI_GLOBAL_PERIODICITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {GLOBAL_PERIODICITY_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label={esMxMessages.cfdi.globalInvoice.month}>
          <Select
            value={meses}
            onValueChange={(v) =>
              setMeses(v as (typeof SAT_GLOBAL_MESES_CODES)[number])
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SAT_GLOBAL_MESES_CODES.map((m) => (
                <SelectItem key={m} value={m}>
                  {SAT_MONTH_LABELS[m] ?? `Bimestre ${m}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label={esMxMessages.cfdi.globalInvoice.year}>
          <Input
            type="number"
            min={2020}
            max={2099}
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value) || 2026)}
            className="tabular-nums"
          />
        </FormField>

        <div className="flex flex-col justify-end">
          <Button
            variant="primary"
            size="md"
            loading={stampingGlobal}
            disabled={!fiscalConfig || eligibleGlobalOrders.length === 0}
            onClick={handleStampGlobal}
          >
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            {esMxMessages.cfdi.globalInvoice.stampAction}
          </Button>
        </div>
      </div>

      {eligibleGlobalOrders.length > 0 ? (
        <GlassPanel plane={2} radius="card" className="flex flex-col gap-2.5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              Vista previa de tickets sin CFDI individual:
            </span>
            <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
              Subtotal: {formatCurrency(previewTotals.subtotalCents)} · IVA:{" "}
              {formatCurrency(previewTotals.taxCents)} · Total:{" "}
              {formatCurrency(previewTotals.totalCents)}
            </span>
          </div>

          <div className="max-h-44 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                  <th className="py-1.5 pr-3 font-medium">Pedido</th>
                  <th className="py-1.5 pr-3 font-medium">Ticket</th>
                  <th className="py-1.5 pr-3 font-medium">Forma pago SAT</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Subtotal</th>
                  <th className="py-1.5 pr-3 text-right font-medium">IVA</th>
                  <th className="py-1.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {eligibleGlobalOrders.map((order) => (
                  <tr key={order.id} className="text-[var(--ink-primary)]">
                    <td className="py-1.5 pr-3 font-mono tabular-nums">
                      {order.orderNumber}
                    </td>
                    <td className="py-1.5 pr-3 font-mono tabular-nums">
                      {order.ticketCode}
                    </td>
                    <td className="py-1.5 pr-3 font-mono tabular-nums">
                      {order.formaPagoCode}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {formatCurrency(order.subtotalExclCents)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {formatCurrency(order.taxCents)}
                    </td>
                    <td className="py-1.5 text-right font-medium tabular-nums">
                      {formatCurrency(order.totalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassPanel>
      ) : (
        <p className="text-xs text-[var(--ink-muted)]">
          Todos los tickets pagados en esta sucursal ya cuentan con CFDI individual o global.
        </p>
      )}
    </GlassPanel>
  );
}
