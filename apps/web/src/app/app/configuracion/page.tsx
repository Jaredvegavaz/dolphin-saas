import type { Metadata } from "next";
import { Building2, Settings } from "lucide-react";
import { Badge, GlassPanel, StatusPill } from "@dolphin/ui";
import { TAX_ZONE_LABELS } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Configuración" };
export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const ctx = await requireTenantContext();

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
              <Settings className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                Configuración del restaurante
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                Datos generales de {ctx.organization.name} y catálogo de sucursales.
              </p>
            </div>
          </div>

          <Badge variant="occupied" size="md">
            {ctx.organization.currencyCode} · {ctx.organization.timezone}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">Identificador</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)]">
              /r/{ctx.organization.slug}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">RFC</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)]">
              {ctx.organization.rfc ?? "Pendiente de capturar"}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">Razón social</span>
            <p className="mt-1 truncate text-sm font-semibold text-[var(--ink-primary)]">
              {ctx.organization.legalName ?? "Pendiente de capturar"}
            </p>
          </GlassPanel>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            Sucursales registradas ({ctx.locations.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {ctx.locations.map((loc) => (
              <GlassPanel
                key={loc.id}
                plane={1}
                radius="card"
                className="flex items-start justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Building2
                    className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-secondary)]"
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {loc.name}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {TAX_ZONE_LABELS[loc.taxZone]}
                      {loc.postalCode ? ` · CP ${loc.postalCode}` : ""}
                    </span>
                    {loc.address ? (
                      <span className="truncate text-xs text-[var(--ink-muted)]">
                        {loc.address}
                      </span>
                    ) : null}
                  </div>
                </div>
                <StatusPill variant={loc.isOpen ? "available" : "warning"}>
                  {loc.isOpen ? "Abierta" : "Cerrada"}
                </StatusPill>
              </GlassPanel>
            ))}
          </div>
        </div>
      </GlassPanel>
    </div>
  );
}
