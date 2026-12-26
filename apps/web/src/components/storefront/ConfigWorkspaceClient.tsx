"use client";

import { useState } from "react";
import { Globe, MapPin, QrCode } from "lucide-react";
import { GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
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
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6 print:hidden">
        <ScreenHeader title="Tienda, zonas y QR" backHref="/app/configuracion" />
        <PillBar
          items={tabItems}
          value={activeTab}
          onValueChange={(id) => setActiveTab(id as ConfigTabId)}
          ariaLabel="Secciones de la tienda en línea"
        />
      </GlassPanel>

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
