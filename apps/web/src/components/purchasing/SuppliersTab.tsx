"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ListChecks,
  Pencil,
  Plus,
  Power,
  Search,
} from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { toggleSupplierActiveAction } from "@/actions/purchasing-suppliers";
import { esMxMessages } from "@/lib/i18n";
import { SupplierFormDialog } from "./SupplierFormDialog";
import { SupplierPriceListSheet } from "./SupplierPriceListSheet";
import type {
  PurchasingItemOptionDto,
  PurchasingUomDto,
  SupplierDto,
} from "./types";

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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierDto | null>(
    null,
  );
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [dialogSeed, setDialogSeed] = useState(0);
  const [priceListSupplierId, setPriceListSupplierId] = useState<string | null>(
    null,
  );

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (!showInactive && !s.isActive) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.taxId?.toLowerCase().includes(q) ?? false) ||
        (s.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [search, showInactive, suppliers]);

  const priceListSupplier = useMemo(
    () => suppliers.find((s) => s.id === priceListSupplierId) ?? null,
    [priceListSupplierId, suppliers],
  );

  const handleToggleActive = (sup: SupplierDto) => {
    startTransition(async () => {
      const res = await toggleSupplierActiveAction({
        id: sup.id,
        isActive: !sup.isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.isActive
          ? `${sup.name} reactivado`
          : `${sup.name} desactivado`,
      );
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar proveedor o RFC..."
              className="pl-9"
              aria-label="Buscar proveedor"
            />
          </div>

          <Button
            variant={showInactive ? "brand" : "glass"}
            size="sm"
            onClick={() => setShowInactive((v) => !v)}
          >
            {showInactive ? "Mostrando inactivos" : "Ver inactivos"}
          </Button>
        </div>

        {canManagePurchasing ? (
          <Button
            variant="primary"
            onClick={() => {
              setEditingSupplier(null);
              setDialogSeed((s) => s + 1);
              setCreateDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.purchasing.suppliers.new}</span>
          </Button>
        ) : null}
      </div>

      {filteredSuppliers.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-4">
          <EmptyState
            icon={<Building2 className="h-7 w-7" />}
            title={esMxMessages.purchasing.suppliers.empty}
            description="Registra tus proveedores de abastos, carnes, mariscos o bebidas y asigna sus listas de precios."
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredSuppliers.map((sup) => (
            <GlassPanel
              key={sup.id}
              plane={1}
              radius="card"
              className="flex flex-col justify-between gap-3.5 p-4 sm:p-5"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                        {sup.name}
                      </h2>
                      <StatusPill
                        variant={sup.isActive ? "available" : "neutral"}
                        size="sm"
                      >
                        {sup.isActive ? "Activo" : "Inactivo"}
                      </StatusPill>
                    </div>
                    {sup.taxId ? (
                      <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                        RFC: {sup.taxId}
                      </p>
                    ) : null}
                  </div>

                  <Badge variant="occupied" size="sm">
                    {sup.priceEntries.length} precios
                  </Badge>
                </div>

                <div className="tabular-nums flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                  <span>Crédito: {sup.paymentDays} días</span>
                  <span>Entrega: {sup.leadDays} días</span>
                  <span>Órdenes: {sup.poCount}</span>
                </div>

                {sup.phone || sup.email ? (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {[sup.phone, sup.email].filter(Boolean).join(" · ")}
                  </p>
                ) : null}

                {sup.notes ? (
                  <p className="text-xs text-[var(--ink-muted)]">{sup.notes}</p>
                ) : null}

                {sup.priceEntries.length > 0 ? (
                  <div className="mt-1 flex flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] p-2.5">
                    {sup.priceEntries.slice(0, 3).map((pe) => (
                      <div
                        key={pe.id}
                        className="tabular-nums flex items-center justify-between text-xs"
                      >
                        <span className="truncate text-[var(--ink-primary)]">
                          {pe.itemName}
                        </span>
                        <span className="shrink-0 font-medium text-[var(--ink-secondary)]">
                          {formatCentsToMxn(pe.unitPriceCents)} /{" "}
                          {pe.purchaseUomSymbol}
                        </span>
                      </div>
                    ))}
                    {sup.priceEntries.length > 3 ? (
                      <span className="text-xs text-[var(--ink-muted)]">
                        +{sup.priceEntries.length - 3} insumos más
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => setPriceListSupplierId(sup.id)}
                >
                  <ListChecks className="h-4 w-4" aria-hidden="true" />
                  <span>Lista de precios</span>
                </Button>

                {canManagePurchasing ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingSupplier(sup);
                        setDialogSeed((s) => s + 1);
                        setCreateDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Editar</span>
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleToggleActive(sup)}
                    >
                      <Power className="h-4 w-4" aria-hidden="true" />
                      <span>{sup.isActive ? "Desactivar" : "Reactivar"}</span>
                    </Button>
                  </>
                ) : null}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      <SupplierFormDialog
        key={`${editingSupplier?.id ?? "new"}-${dialogSeed}`}
        open={createDialogOpen}
        supplier={editingSupplier}
        onOpenChange={(next) => {
          setCreateDialogOpen(next);
          if (!next) setEditingSupplier(null);
        }}
      />

      <SupplierPriceListSheet
        key={priceListSupplier?.id ?? "closed"}
        supplier={priceListSupplier}
        items={items}
        uoms={uoms}
        activeLocation={activeLocation}
        canManagePurchasing={canManagePurchasing}
        onClose={() => setPriceListSupplierId(null)}
      />
    </div>
  );
}
