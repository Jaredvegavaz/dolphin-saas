"use client";

import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import type { SalesReportSummary } from "@dolphin/domain";
import { formatCurrency, formatNumber } from "@dolphin/i18n";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
} from "@dolphin/ui";
import { exportSalesReportAction } from "@/actions/finance-sales-report";
import { esMxMessages } from "@/lib/i18n";
import { getSalesReportMonth } from "@/schemas/sales-report";

const copy = esMxMessages.finance.salesReport;

function downloadCsv(fileName: string, csvContent: string) {
  const url = URL.createObjectURL(
    new Blob([csvContent], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function SalesReportBody({ timeZone }: { timeZone: string }) {
  const [period, setPeriod] = useState(() => getSalesReportMonth("current", timeZone));
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<SalesReportSummary | null>(null);

  function changePeriod(next: typeof period) {
    setPeriod(next);
    setSummary(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setSummary(null);
    try {
      const res = await exportSalesReportAction(period);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      downloadCsv(res.data.fileName, res.data.csvContent);
      setSummary(res.data.summary);
      toast.success(copy.downloaded);
    } catch {
      toast.error(copy.failed);
    } finally {
      setLoading(false);
    }
  }

  const totals = summary
    ? [
        [copy.sales, formatNumber(summary.salesCount)],
        [copy.refunds, formatNumber(summary.refundsCount)],
        [copy.subtotal, formatCurrency(summary.subtotalExclCents)],
        [copy.taxes, formatCurrency(summary.taxCents)],
        [copy.tips, formatCurrency(summary.tipCents)],
        [copy.total, formatCurrency(summary.totalCents)],
      ]
    : [];

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 pb-4">
      <div className="flex flex-wrap gap-2">
        {(["current", "previous"] as const).map((month) => (
          <Button
            key={month}
            type="button"
            variant="glass"
            size="sm"
            disabled={loading}
            onClick={() => changePeriod(getSalesReportMonth(month, timeZone))}
          >
            {month === "current" ? copy.currentMonth : copy.previousMonth}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={copy.from} required>
          <Input
            type="date"
            name="from"
            value={period.from}
            max={period.to}
            disabled={loading}
            onChange={(e) => changePeriod({ ...period, from: e.target.value })}
            className="tabular-nums"
            required
          />
        </FormField>
        <FormField label={copy.to} required>
          <Input
            type="date"
            name="to"
            value={period.to}
            min={period.from}
            disabled={loading}
            onChange={(e) => changePeriod({ ...period, to: e.target.value })}
            className="tabular-nums"
            required
          />
        </FormField>
      </div>

      <Button type="submit" variant="primary" loading={loading}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {copy.download}
      </Button>

      {summary ? (
        <GlassPanel plane={1} radius="card" className="p-4" role="status">
          <dl className="flex flex-col gap-2 text-sm">
            {totals.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-[var(--ink-secondary)]">{label}</dt>
                <dd className="tabular-nums font-medium text-[var(--ink-primary)]">{value}</dd>
              </div>
            ))}
          </dl>
        </GlassPanel>
      ) : null}
    </form>
  );
}

export function SalesReportSheet({
  open,
  onOpenChange,
  timeZone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeZone: string;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription>{copy.description}</SheetDescription>
        </SheetHeader>
        {open ? <SalesReportBody timeZone={timeZone} /> : null}
      </SheetContent>
    </Sheet>
  );
}
