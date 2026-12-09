"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Percent, Plus, Sparkles, Tag } from "lucide-react";
import { formatCentsToMxn, formatDateInTimezone } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import { togglePricelistActiveAction } from "@/actions/catalog-pricelists";
import {
  seedDefaultMexicanTaxesAction,
  toggleTaxActiveAction,
} from "@/actions/catalog-taxes";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import {
  formatPercentFromBps,
  PRICELIST_SCOPE_LABELS,
  TAX_CATEGORY_LABELS,
} from "./catalog-utils";
import { PricelistDialog } from "./PricelistDialog";
import { TaxDialog } from "./TaxDialog";
import type {
  CatalogCategoryDto,
  CatalogMenuItemDto,
  CatalogPricelistDto,
  CatalogTaxDto,
} from "./types";

export function TaxesAndPricelistsTab({
  taxes,
  pricelists,
  locations,
  activeLocation,
  categories,
  items,
  canManageCatalog,
}: {
  taxes: CatalogTaxDto[];
  pricelists: CatalogPricelistDto[];
  locations: LocationSummary[];
  activeLocation: LocationSummary;
  categories: CatalogCategoryDto[];
  items: CatalogMenuItemDto[];
  canManageCatalog: boolean;
}) {
  const router = useRouter();
  const [taxDialogOpen, setTaxDialogOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<CatalogTaxDto | null>(null);
  const [pricelistDialogOpen, setPricelistDialogOpen] = useState(false);
  const [editingPricelist, setEditingPricelist] = useState<CatalogPricelistDto | null>(null);
  const [seedingTaxes, setSeedingTaxes] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const targetNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    for (const it of items) {
      map.set(it.id, it.name);
      for (const v of it.variants) map.set(v.id, `${it.name} · ${v.name}`);
    }
    return map;
  }, [categories, items]);

  async function handleSeedMexicanTaxes() {
    setSeedingTaxes(true);
    try {
      const res = await seedDefaultMexicanTaxesAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.createdCount > 0
          ? `Se agregaron ${res.data.createdCount} impuestos predeterminados de México`
          : "Los impuestos base ya están registrados",
      );
      router.refresh();
    } catch {
      toast.error("No pudimos cargar los impuestos predeterminados");
    } finally {
      setSeedingTaxes(false);
    }
  }

  async function handleToggleTax(tax: CatalogTaxDto) {
    setBusyId(tax.id);
    try {
      const res = await toggleTaxActiveAction({ taxId: tax.id, isActive: !tax.isActive });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.data.isActive ? `"${tax.name}" activado` : `"${tax.name}" desactivado`);
      router.refresh();
    } catch {
      toast.error("No pudimos actualizar el impuesto");
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePricelist(pl: CatalogPricelistDto) {
    setBusyId(pl.id);
    try {
      const res = await togglePricelistActiveAction({
        pricelistId: pl.id,
        isActive: !pl.isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.data.isActive ? `"${pl.name}" activada` : `"${pl.name}" desactivada`);
      router.refresh();
    } catch {
      toast.error("No pudimos actualizar la lista de precios");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              {esMxMessages.catalog.taxes.title}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              IVA 16%, zona fronteriza 8%, IEPS en cascada y claves SAT para CFDI 4.0.
            </p>
          </div>

          {canManageCatalog ? (
            <div className="flex flex-wrap items-center gap-2">
              {taxes.length < 4 ? (
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  shape="control"
                  loading={seedingTaxes}
                  onClick={handleSeedMexicanTaxes}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Cargar presets México</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingTax(null);
                  setTaxDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.catalog.taxes.new}</span>
              </Button>
            </div>
          ) : null}
        </div>

        {taxes.length === 0 ? (
          <EmptyState
            icon={<Percent className="h-6 w-6" aria-hidden="true" />}
            title="Sin impuestos registrados"
            description="Carga los presets fiscales de México o crea tus tasas personalizadas."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {taxes.map((tax) => (
              <GlassPanel key={tax.id} plane={1} radius="card" className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-[var(--ink-primary)]">
                        {tax.name}
                      </span>
                      <Badge variant="occupied" size="sm">
                        {formatPercentFromBps(tax.rateBps)}
                      </Badge>
                    </div>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {tax.code} · {TAX_CATEGORY_LABELS[tax.taxCategory]} · SAT {tax.satTaxCode} ({tax.satFactorType})
                    </span>
                  </div>

                  <StatusPill variant={tax.isActive ? "available" : "neutral"}>
                    {tax.isActive ? esMxMessages.common.active : esMxMessages.common.inactive}
                  </StatusPill>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral" size="sm">
                      {tax.priceInclude
                        ? esMxMessages.catalog.taxes.priceIncludesTax
                        : esMxMessages.catalog.taxes.pricePlusTax}
                    </Badge>
                    {tax.includeBaseAmount ? (
                      <Badge variant="warning" size="sm">
                        Cascada en base
                      </Badge>
                    ) : null}
                    <Badge variant="neutral" size="sm">
                      {tax.linkedItemCount} platillos
                    </Badge>
                  </div>

                  {canManageCatalog ? (
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={tax.isActive}
                        disabled={busyId === tax.id}
                        onCheckedChange={() => handleToggleTax(tax)}
                        aria-label={`Activar o desactivar ${tax.name}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="control"
                        onClick={() => {
                          setEditingTax(tax);
                          setTaxDialogOpen(true);
                        }}
                        aria-label={`Editar ${tax.name}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </GlassPanel>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              {esMxMessages.catalog.pricelists.title}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Tarifas por sucursal, Happy Hour con vigencia horaria y precios fijos por cantidad.
            </p>
          </div>

          {canManageCatalog ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingPricelist(null);
                setPricelistDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.catalog.pricelists.new}</span>
            </Button>
          ) : null}
        </div>

        {pricelists.length === 0 ? (
          <EmptyState
            icon={<Tag className="h-6 w-6" aria-hidden="true" />}
            title="Sin listas de precios"
            description="Crea promociones temporales, precios por sucursal o descuentos por volumen."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {pricelists.map((pl) => (
              <GlassPanel key={pl.id} plane={1} radius="card" className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-base font-semibold text-[var(--ink-primary)]">
                      {pl.name}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {pl.locationName ?? esMxMessages.branchSwitcher.allBranches}
                    </span>
                  </div>
                  <StatusPill variant={pl.isActive ? "available" : "neutral"}>
                    {pl.isActive ? esMxMessages.common.active : esMxMessages.common.inactive}
                  </StatusPill>
                </div>

                <div className="flex flex-col gap-1.5">
                  {pl.rules.map((rule) => {
                    const targetLabel = rule.targetId
                      ? targetNameMap.get(rule.targetId) ?? "Elemento"
                      : PRICELIST_SCOPE_LABELS[rule.scope];
                    const effectLabel =
                      rule.computeType === "FIXED" && rule.fixedPriceCents !== null
                        ? `Precio fijo ${formatCentsToMxn(rule.fixedPriceCents)}`
                        : `-${formatPercentFromBps(rule.discountBps ?? 0)}`;
                    const timeWindow =
                      rule.startsAt || rule.endsAt
                        ? ` · ${rule.startsAt ? formatDateInTimezone(rule.startsAt, activeLocation.timezone, { dateStyle: "short", timeStyle: "short" }) : "Ahora"} – ${rule.endsAt ? formatDateInTimezone(rule.endsAt, activeLocation.timezone, { dateStyle: "short", timeStyle: "short" }) : "Sin fin"}`
                        : "";

                    return (
                      <div
                        key={rule.id}
                        className="tabular-nums rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
                      >
                        <span className="font-medium">{PRICELIST_SCOPE_LABELS[rule.scope]}:</span>{" "}
                        <span>{targetLabel}</span> ·{" "}
                        <span className="font-semibold text-[var(--accent-secondary)]">{effectLabel}</span>
                        {rule.minQty > 1 ? ` (mín. ${rule.minQty})` : ""}
                        <span className="text-[var(--ink-secondary)]">{timeWindow}</span>
                      </div>
                    );
                  })}
                </div>

                {canManageCatalog ? (
                  <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                    <Switch
                      checked={pl.isActive}
                      disabled={busyId === pl.id}
                      onCheckedChange={() => handleTogglePricelist(pl)}
                      aria-label={`Activar o desactivar ${pl.name}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      shape="control"
                      onClick={() => {
                        setEditingPricelist(pl);
                        setPricelistDialogOpen(true);
                      }}
                      aria-label={`Editar ${pl.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </GlassPanel>
            ))}
          </div>
        )}
      </section>

      {canManageCatalog ? (
        <>
          <TaxDialog
            open={taxDialogOpen}
            onOpenChange={setTaxDialogOpen}
            tax={editingTax}
          />
          <PricelistDialog
            open={pricelistDialogOpen}
            onOpenChange={setPricelistDialogOpen}
            pricelist={editingPricelist}
            locations={locations}
            defaultTimezone={activeLocation.timezone}
            categories={categories}
            items={items}
          />
        </>
      ) : null}
    </div>
  );
}
