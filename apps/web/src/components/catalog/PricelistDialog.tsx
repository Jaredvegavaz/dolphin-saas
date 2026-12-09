"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PricelistScope } from "@dolphin/db";
import { toDecimal } from "@dolphin/domain";
import { Plus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
} from "@dolphin/ui";
import { upsertPricelistAction } from "@/actions/catalog-pricelists";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import {
  formatCentsToInput,
  parsePesosToCents,
  upsertPricelistSchema,
} from "@/schemas/catalog";
import { formatDateTimeLocalInput } from "./catalog-utils";
import {
  PricelistRuleCard,
  type PricelistRuleDraft,
} from "./PricelistRuleCard";
import type {
  CatalogCategoryDto,
  CatalogMenuItemDto,
  CatalogPricelistDto,
} from "./types";

const ALL_BRANCHES_SENTINEL = "__all_branches__";

function createInitialRules(
  pricelist: CatalogPricelistDto | null,
  timezone: string,
): PricelistRuleDraft[] {
  if (!pricelist || pricelist.rules.length === 0) {
    return [
      {
        key: `rule-${Date.now()}-0`,
        scope: "ALL",
        targetId: "",
        minQty: "1",
        startsAt: "",
        endsAt: "",
        computeType: "PERCENT_DISCOUNT",
        fixedPricePesos: "0.00",
        discountPercent: "15",
        isActive: true,
      },
    ];
  }
  return pricelist.rules.map((r) => ({
    key: r.id,
    id: r.id,
    scope: r.scope,
    targetId: r.targetId ?? "",
    minQty: String(r.minQty),
    startsAt: formatDateTimeLocalInput(r.startsAt, timezone),
    endsAt: formatDateTimeLocalInput(r.endsAt, timezone),
    computeType: r.computeType,
    fixedPricePesos: r.fixedPriceCents !== null ? formatCentsToInput(r.fixedPriceCents) : "0.00",
    discountPercent: r.discountBps !== null ? String(r.discountBps / 100) : "0",
    isActive: r.isActive,
  }));
}

