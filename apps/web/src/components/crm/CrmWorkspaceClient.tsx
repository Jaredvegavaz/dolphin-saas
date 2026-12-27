"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { CouponsTab } from "./CouponsTab";
import { CustomersTab } from "./CustomersTab";
import { LoyaltyProgramTab } from "./LoyaltyProgramTab";
import type { CrmWorkspaceData } from "./types";

type CrmTab = "customers" | "loyalty" | "coupons";

const TABS: PillBarItem[] = [
  { id: "customers", label: esMxMessages.crm.title },
  { id: "loyalty", label: "Puntos" },
  { id: "coupons", label: esMxMessages.loyalty.coupons.title },
];

export function CrmWorkspaceClient({ data }: { data: CrmWorkspaceData }) {
  const { permissions } = data;
  const [tab, setTab] = useState<CrmTab>("customers");
  const [creating, setCreating] = useState(false);
  const [customers, setCustomers] = useState(data.customers);
  const [loyaltyProgram, setLoyaltyProgram] = useState(data.loyaltyProgram);
  const [coupons, setCoupons] = useState(data.coupons);

  const newLabel = {
    customers: permissions.canEditCustomers ? esMxMessages.crm.newCustomer : null,
    loyalty: null,
    coupons: permissions.canManageLoyalty ? esMxMessages.loyalty.coupons.create : null,
  }[tab];

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title={esMxMessages.crm.title}
        primary={
          newLabel
            ? {
                label: newLabel,
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setCreating(true),
              }
            : null
        }
      />

      {/* Points and coupons are set up by whoever runs the restaurant. */}
      {permissions.canManageLoyalty ? (
        <PillBar
          items={TABS}
          value={tab}
          onValueChange={(value) => setTab(value as CrmTab)}
          ariaLabel="Secciones de Clientes"
          className="max-w-full self-start"
        />
      ) : null}

      {tab === "customers" ? (
        <CustomersTab
          customers={customers}
          locations={data.locations}
          activeLocation={data.activeLocation}
          permissions={permissions}
          serverNowIso={data.serverNowIso}
          creating={creating}
          onCreatingChange={setCreating}
          onCustomersChange={setCustomers}
        />
      ) : null}

      {tab === "loyalty" ? (
        <LoyaltyProgramTab
          program={loyaltyProgram}
          canManageLoyalty={permissions.canManageLoyalty}
          onSaved={setLoyaltyProgram}
        />
      ) : null}

      {tab === "coupons" ? (
        <CouponsTab
          coupons={coupons}
          canManageLoyalty={permissions.canManageLoyalty}
          serverNowIso={data.serverNowIso}
          creating={creating}
          onCreatingChange={setCreating}
          onCouponsChange={setCoupons}
        />
      ) : null}
    </GlassPanel>
  );
}
