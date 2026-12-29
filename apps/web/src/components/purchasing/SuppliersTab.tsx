"use client";

import { useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import { Badge, EmptyState } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { SupplierPriceListSheet } from "./SupplierPriceListSheet";
import type { PurchasingItemOptionDto, PurchasingUomDto, SupplierDto } from "./types";

type StatusFilter = "active" | "inactive" | "all";

interface SuppliersTabProps {
  suppliers: SupplierDto[];
  items: PurchasingItemOptionDto[];
  uoms: PurchasingUomDto[];
  activeLocation: { id: string; name: string };
  canManagePurchasing: boolean;
}

export function SuppliersTab({
  suppliers,
  items,
  uoms,
  activeLocation,
  canManagePurchasing,
}: SuppliersTabProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [openSupplierId, setOpenSupplierId] = useState<string | null>(null);

  const visibleSuppliers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return suppliers.filter(
      (supplier) =>
        (status === "all" || supplier.isActive === (status === "active")) &&
        [supplier.name, supplier.taxId, supplier.email].join(" ").toLowerCase().includes(needle),
    );
  }, [search, status, suppliers]);

  const openSupplier = suppliers.find((supplier) => supplier.id === openSupplierId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        itemCount={suppliers.length}
        search={{ value: search, label: "Buscar proveedor", onChange: setSearch }}
        filters={[
          {
            id: "status",
            label: "Mostrar",
            value: status,
            defaultValue: "active",
            options: [
              { value: "active", label: "Con los que compras" },
              { value: "inactive", label: "Desactivados" },
              { value: "all", label: "Todos" },
            ],
            onChange: (value) => setStatus(value as StatusFilter),
          },
        ]}
      />

      {visibleSuppliers.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
          title={
            suppliers.length === 0
              ? esMxMessages.purchasing.suppliers.empty
              : "Ningún proveedor coincide"
          }
          description={
            suppliers.length === 0
              ? "Registra a quién le compras y a qué precio."
              : "Cambia la búsqueda o quita los filtros."
          }
        />
      ) : (
        <RowList label={esMxMessages.purchasing.suppliers.title}>
          {visibleSuppliers.map((supplier) => (
            <RowButton
              key={supplier.id}
              gridClassName="md:grid-cols-[minmax(0,1fr)_auto_1rem]"
              title={supplier.name}
              subtitle={[
                formatPhone(supplier.phone) || supplier.email,
                supplier.leadDays === 1 ? "entrega en 1 día" : `entrega en ${supplier.leadDays} días`,
              ]
                .filter(Boolean)
                .join(", ")}
              onOpen={() => setOpenSupplierId(supplier.id)}
            >
              {supplier.isActive ? (
                <span className="tabular-nums text-right text-sm text-[var(--ink-secondary)]">
                  {supplier.priceEntries.length}{" "}
                  {supplier.priceEntries.length === 1 ? "producto" : "productos"}
                </span>
              ) : (
                <Badge variant="neutral" size="sm" dot>
                  Desactivado
                </Badge>
              )}
            </RowButton>
          ))}
        </RowList>
      )}

      <SupplierPriceListSheet
        key={openSupplier?.id ?? "closed"}
        supplier={openSupplier}
        items={items}
        uoms={uoms}
        activeLocation={activeLocation}
        canManagePurchasing={canManagePurchasing}
        onClose={() => setOpenSupplierId(null)}
      />
    </div>
  );
}