function PricelistForm({
  pricelist,
  locations,
  defaultTimezone,
  categories,
  items,
  onClose,
}: {
  pricelist: CatalogPricelistDto | null;
  locations: LocationSummary[];
  defaultTimezone: string;
  categories: CatalogCategoryDto[];
  items: CatalogMenuItemDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(pricelist?.name ?? "");
  const [locationId, setLocationId] = useState(
    pricelist?.locationId ?? ALL_BRANCHES_SENTINEL,
  );
  const [isActive, setIsActive] = useState(pricelist?.isActive ?? true);

  const branchTimezone = useMemo(
    () => locations.find((l) => l.id === locationId)?.timezone ?? defaultTimezone,
    [defaultTimezone, locationId, locations],
  );

  const [rules, setRules] = useState<PricelistRuleDraft[]>(() =>
    createInitialRules(pricelist, branchTimezone),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const variantOptions = useMemo(
    () =>
      items.flatMap((it) =>
        it.variants.map((v) => ({ id: v.id, label: `${it.name} · ${v.name}` })),
      ),
    [items],
  );

  function defaultTargetForScope(scope: PricelistScope): string {
    if (scope === "CATEGORY") return categories[0]?.id ?? "";
    if (scope === "ITEM") return items[0]?.id ?? "";
    if (scope === "VARIANT") return variantOptions[0]?.id ?? "";
    return "";
  }

  function addRule() {
    setRules((prev) => [
      ...prev,
      {
        key: `rule-${Date.now()}-${prev.length}`,
        scope: "ALL",
        targetId: "",
        minQty: "1",
        startsAt: "",
        endsAt: "",
        computeType: "PERCENT_DISCOUNT",
        fixedPricePesos: "0.00",
        discountPercent: "10",
        isActive: true,
      },
    ]);
  }

  function updateRule(key: string, patch: Partial<PricelistRuleDraft>) {
    setRules((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function removeRule(key: string) {
    setRules((prev) => prev.filter((r) => r.key !== key));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mappedRules = [];
    for (const r of rules) {
      let fixedPriceCents: number | null = null;
      let discountBps: number | null = null;

      if (r.computeType === "FIXED") {
        fixedPriceCents = parsePesosToCents(r.fixedPricePesos);
        if (fixedPriceCents === null) {
          setErrors({ rules: "Ingresa un precio fijo válido en MXN" });
          return;
        }
      } else {
        const cleaned = r.discountPercent.trim();
        if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
          setErrors({ rules: "Ingresa un porcentaje de descuento válido (0–100)" });
          return;
        }
        discountBps = toDecimal(cleaned).mul(100).toDecimalPlaces(0).toNumber();
      }

      mappedRules.push({
        id: r.id,
        scope: r.scope,
        targetId: r.scope === "ALL" ? null : r.targetId || null,
        minQty: Number.parseFloat(r.minQty) || 1,
        startsAt: r.startsAt || null,
        endsAt: r.endsAt || null,
        computeType: r.computeType,
        fixedPriceCents,
        discountBps,
        isActive: r.isActive,
      });
    }

    const parsed = upsertPricelistSchema.safeParse({
      id: pricelist?.id,
      name,
      locationId: locationId === ALL_BRANCHES_SENTINEL ? null : locationId,
      isActive,
      rules: mappedRules,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "rules");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      toast.error(parsed.error.issues[0]?.message ?? "Revisa las reglas de precio");
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await upsertPricelistAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        pricelist
          ? `Lista "${parsed.data.name}" actualizada`
          : `Lista "${parsed.data.name}" creada`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar la lista de precios");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.pricelists.name} error={errors.name} required>
          <Input
            placeholder={esMxMessages.catalog.pricelists.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField label={esMxMessages.catalog.pricelists.branchScope}>
          <Select value={locationId} onValueChange={setLocationId} disabled={submitting}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_BRANCHES_SENTINEL}>
                {esMxMessages.branchSwitcher.allBranches}
              </SelectItem>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>
                  {loc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)]">
        <span>Lista de precios activa</span>
        <Switch checked={isActive} onCheckedChange={setIsActive} disabled={submitting} />
      </label>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            Reglas de precio y vigencia
          </span>
          <Button type="button" variant="glass" size="sm" shape="control" disabled={submitting} onClick={addRule}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Agregar regla</span>
          </Button>
        </div>

        {rules.map((rule) => {
          const targets =
            rule.scope === "CATEGORY"
              ? categories.map((c) => ({ id: c.id, label: c.name }))
              : rule.scope === "ITEM"
                ? items.map((i) => ({ id: i.id, label: i.name }))
                : rule.scope === "VARIANT"
                  ? variantOptions
                  : [];

          return (
            <PricelistRuleCard
              key={rule.key}
              rule={rule}
              targets={targets}
              defaultTargetForScope={defaultTargetForScope}
              canDelete={rules.length > 1}
              disabled={submitting}
              onUpdate={(patch) => updateRule(rule.key, patch)}
              onRemove={() => removeRule(rule.key)}
            />
          );
        })}

        {errors.rules ? (
          <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">{errors.rules}</p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PricelistDialog({
  open,
  onOpenChange,
  pricelist,
  locations,
  defaultTimezone,
  categories,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pricelist: CatalogPricelistDto | null;
  locations: LocationSummary[];
  defaultTimezone: string;
  categories: CatalogCategoryDto[];
  items: CatalogMenuItemDto[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {pricelist ? esMxMessages.catalog.pricelists.edit : esMxMessages.catalog.pricelists.new}
          </DialogTitle>
          <DialogDescription>
            Aplica descuentos por horario (Happy Hour), sucursal, categoría, platillo o cantidad mínima.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <PricelistForm
            key={pricelist?.id ?? "new"}
            pricelist={pricelist}
            locations={locations}
            defaultTimezone={defaultTimezone}
            categories={categories}
            items={items}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
