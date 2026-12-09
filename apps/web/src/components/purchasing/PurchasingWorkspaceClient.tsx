"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  ClipboardList,
  ShieldAlert,
  ShoppingCart,
} from "lucide-react";
import { Badge, GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { PurchaseOrdersTab } from "./PurchaseOrdersTab";
import { ReorderTab } from "./ReorderTab";
import { SuppliersTab } from "./SuppliersTab";
import type { PurchasingWorkspaceData } from "./types";

export type PurchasingTabKey = "reorder" | "orders" | "suppliers";

export function PurchasingWorkspaceClient({
  data,
}: {
  data: PurchasingWorkspaceData;
}) {
  const [activeTab, setActiveTab] = useState<PurchasingTabKey>("reorder");
  const [poFilterPreset, setPoFilterPreset] = useState<string | null>(null);

  const stats = useMemo(() => {
    const urgentTotal =
      data.reorderSummary.countsByUrgency.STOCKOUT +
      data.reorderSummary.countsByUrgency.BELOW_MIN +
      data.reorderSummary.countsByUrgency.LEAD_RISK;
    const stockouts = data.reorderSummary.countsByUrgency.STOCKOUT;
    const openOrders = data.purchaseOrders.filter(
      (po) =>
        po.state === "DRAFT" ||
        po.state === "SENT" ||
        po.state === "CONFIRMED" ||
        po.state === "PARTIAL",
    ).length;
    const activeSuppliers = data.suppliers.filter((s) => s.isActive).length;
    return { urgentTotal, stockouts, openOrders, activeSuppliers };
  }, [data.purchaseOrders, data.reorderSummary, data.suppliers]);

  const tabItems: PillBarItem[] = [
    {
      id: "reorder",
      label: esMxMessages.purchasing.tabs.reorder,
      count: stats.urgentTotal,
      icon: <ShoppingCart className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "orders",
      label: esMxMessages.purchasing.tabs.orders,
      count: stats.openOrders,
      icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "suppliers",
      label: esMxMessages.purchasing.tabs.suppliers,
      count: stats.activeSuppliers,
      icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const handleCreatedPosRedirect = () => {
    setPoFilterPreset("DRAFT");
    setActiveTab("orders");
  };

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.purchasing.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Reabasto inteligente, órdenes de compra, proveedores y recepción
              en puerta de cocina para{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {data.activeLocation.name}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                stats.stockouts > 0
                  ? "danger"
                  : stats.urgentTotal > 0
                    ? "warning"
                    : "available"
              }
              size="md"
              dot
            >
              {stats.urgentTotal} por comprar hoy
            </Badge>
            <Badge variant="occupied" size="md">
              {stats.openOrders} órdenes activas
            </Badge>
            <Badge variant="neutral" size="md">
              {stats.activeSuppliers} proveedores activos
            </Badge>
          </div>
        </div>

        {!data.canManagePurchasing ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              {data.canReceiveGoods
                ? "Modo recepción en puerta de cocina: puedes recibir mercancía de órdenes confirmadas. Crear órdenes o editar proveedores requiere rol Gerente o superior."
                : "Vista de solo lectura. Solo gerentes, cocina (en recepción) o propietarios pueden operar compras."}
            </span>
          </GlassPanel>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillBar
            items={tabItems}
            value={activeTab}
            onValueChange={(next) => setActiveTab(next as PurchasingTabKey)}
            ariaLabel="Secciones de compras"
          />
        </div>

        <div role="tabpanel" className="pt-1">
          {activeTab === "reorder" ? (
            <ReorderTab
              groups={data.reorderGroups}
              summary={data.reorderSummary}
              suppliers={data.suppliers}
              canManagePurchasing={data.canManagePurchasing}
              onGeneratedOrders={handleCreatedPosRedirect}
            />
          ) : null}

          {activeTab === "orders" ? (
            <PurchaseOrdersTab
              orders={data.purchaseOrders}
              suppliers={data.suppliers}
              items={data.items}
              uoms={data.uoms}
              internalZones={data.internalZones}
              branchName={data.activeLocation.name}
              canManagePurchasing={data.canManagePurchasing}
              canReceiveGoods={data.canReceiveGoods}
              presetStateFilter={poFilterPreset}
              onClearPresetFilter={() => setPoFilterPreset(null)}
            />
          ) : null}

          {activeTab === "suppliers" ? (
            <SuppliersTab
              suppliers={data.suppliers}
              items={data.items}
              uoms={data.uoms}
              activeLocation={data.activeLocation}
              canManagePurchasing={data.canManagePurchasing}
            />
          ) : null}
        </div>
      </GlassPanel>
    </div>
  );
}
