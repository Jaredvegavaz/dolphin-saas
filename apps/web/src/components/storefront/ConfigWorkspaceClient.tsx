"use client";

import { useState } from "react";
import { GlassPanel, PillBar } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { ConfigBrandTab } from "./ConfigBrandTab";
import { ConfigDeliveryZonesTab } from "./ConfigDeliveryZonesTab";
import { ConfigQrTablesTab } from "./ConfigQrTablesTab";
import { ConfigStorefrontTab } from "./ConfigStorefrontTab";
import type { AdminStorefrontWorkspaceBootstrapDto } from "./types";

type TabId = "storefront" | "brand" | "zones" | "qr";

export function ConfigWorkspaceClient({
  bootstrap,
  usesTables,
}: {
  bootstrap: AdminStorefrontWorkspaceBootstrapDto;
  usesTables: boolean;
}) {
  const [tab, setTab] = useState<TabId>("storefront");
  const [storefront, setStorefront] = useState(bootstrap.storefront);

  // Zones and table codes only matter once their way of ordering is on.
  const tabs: Array<{ id: TabId; label: string }> = [{ id: "storefront", label: "Tu página" }];
  if (bootstrap.canManageStorefront) tabs.push({ id: "brand", label: "Diseño" });
  if (storefront.deliveryEnabled) tabs.push({ id: "zones", label: "Zonas de entrega" });
  if (usesTables && storefront.qrSelfOrderEnabled) tabs.push({ id: "qr", label: "QR de mesas" });
  const activeTab = tabs.some((item) => item.id === tab) ? tab : "storefront";

  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="flex flex-col gap-4 p-4 sm:p-6 print:border-0 print:p-0"
    >
      <div className="flex flex-col gap-4 print:hidden">
        <ScreenHeader title="Pedidos en línea" backHref="/app/configuracion" />
        {tabs.length > 1 ? (
          <PillBar
            items={tabs}
            value={activeTab}
            onValueChange={(id) => setTab(id as TabId)}
            ariaLabel="Secciones de pedidos en línea"
            className="max-w-full self-start"
          />
        ) : null}
      </div>

      {activeTab === "storefront" ? (
        <ConfigStorefrontTab
          config={storefront}
          usesTables={usesTables}
          canManage={bootstrap.canManageStorefront}
          onSaved={setStorefront}
        />
      ) : null}
      {activeTab === "brand" ? (
        <ConfigBrandTab
          config={storefront}
          restaurantName={bootstrap.organization.name}
          branch={bootstrap.activeLocation}
          onSaved={setStorefront}
        />
      ) : null}
      {activeTab === "zones" ? (
        <ConfigDeliveryZonesTab
          initialZones={bootstrap.deliveryZones}
          canManage={bootstrap.canManageStorefront}
        />
      ) : null}
      {activeTab === "qr" ? (
        <ConfigQrTablesTab
          tables={bootstrap.tables}
          slug={storefront.slug}
          isPublished={storefront.isPublished}
        />
      ) : null}
    </GlassPanel>
  );
}
