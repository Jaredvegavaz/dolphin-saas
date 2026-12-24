"use client";

import {
  CheckCircle2,
  Copy,
  Download,
  Printer,
  RotateCcw,
} from "lucide-react";
import {
  Badge,
  Button,
  GlassPanel,
  Separator,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import { esMxMessages } from "@/lib/i18n";
import {
  downloadXmlDocument,
  formatMxDateTime,
  getSatFormaPagoLabel,
  getSatRegimenLabel,
  getSatUsoCfdiLabel,
} from "./sat-catalogs";
import type { SelfInvoiceStampedDto } from "./types";

export function StampedResultStep({
  stamped,
  onReset,
}: {
  stamped: SelfInvoiceStampedDto;
  onReset: () => void;
}) {
  const resultCopy = esMxMessages.selfInvoice.result;

  async function handleCopyUuid() {
    try {
      await navigator.clipboard.writeText(stamped.satUuid);
      toast.success("Folio Fiscal (UUID) copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar el UUID automáticamente");
    }
  }

  function handleDownloadXml() {
    const shortUuid = stamped.satUuid.slice(0, 8).toUpperCase();
    downloadXmlDocument(
      stamped.xmlPayload,
      `CFDI_${stamped.serie}${stamped.folio}_${shortUuid}.xml`,
    );
    toast.success("Archivo XML CFDI 4.0 descargado");
  }

  function handlePrintSummary() {
    window.print();
  }

  return (
    <GlassPanel
      plane={3}
      radius="sheet"
      className="p-6 sm:p-8 print:border print:border-[var(--border-subtle)] print:bg-[var(--glass-plane-3)] print:shadow-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--status-available-soft)] text-[var(--status-available)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold text-[var(--ink-primary)]">
                {resultCopy.title}
              </h2>
              <StatusPill variant="available" size="sm">
                Timbrada SAT
              </StatusPill>
            </div>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Comprobante Fiscal Digital por Internet (CFDI 4.0) emitido para{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {stamped.emailForCfdi}
              </span>
            </p>
          </div>
        </div>

        <Badge variant="occupied" size="md">
          Serie {stamped.serie} · Folio {stamped.folio}
        </Badge>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            Folio Fiscal (UUID SAT)
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-[var(--ink-primary)]">
            {stamped.satUuid}
          </p>
        </div>
        <Button
          type="button"
          variant="glass"
          size="sm"
          onClick={handleCopyUuid}
          className="print:hidden"
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          <span>Copiar UUID</span>
        </Button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">
            Emisor ({stamped.branchName})
          </p>
          <p className="mt-1 text-sm font-semibold text-[var(--ink-primary)]">
            {stamped.issuerName}
          </p>
          <p className="mt-0.5 font-mono text-xs text-[var(--ink-secondary)]">
            RFC: {stamped.issuerRfc} · C.P. {stamped.expeditionZip}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {getSatRegimenLabel(stamped.issuerRegimen)}
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">
            Receptor
          </p>
          <p className="mt-1 text-sm font-semibold text-[var(--ink-primary)]">
            {stamped.receiverName}
          </p>
          <p className="mt-0.5 font-mono text-xs text-[var(--ink-secondary)]">
            RFC: {stamped.receiverRfc} · C.P. {stamped.receiverZip}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {getSatRegimenLabel(stamped.receiverRegimen)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Uso CFDI: {getSatUsoCfdiLabel(stamped.usoCfdi)}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
          <span>
            Ticket {stamped.ticketCode} · Pedido {stamped.orderNumber}
          </span>
          <span>Timbrado: {formatMxDateTime(stamped.stampedAtIso)}</span>
        </div>

        <ul className="flex flex-col gap-2 text-sm">
          {stamped.items.map((item, idx) => (
            <li
              key={`${item.description}-${idx}`}
              className="flex items-center justify-between gap-3"
            >
              <span className="text-[var(--ink-primary)]">
                <span className="tabular-nums font-medium text-[var(--ink-secondary)]">
                  {item.quantity}×
                </span>{" "}
                {item.description}
              </span>
              <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                {formatMxn(item.subtotalExclCents)}
              </span>
            </li>
          ))}
        </ul>

        <Separator className="my-3" />

        <dl className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-center justify-between text-[var(--ink-secondary)]">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatMxn(stamped.subtotalCents)}</dd>
          </div>
          <div className="flex items-center justify-between text-[var(--ink-secondary)]">
            <dt>Impuestos trasladados (IVA)</dt>
            <dd className="tabular-nums">
              {formatMxn(stamped.totalTaxesCents)}
            </dd>
          </div>
          <div className="flex items-center justify-between pt-1 text-base font-semibold text-[var(--ink-primary)]">
            <dt>Total facturado</dt>
            <dd className="tabular-nums">{formatMxn(stamped.totalCents)}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[var(--ink-muted)]">
            <span>Método de pago: {stamped.metodoPago} (Una sola exhibición)</span>
            <span>Forma de pago: {getSatFormaPagoLabel(stamped.formaPago)}</span>
          </div>
        </dl>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={handleDownloadXml}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{resultCopy.downloadXml}</span>
          </Button>

          <Button
            type="button"
            variant="glass"
            size="lg"
            onClick={handlePrintSummary}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Imprimir / Guardar PDF</span>
          </Button>
        </div>

        <Button type="button" variant="ghost" size="lg" onClick={onReset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>{resultCopy.newInvoice}</span>
        </Button>
      </div>
    </GlassPanel>
  );
}
