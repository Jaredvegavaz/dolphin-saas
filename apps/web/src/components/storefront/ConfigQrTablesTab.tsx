"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Printer, QrCode } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  toast,
} from "@dolphin/ui";
import type { AdminTableQrDto } from "./types";

export function ConfigQrTablesTab({
  tables,
  slug,
  branchName,
  isPublished,
  qrSelfOrderEnabled,
}: {
  tables: AdminTableQrDto[];
  slug: string;
  branchName: string;
  isPublished: boolean;
  qrSelfOrderEnabled: boolean;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  async function handleCopyUrl(tableId: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(tableId);
      toast.success("Enlace QR copiado");
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.error("No pudimos copiar el enlace");
    }
  }

  return (
    <GlassPanel plane={2} radius="card" className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
            <QrCode className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Códigos QR por mesa · {branchName}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Imprime o comparte estos enlaces para que tus comensales ordenen directo a cocina.
            </p>
          </div>
        </div>

        <Button
          variant="glass"
          size="sm"
          className="print:hidden"
          onClick={() => window.print()}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Imprimir tarjetas QR</span>
        </Button>
      </div>

      {!isPublished || !qrSelfOrderEnabled ? (
        <GlassPanel
          plane={1}
          radius="control"
          className="border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-4 py-3 text-xs text-[var(--ink-primary)]"
        >
          Activa &ldquo;Tienda publicada&rdquo; y &ldquo;Auto-pedido QR en mesa&rdquo; en la pestaña de Tienda en línea para habilitar estos enlaces.
        </GlassPanel>
      ) : null}

      {tables.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-6">
          <EmptyState
            icon={<QrCode className="h-6 w-6" aria-hidden="true" />}
            title="No hay mesas activas en esta sucursal"
            description="Crea salones y mesas en la sección de Mesas para generar sus enlaces QR."
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((tbl) => {
            const path = `/r/${slug}/mesa/${tbl.qrIdentifier}`;
            const fullUrl = origin ? `${origin}${path}` : path;
            return (
              <GlassPanel
                key={tbl.id}
                plane={1}
                radius="card"
                className="flex min-w-0 flex-col justify-between gap-3 p-4 print:break-inside-avoid"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {tbl.name}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {tbl.seats} lugares
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {tbl.floorName} · Mesa #{tbl.tableNumber}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] text-[var(--accent-secondary)]">
                    <QrCode className="h-6 w-6" aria-hidden="true" />
                  </div>
                </div>

                <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-3 py-2">
                  <p className="truncate font-mono text-[11px] text-[var(--ink-secondary)]">
                    {fullUrl}
                  </p>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <Button
                    variant="glass"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleCopyUrl(tbl.id, fullUrl)}
                  >
                    {copiedId === tbl.id ? (
                      <Check className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Copiar</span>
                  </Button>
                  <Button variant="brand" size="sm" asChild>
                    <Link href={path} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Abrir</span>
                    </Link>
                  </Button>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </GlassPanel>
  );
}
