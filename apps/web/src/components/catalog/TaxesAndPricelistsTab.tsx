"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Percent, Tag } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, EmptyState, toast } from "@dolphin/ui";
import { seedDefaultMexicanTaxesAction } from "@/actions/catalog-taxes";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import {
  describeRuleEffect,
  formatPercentFromBps,
  PRICELIST_SCOPE_LABELS,
} from "./catalog-utils";
import type { CatalogPricelistRuleDto, CatalogWorkspaceData } from "./types";

const ROW_GRID = "md:grid-cols-[minmax(0,1fr)_auto_1rem]";

export function TaxesAndPricelistsTab({
  data,
  onEditTax,
  onEditPricelist,
}: {
  data: CatalogWorkspaceData;
  onEditTax: (taxId: string) => void;
  onEditPricelist: (pricelistId: string) => void;
}) {
  const { taxes, pricelists, activeLocation, categories, items } = data;
  const router = useRouter();
  const [seedingTaxes, setSeedingTaxes] = useState(false);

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

  function describeRules(rules: readonly CatalogPricelistRuleDto[]): string {
    if (rules.length === 0) return "Sin reglas: no cambia ningún precio";
    return rules
      .map((rule) => {
        const target = rule.targetId
          ? (targetNames.get(rule.targetId) ?? PRICELIST_SCOPE_LABELS[rule.scope])
          : PRICELIST_SCOPE_LABELS[rule.scope];
        return [
          `${target}: ${describeRuleEffect(rule)}`,
          rule.minQty > 1 ? `desde ${rule.minQty} piezas` : null,
          formatWindow(rule) || null,
        ]
          .filter(Boolean)
          .join(", ");
      })
      .join(". ");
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
          <RowList label={esMxMessages.catalog.pricelists.title}>
            {pricelists.map((list) => (
              <RowButton
                key={list.id}
                gridClassName={ROW_GRID}
                title={list.name}
                subtitle={[list.locationName, describeRules(list.rules)].filter(Boolean).join(" · ")}
                onOpen={() => onEditPricelist(list.id)}
              >
                <ActiveState isActive={list.isActive} />
              </RowButton>
            ))}
          </RowList>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="menu-taxes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="menu-taxes" className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.catalog.taxes.title}
          </h2>
          {taxes.length < 4 ? (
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
          <RowList label={esMxMessages.catalog.taxes.title}>
            {taxes.map((tax) => (
              <RowButton
                key={tax.id}
                gridClassName={ROW_GRID}
                title={tax.name}
                subtitle={[
                  tax.name.includes(formatPercentFromBps(tax.rateBps))
                    ? null
                    : formatPercentFromBps(tax.rateBps),
                  tax.priceInclude ? "Incluido en el precio" : "Se suma al precio",
                  `${tax.linkedItemCount} ${tax.linkedItemCount === 1 ? "platillo" : "platillos"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                onOpen={() => onEditTax(tax.id)}
              >
                <ActiveState isActive={tax.isActive} />
              </RowButton>
            ))}
          </RowList>
        )}
      </section>
    </div>
  );
}

function ActiveState({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <span className="hidden md:block" />
  ) : (
    <Badge variant="neutral" size="sm" dot>
      {esMxMessages.common.inactive}
    </Badge>
  );
}
