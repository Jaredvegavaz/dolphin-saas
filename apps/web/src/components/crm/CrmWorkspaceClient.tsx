"use client";

import { useMemo, useState } from "react";
import { Award, ShieldAlert, Tag, Users } from "lucide-react";
import { formatNumber } from "@dolphin/i18n";
import { Badge, GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { matchesCustomerSegment } from "@/schemas/crm";
import { CouponsTab } from "./CouponsTab";
import { CustomersTab } from "./CustomersTab";
import { LoyaltyProgramTab } from "./LoyaltyProgramTab";
import type { CrmWorkspaceData } from "./types";

type CrmTabKey = "customers" | "loyalty" | "coupons";

export function CrmWorkspaceClient({ data }: { data: CrmWorkspaceData }) {
  const [activeTab, setActiveTab] = useState<CrmTabKey>("customers");
  const [customers, setCustomers] = useState(data.customers);
  const [loyaltyProgram, setLoyaltyProgram] = useState(data.loyaltyProgram);
  const [coupons, setCoupons] = useState(data.coupons);

  const serverNow = useMemo(
    () => new Date(data.serverNowIso),
    [data.serverNowIso],
  );

  const stats = useMemo(() => {
    let vipCount = 0;
    let totalPoints = 0;
    for (const c of customers) {
      if (
        matchesCustomerSegment(c, "vip", serverNow, data.activeLocation.timezone)
      ) {
        vipCount += 1;
      }
      totalPoints += c.pointsBalance;
    }
    const activeCoupons = coupons.filter((c) => c.isActive).length;
    return {
      totalCustomers: customers.length,
      vipCount,
      totalPoints,
      activeCoupons,
    };
  }, [coupons, customers, data.activeLocation.timezone, serverNow]);

  const tabItems: PillBarItem[] = [
    {
      id: "customers",
      label: "Clientes y Segmentos",
      count: stats.totalCustomers,
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "loyalty",
      label: "Programa de Lealtad",
      icon: <Award className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "coupons",
      label: "Cupones y Promociones",
      count: stats.activeCoupons,
      icon: <Tag className="h-4 w-4" aria-hidden="true" />,
    },
  ];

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
              {esMxMessages.crm.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {esMxMessages.crm.subtitle} ·{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {data.activeLocation.name}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="available" size="md" dot>
              <span className="tabular-nums">
                {formatNumber(stats.totalCustomers)} clientes
              </span>
            </Badge>
            <Badge variant="occupied" size="md">
              <span className="tabular-nums">
                {formatNumber(stats.vipCount)} VIP
              </span>
            </Badge>
            <Badge variant="neutral" size="md">
              <span className="tabular-nums">
                {formatNumber(stats.totalPoints)} pts activos
              </span>
            </Badge>
            <Badge variant="neutral" size="md">
              <span className="tabular-nums">
                {formatNumber(stats.activeCoupons)} cupones activos
              </span>
            </Badge>
          </div>
        </div>

        {!data.permissions.canEditCustomers &&
        !data.permissions.canManageLoyalty ? (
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
              Vista de solo lectura. Solicita permisos de caja o gerencia para editar clientes, puntos o promociones.
            </span>
          </GlassPanel>
        ) : null}

        <PillBar
          items={tabItems}
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as CrmTabKey)}
          ariaLabel="Módulos de CRM y lealtad"
        />

        {activeTab === "customers" ? (
          <CustomersTab
            customers={customers}
            locations={data.locations}
            activeLocation={data.activeLocation}
            permissions={data.permissions}
            serverNowIso={data.serverNowIso}
            onCustomersChange={setCustomers}
          />
        ) : null}

        {activeTab === "loyalty" ? (
          <LoyaltyProgramTab
            program={loyaltyProgram}
            canManageLoyalty={data.permissions.canManageLoyalty}
            onSaved={setLoyaltyProgram}
          />
        ) : null}

        {activeTab === "coupons" ? (
          <CouponsTab
            coupons={coupons}
            canManageLoyalty={data.permissions.canManageLoyalty}
            serverNowIso={data.serverNowIso}
            onCouponsChange={setCoupons}
          />
        ) : null}
      </GlassPanel>
    </div>
  );
}
