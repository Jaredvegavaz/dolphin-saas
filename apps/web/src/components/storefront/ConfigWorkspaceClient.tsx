"use client";

import { useState } from "react";
import { Building2, Globe, MapPin, QrCode, Settings } from "lucide-react";
import { Badge, GlassPanel, PillBar, StatusPill, type PillBarItem } from "@dolphin/ui";
import { TAX_ZONE_LABELS } from "@/lib/i18n";
import { describeCurrencyAndZone } from "@/lib/region-label";
import { ConfigDeliveryZonesTab } from "./ConfigDeliveryZonesTab";
import { ConfigQrTablesTab } from "./ConfigQrTablesTab";
import { ConfigStorefrontTab } from "./ConfigStorefrontTab";
import type { AdminStorefrontWorkspaceBootstrapDto } from "./types";

type ConfigTabId = "storefront" | "zones" | "qr";

export function ConfigWorkspaceClient({
  bootstrap,
}: {
  bootstrap: AdminStorefrontWorkspaceBootstrapDto;
}) {
  const [activeTab, setActiveTab] = useState<ConfigTabId>("storefront");
  const [storefront, setStorefront] = useState(bootstrap.storefront);

  const tabItems: PillBarItem[] = [
    {
      id: "storefront",
      label: "Tienda en línea",
      icon: <Globe className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "zones",
      label: "Zonas de entrega",
      count: bootstrap.deliveryZones.length,
      icon: <MapPin className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "qr",
      label: "QR de mesas",
      count: bootstrap.tables.length,
      icon: <QrCode className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6 print:hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
              <Settings className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                Configuración y tienda en línea
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                {bootstrap.organization.name} · Sucursal activa:{" "}
                <span className="font-medium text-[var(--ink-primary)]">
                  {bootstrap.activeLocation.name}
                </span>
              </p>
            </div>
          </div>

          <Badge variant="occupied" size="md">
            {describeCurrencyAndZone(
              bootstrap.organization.currencyCode,
              bootstrap.organization.timezone,
            )}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">Tienda activa</span>
            <p className="mt-1 break-all font-mono text-sm font-semibold text-[var(--ink-primary)]">
              /r/{storefront.slug}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">RFC</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)]">
              {bootstrap.organization.rfc ?? "Pendiente de capturar"}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-4">
            <span className="text-xs text-[var(--ink-secondary)]">Razón social</span>
            <p className="mt-1 break-words text-sm font-semibold text-[var(--ink-primary)]">
              {bootstrap.organization.legalName ?? "Pendiente de capturar"}
            </p>
          </GlassPanel>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {bootstrap.locations.map((loc) => (
            <GlassPanel
              key={loc.id}
              plane={1}
              radius="card"
              className="flex items-start justify-between gap-3 p-3.5"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Building2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-secondary)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {loc.name}
                    </span>
                    {loc.id === bootstrap.activeLocation.id ? (
                      <Badge variant="occupied" size="sm">
                        Activa
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-xs text-[var(--ink-secondary)]">
                    {TAX_ZONE_LABELS[loc.taxZone]}
                    {loc.postalCode ? ` · CP ${loc.postalCode}` : ""}
                  </span>
                </div>
              </div>
              <StatusPill variant={loc.isOpen ? "available" : "warning"}>
                {loc.isOpen ? "Abierta" : "Cerrada"}
              </StatusPill>
            </GlassPanel>
          ))}
        </div>
      </GlassPanel>

      <div className="print:hidden">
        <PillBar
          items={tabItems}
          value={activeTab}
          onValueChange={(id) => setActiveTab(id as ConfigTabId)}
          ariaLabel="Secciones de configuración"
        />
      </div>

      {activeTab === "storefront" ? (
        <ConfigStorefrontTab
          initialConfig={storefront}
          branchName={bootstrap.activeLocation.name}
          canManage={bootstrap.canManageStorefront}
          onConfigSaved={setStorefront}
        />
      ) : null}

      {activeTab === "zones" ? (
        <ConfigDeliveryZonesTab
          initialZones={bootstrap.deliveryZones}
          branchName={bootstrap.activeLocation.name}
          canManage={bootstrap.canManageStorefront}
        />
      ) : null}

      {activeTab === "qr" ? (
        <ConfigQrTablesTab
          tables={bootstrap.tables}
          slug={storefront.slug}
          branchName={bootstrap.activeLocation.name}
          isPublished={storefront.isPublished}
          qrSelfOrderEnabled={storefront.qrSelfOrderEnabled}
        />
      ) : null}
    </div>
  );
}
