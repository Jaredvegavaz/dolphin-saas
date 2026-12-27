"use client";

import { useState } from "react";
import { Building2, Plus } from "lucide-react";
import { Button, EmptyState, GlassPanel } from "@dolphin/ui";
import { InventorySectionTabs } from "@/components/inventory/InventorySectionTabs";
import { BackButton, ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { CreatePoSheet } from "./CreatePoSheet";
import { PurchaseOrdersTab } from "./PurchaseOrdersTab";
import { ReorderTab } from "./ReorderTab";
import { SupplierFormDialog } from "./SupplierFormDialog";
import { SuppliersTab } from "./SuppliersTab";
import type { PurchasingWorkspaceData } from "./types";

const { orders, suppliers, reorder } = esMxMessages.purchasing;

/** What is missing first, then the orders already made. Suppliers are one step away. */
export function PurchasingWorkspaceClient({ data }: { data: PurchasingWorkspaceData }) {
  const { canManagePurchasing } = data;
  const [showsSuppliers, setShowsSuppliers] = useState(false);
  const [creating, setCreating] = useState<"order" | "supplier" | null>(null);
  // A new form every time it opens, so nothing is left from the previous one.
  const [formKey, setFormKey] = useState(0);

  const hasSuppliers = data.suppliers.some((supplier) => supplier.isActive);

  function startCreating(kind: "order" | "supplier") {
    setFormKey((key) => key + 1);
    setCreating(kind);
  }

  const plus = <Plus className="h-4 w-4" aria-hidden="true" />;
  const newSupplier = {
    label: suppliers.new,
    icon: plus,
    onSelect: () => startCreating("supplier"),
  };
  const newOrder = { label: orders.new, icon: plus, onSelect: () => startCreating("order") };

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      {showsSuppliers ? (
        <>
          <BackButton label={esMxMessages.purchasing.title} onClick={() => setShowsSuppliers(false)} />
          <ScreenHeader
            title={suppliers.title}
            primary={canManagePurchasing ? newSupplier : null}
          />
          <SuppliersTab
            suppliers={data.suppliers}
            items={data.items}
            uoms={data.uoms}
            activeLocation={data.activeLocation}
            canManagePurchasing={canManagePurchasing}
          />
        </>
      ) : (
        <>
          <ScreenHeader
            title={esMxMessages.navigation.inventory}
            primary={canManagePurchasing && hasSuppliers ? newOrder : null}
            actions={
              data.suppliers.length > 0
                ? [
                    {
                      id: "suppliers",
                      label: suppliers.title,
                      icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
                      onSelect: () => setShowsSuppliers(true),
                    },
                  ]
                : []
            }
          />
          <InventorySectionTabs active="purchasing" />

          {data.reorderGroups.length > 0 ? (
            <section aria-labelledby="reorder-title" className="flex flex-col gap-3">
              <h2
                id="reorder-title"
                className="text-lg font-semibold text-[var(--ink-primary)]"
              >
                {reorder.title}
              </h2>
              <ReorderTab
                // The suggestions change once their orders are made.
                key={data.reorderGroups.flatMap((g) => g.items.map((i) => i.itemId)).join()}
                groups={data.reorderGroups}
                suppliers={data.suppliers}
                canManagePurchasing={canManagePurchasing}
              />
            </section>
          ) : null}

          {data.purchaseOrders.length > 0 ? (
            <section aria-labelledby="orders-title" className="flex flex-col gap-3">
              <h2 id="orders-title" className="text-lg font-semibold text-[var(--ink-primary)]">
                {orders.title}
              </h2>
              <PurchaseOrdersTab
                orders={data.purchaseOrders}
                internalZones={data.internalZones}
                branchName={data.activeLocation.name}
                canManagePurchasing={canManagePurchasing}
                canReceiveGoods={data.canReceiveGoods}
              />
            </section>
          ) : data.reorderGroups.length === 0 || !hasSuppliers ? (
            <EmptyState
              icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
              title={hasSuppliers ? reorder.allGood : suppliers.empty}
              description={
                hasSuppliers
                  ? "Cuando un insumo llegue a su mínimo, aparece aquí con la cantidad sugerida."
                  : "Agrega a quién le compras. Después le haces sus pedidos desde aquí."
              }
              action={
                canManagePurchasing && !hasSuppliers ? (
                  <Button type="button" variant="primary" onClick={newSupplier.onSelect}>
                    {plus}
                    <span>{newSupplier.label}</span>
                  </Button>
                ) : undefined
              }
            />
          ) : null}
        </>
      )}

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
