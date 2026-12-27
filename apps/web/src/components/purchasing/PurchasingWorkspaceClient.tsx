"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { GlassPanel, PillBar, type PillBarItem } from "@dolphin/ui";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { CreatePoSheet } from "./CreatePoSheet";
import { PurchaseOrdersTab } from "./PurchaseOrdersTab";
import { ReorderTab } from "./ReorderTab";
import { SupplierFormDialog } from "./SupplierFormDialog";
import { SuppliersTab } from "./SuppliersTab";
import type { PurchasingWorkspaceData } from "./types";

type PurchasingTab = "reorder" | "orders" | "suppliers";

export function PurchasingWorkspaceClient({ data }: { data: PurchasingWorkspaceData }) {
  const { canManagePurchasing } = data;
  const [tab, setTab] = useState<PurchasingTab>("reorder");
  const [creating, setCreating] = useState<"order" | "supplier" | null>(null);
  // A new form every time it opens, so nothing is left from the previous one.
  const [formKey, setFormKey] = useState(0);

  const { STOCKOUT, BELOW_MIN, LEAD_RISK } = data.reorderSummary.countsByUrgency;
  const tabs: PillBarItem[] = [
    {
      id: "reorder",
      label: esMxMessages.purchasing.tabs.reorder,
      count: STOCKOUT + BELOW_MIN + LEAD_RISK || undefined,
    },
    { id: "orders", label: esMxMessages.purchasing.tabs.orders },
    { id: "suppliers", label: esMxMessages.purchasing.tabs.suppliers },
  ];

  function startCreating(kind: "order" | "supplier") {
    setFormKey((key) => key + 1);
    setCreating(kind);
  }

  const plus = <Plus className="h-4 w-4" aria-hidden="true" />;
  const primaryByTab = {
    reorder: null,
    orders: {
      label: esMxMessages.purchasing.orders.new,
      icon: plus,
      onSelect: () => startCreating("order"),
    },
    suppliers: {
      label: esMxMessages.purchasing.suppliers.new,
      icon: plus,
      onSelect: () => startCreating("supplier"),
    },
  };

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title={esMxMessages.purchasing.title}
        primary={canManagePurchasing ? primaryByTab[tab] : null}
      />

      <PillBar
        items={tabs}
        value={tab}
        onValueChange={(next) => setTab(next as PurchasingTab)}
        ariaLabel="Secciones de Compras"
        className="max-w-full self-start"
      />

      {!canManagePurchasing ? (
        <p className="text-sm text-[var(--ink-secondary)]">
          {data.canReceiveGoods
            ? "Puedes recibir mercancía. Los pedidos y los proveedores los cambia un gerente."
            : "Solo puedes consultar. Los pedidos y los proveedores los cambia un gerente."}
        </p>
      ) : null}

      {tab === "reorder" ? (
        <ReorderTab
          groups={data.reorderGroups}
          suppliers={data.suppliers}
          canManagePurchasing={canManagePurchasing}
          onGeneratedOrders={() => setTab("orders")}
        />
      ) : null}

      {tab === "orders" ? (
        <PurchaseOrdersTab
          orders={data.purchaseOrders}
          internalZones={data.internalZones}
          branchName={data.activeLocation.name}
          canManagePurchasing={canManagePurchasing}
          canReceiveGoods={data.canReceiveGoods}
        />
      ) : null}

      {tab === "suppliers" ? (
        <SuppliersTab
          suppliers={data.suppliers}
          items={data.items}
          uoms={data.uoms}
          activeLocation={data.activeLocation}
          canManagePurchasing={canManagePurchasing}
        />
      ) : null}

      <CreatePoSheet
        key={`order-${formKey}`}
        open={creating === "order"}
        onOpenChange={(open) => setCreating(open ? "order" : null)}
        suppliers={data.suppliers}
        items={data.items}
        uoms={data.uoms}
      />
      <SupplierFormDialog
        key={`supplier-${formKey}`}
        open={creating === "supplier"}
        supplier={null}
        onOpenChange={(open) => setCreating(open ? "supplier" : null)}
      />
    </GlassPanel>
  );
}
