"use client";

import { useMemo, useState } from "react";
import { Download, FileText, XCircle } from "lucide-react";
import { formatCurrency, formatDateTime } from "@dolphin/i18n";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  PillBar,
  StatusPill,
  toast,
  type PillBarItem,
} from "@dolphin/ui";
import { isCfdiAvailable } from "@/lib/cfdi-availability";
import { esMxMessages } from "@/lib/i18n";
import { CfdiComingSoonPanel } from "./CfdiComingSoonPanel";
import { CancelCfdiDialog } from "./CancelCfdiDialog";
import { FiscalConfigCard } from "./FiscalConfigCard";
import { GlobalCfdiPanel } from "./GlobalCfdiPanel";
import type {
  CfdiDocumentDto,
  EligibleGlobalOrderDto,
  FiscalConfigDto,
} from "./types";

type CfdiStatusFilter = "ALL" | "STAMPED" | "CANCELLED" | "ERROR";

interface FinanceCfdiTabProps {
  fiscalConfig: FiscalConfigDto | null;
  orgHint: {
    rfc: string | null;
    legalName: string | null;
    regimenFiscal: string | null;
  };
  locationPostalCode: string | null;
  timeZone: string;
  serverNowIso: string;
  eligibleGlobalOrders: EligibleGlobalOrderDto[];
  cfdis: CfdiDocumentDto[];
  onFiscalConfigSaved: (config: FiscalConfigDto) => void;
  onGlobalStamped: (doc: CfdiDocumentDto, includedOrderIds: string[]) => void;
  onCfdiCancelled: (doc: CfdiDocumentDto) => void;
}

function downloadCfdiXml(doc: CfdiDocumentDto): void {
  if (!doc.xmlPayload) {
    toast.error("Este comprobante no cuenta con XML timbrado");
    return;
  }
  const blob = new Blob([doc.xmlPayload], {
    type: "application/xml;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `CFDI-${doc.serie}${doc.folio}-${doc.satUuid ?? doc.id}.xml`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const STATUS_BADGE_MAP: Record<
  CfdiDocumentDto["status"],
  { variant: "available" | "neutral" | "danger" | "warning"; label: string }
> = {
  STAMPED: { variant: "available", label: "Timbrada" },
  CANCELLED: { variant: "neutral", label: "Cancelada" },
  ERROR: { variant: "danger", label: "Error" },
  DRAFT: { variant: "warning", label: "Borrador" },
  STAMPING: { variant: "warning", label: "Timbrando" },
  CANCELLING: { variant: "warning", label: "Cancelando" },
};

export function FinanceCfdiTab({
  fiscalConfig,
  orgHint,
  locationPostalCode,
  timeZone,
  serverNowIso,
  eligibleGlobalOrders,
  cfdis,
  onFiscalConfigSaved,
  onGlobalStamped,
  onCfdiCancelled,
}: FinanceCfdiTabProps) {
  const [statusFilter, setStatusFilter] = useState<CfdiStatusFilter>("ALL");
  const [cancelTarget, setCancelTarget] = useState<CfdiDocumentDto | null>(
    null,
  );

  const statusItems: PillBarItem[] = useMemo(() => {
    const counts: Record<CfdiStatusFilter, number> = {
      ALL: cfdis.length,
      STAMPED: cfdis.filter((c) => c.status === "STAMPED").length,
      CANCELLED: cfdis.filter((c) => c.status === "CANCELLED").length,
      ERROR: cfdis.filter((c) => c.status === "ERROR").length,
    };
    return [
      { id: "ALL", label: esMxMessages.cfdi.invoices.tabs.all, count: counts.ALL },
      { id: "STAMPED", label: esMxMessages.cfdi.invoices.tabs.stamped, count: counts.STAMPED },
      { id: "CANCELLED", label: esMxMessages.cfdi.invoices.tabs.cancelled, count: counts.CANCELLED },
      { id: "ERROR", label: esMxMessages.cfdi.invoices.tabs.error, count: counts.ERROR },
    ];
  }, [cfdis]);

  const filteredCfdis = useMemo(() => {
    if (statusFilter === "ALL") return cfdis;
    return cfdis.filter((c) => c.status === statusFilter);
  }, [cfdis, statusFilter]);

  if (!isCfdiAvailable()) {
    return (
      <div className="flex flex-col gap-5">
        <CfdiComingSoonPanel />
        <FiscalConfigCard
          fiscalConfig={fiscalConfig}
          orgHint={orgHint}
          defaultZip={locationPostalCode}
          onSaved={onFiscalConfigSaved}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <FiscalConfigCard
        fiscalConfig={fiscalConfig}
        orgHint={orgHint}
        defaultZip={locationPostalCode}
        onSaved={onFiscalConfigSaved}
      />

      <GlobalCfdiPanel
        fiscalConfig={fiscalConfig}
        timeZone={timeZone}
        serverNowIso={serverNowIso}
        eligibleGlobalOrders={eligibleGlobalOrders}
        onGlobalStamped={onGlobalStamped}
      />

      <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.cfdi.invoices.title}
          </h2>
          <PillBar
            items={statusItems}
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as CfdiStatusFilter)}
            ariaLabel="Filtrar comprobantes CFDI por estado"
          />
        </div>

        {filteredCfdis.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={esMxMessages.cfdi.invoices.empty}
            description="Timbra una Factura Global de Público en General o emite facturas individuales desde /factura."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredCfdis.map((doc) => {
              const badgeMeta = STATUS_BADGE_MAP[doc.status];
              return (
                <GlassPanel
                  key={doc.id}
                  plane={2}
                  radius="card"
                  className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                        {doc.serie}-{doc.folio}
                      </span>
                      <Badge variant="occupied" size="sm">
                        {doc.isGlobalInvoice
                          ? `Global (${doc.includedOrdersCount} tickets)`
                          : "Individual"}
                      </Badge>
                      <StatusPill variant={badgeMeta.variant} size="sm">
                        {badgeMeta.label}
                      </StatusPill>
                    </div>

                    <p className="text-sm font-medium text-[var(--ink-primary)]">
                      {doc.receiverRfc} — {doc.receiverName}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
                      {doc.satUuid ? (
                        <span className="font-mono text-[var(--ink-secondary)]">
                          UUID: {doc.satUuid}
                        </span>
                      ) : null}
                      {doc.stampedAtIso ? (
                        <span>
                          Timbrado: {formatDateTime(doc.stampedAtIso, { timeZone })}
                        </span>
                      ) : null}
                      <span>Forma {doc.formaPago} · {doc.metodoPago}</span>
                      {doc.cancellationReason ? (
                        <span className="text-[var(--status-danger)]">
                          Motivo cancelación: {doc.cancellationReason}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                    <div className="text-left lg:text-right">
                      <p className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                        {formatCurrency(doc.totalCents)}
                      </p>
                      <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                        Sub: {formatCurrency(doc.subtotalCents)} · IVA:{" "}
                        {formatCurrency(doc.totalTaxesCents)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="glass"
                        size="sm"
                        disabled={!doc.xmlPayload}
                        onClick={() => downloadCfdiXml(doc)}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        {esMxMessages.cfdi.invoices.actions.downloadXml}
                      </Button>

                      {doc.status === "STAMPED" ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setCancelTarget(doc)}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          {esMxMessages.cfdi.invoices.actions.cancelInvoice}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        )}
      </GlassPanel>

      <CancelCfdiDialog
        cfdi={cancelTarget}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        onCancelled={(updated) => {
          onCfdiCancelled(updated);
          setCancelTarget(null);
        }}
      />
    </div>
  );
}
