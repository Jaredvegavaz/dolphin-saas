"use client";

import Link from "next/link";
import { Printer, QrCode } from "lucide-react";
import { Button, EmptyState } from "@dolphin/ui";
import { useOrigin } from "@/lib/use-origin";
import { QrCodeImage } from "./QrCodeImage";
import type { AdminTableQrDto } from "./types";

/** One code per table, ready to print. Tapping a code opens what the guest will see. */
export function ConfigQrTablesTab({
  tables,
  slug,
  isPublished,
}: {
  tables: AdminTableQrDto[];
  slug: string;
  isPublished: boolean;
}) {
  const origin = useOrigin();

  if (tables.length === 0) {
    return (
      <EmptyState
        icon={<QrCode className="h-6 w-6" aria-hidden="true" />}
        title="Todavía no tienes mesas"
        description="Agrégalas en Mesas y aquí saldrá un código para cada una."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="max-w-xl text-sm text-[var(--ink-secondary)]">
          {isPublished
            ? "Imprímelos y pon uno en cada mesa."
            : "Van a funcionar cuando enciendas «Recibir pedidos en línea» en Tu página."}
        </p>
        <Button type="button" variant="primary" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Imprimir todos</span>
        </Button>
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-3">
        {tables.map((table) => {
          const path = `/r/${slug}/mesa/${table.qrIdentifier}`;
          return (
            <li key={table.id} className="print:break-inside-avoid">
              <Link
                href={path}
                target="_blank"
                rel="noreferrer"
                className="spatial-focus-ring flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-3 text-center hover:bg-[var(--surface-subtle)]"
              >
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {table.name}
                </span>
                {origin ? (
                  <QrCodeImage value={`${origin}${path}`} label={`Código QR de ${table.name}`} />
                ) : (
                  <span className="aspect-square w-full" />
                )}
                <span className="text-sm text-[var(--ink-secondary)]">Escanéame para pedir</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
