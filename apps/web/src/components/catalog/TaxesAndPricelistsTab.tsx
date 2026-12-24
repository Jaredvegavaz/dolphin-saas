"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Percent, Tag } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, EmptyState, GlassPanel, Switch, toast } from "@dolphin/ui";
import { togglePricelistActiveAction } from "@/actions/catalog-pricelists";
import { seedDefaultMexicanTaxesAction, toggleTaxActiveAction } from "@/actions/catalog-taxes";
import { esMxMessages } from "@/lib/i18n";
import {
  describeRuleEffect,
  formatPercentFromBps,
  PRICELIST_SCOPE_LABELS,
} from "./catalog-utils";
import type { CatalogPricelistRuleDto, CatalogWorkspaceData } from "./types";

type ToggleResult = { ok: true; data: { isActive: boolean } } | { ok: false; error: string };

export function TaxesAndPricelistsTab({
  data,
  onEditTax,
  onEditPricelist,
}: {
  data: CatalogWorkspaceData;
  onEditTax: (taxId: string) => void;
  onEditPricelist: (pricelistId: string) => void;
}) {
  const { taxes, pricelists, activeLocation, categories, items, canManageCatalog } = data;
  const router = useRouter();
  const [seedingTaxes, setSeedingTaxes] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const targetNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories) map.set(category.id, category.name);
    for (const item of items) {
      map.set(item.id, item.name);
      for (const v of item.variants) map.set(v.id, `${item.name} · ${v.name}`);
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
          ? `Se agregaron ${res.data.createdCount} impuestos de México`
          : "Los impuestos de México ya están registrados",
      );
      router.refresh();
    } catch {
      toast.error("No pudimos cargar los impuestos de México");
    } finally {
      setSeedingTaxes(false);
    }
  }

  async function handleToggle(
    row: { id: string; name: string },
    action: () => Promise<ToggleResult>,
  ) {
    setBusyId(row.id);
    try {
      const res = await action();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${row.name}: ${res.data.isActive ? "activo" : "inactivo"}`);
      router.refresh();
    } catch {
      toast.error("No pudimos guardar el cambio");
    } finally {
      setBusyId(null);
    }
  }

  function formatWindow(rule: CatalogPricelistRuleDto): string {
    const format = (iso: string) =>
      formatDateInTimezone(iso, activeLocation.timezone, { dateStyle: "short", timeStyle: "short" });
    return [
      rule.startsAt ? `desde ${format(rule.startsAt)}` : null,
      rule.endsAt ? `hasta ${format(rule.endsAt)}` : null,
    ]
      .filter(Boolean)
      .join(" ");
  }

  /** On/off and edit for managers; everyone else only sees what is turned off. */
  function renderControls(
    row: { id: string; name: string; isActive: boolean },
    action: () => Promise<ToggleResult>,
    onEdit: () => void,
  ) {
    if (!canManageCatalog) {
      return row.isActive ? null : (
        <Badge variant="neutral" size="sm" dot>
          {esMxMessages.common.inactive}
        </Badge>
      );
    }
    return (
      <div className="flex shrink-0 items-center gap-1">
        <Switch
          checked={row.isActive}
          disabled={busyId === row.id}
          onCheckedChange={() => handleToggle(row, action)}
          aria-label={`${row.name}: activo`}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          shape="control"
          onClick={onEdit}
          aria-label={`Editar ${row.name}`}
        >
          <Pencil className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="menu-pricelists">
        <div>
          <h2 id="menu-pricelists" className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.catalog.pricelists.title}
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Descuentos y precios especiales por fecha, sucursal o cantidad.
          </p>
        </div>

        {pricelists.length === 0 ? (
          <EmptyState
            icon={<Tag className="h-6 w-6" aria-hidden="true" />}
            title="Sin listas de precios"
            description="Todo se vende al precio de cada platillo."
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {pricelists.map((list) => (
              <li key={list.id}>
                <GlassPanel plane={1} radius="card" className="flex h-full flex-col gap-2 py-3 pr-2 pl-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                        {list.name}
                      </h3>
                      <p className="text-sm text-[var(--ink-secondary)]">
                        {list.locationName ?? esMxMessages.branchSwitcher.allBranches}
                      </p>
                    </div>
                    {renderControls(
                      list,
                      () =>
                        togglePricelistActiveAction({
                          pricelistId: list.id,
                          isActive: !list.isActive,
                        }),
                      () => onEditPricelist(list.id),
                    )}
                  </div>

                  <ul className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-2 pr-2">
                    {list.rules.length === 0 ? (
                      <li className="text-sm text-[var(--ink-secondary)]">
                        Sin reglas: no cambia ningún precio.
                      </li>
                    ) : null}
                    {list.rules.map((rule) => {
                      const target = rule.targetId
                        ? (targetNames.get(rule.targetId) ?? PRICELIST_SCOPE_LABELS[rule.scope])
                        : PRICELIST_SCOPE_LABELS[rule.scope];
                      const conditions = [
                        rule.minQty > 1 ? `desde ${rule.minQty} piezas` : null,
                        formatWindow(rule) || null,
                      ].filter(Boolean);
                      return (
                        <li key={rule.id} className="tabular-nums text-sm text-[var(--ink-primary)]">
                          {target}: <span className="font-medium">{describeRuleEffect(rule)}</span>
                          {conditions.length > 0 ? (
                            <span className="text-[var(--ink-secondary)]">
                              , {conditions.join(", ")}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </GlassPanel>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="menu-taxes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="menu-taxes" className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.catalog.taxes.title}
          </h2>
          {canManageCatalog && taxes.length < 4 ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              loading={seedingTaxes}
              onClick={handleSeedMexicanTaxes}
            >
              Cargar impuestos de México
            </Button>
          ) : null}
        </div>

        {taxes.length === 0 ? (
          <EmptyState
            icon={<Percent className="h-6 w-6" aria-hidden="true" />}
            title="Sin impuestos registrados"
            description="Carga los de México o crea los tuyos. Sin impuestos no puedes facturar bien."
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {taxes.map((tax) => (
              <li key={tax.id}>
                <GlassPanel
                  plane={1}
                  radius="card"
                  className="flex h-full items-center justify-between gap-3 py-3 pr-2 pl-4"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="text-base font-semibold text-[var(--ink-primary)]">{tax.name}</h3>
                    <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
                      {[
                        tax.name.includes(formatPercentFromBps(tax.rateBps))
                          ? null
                          : formatPercentFromBps(tax.rateBps),
                        tax.priceInclude ? "Incluido en el precio" : "Se suma al precio",
                        `${tax.linkedItemCount} ${tax.linkedItemCount === 1 ? "platillo" : "platillos"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {renderControls(
                    tax,
                    () => toggleTaxActiveAction({ taxId: tax.id, isActive: !tax.isActive }),
                    () => onEditTax(tax.id),
                  )}
                </GlassPanel>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
