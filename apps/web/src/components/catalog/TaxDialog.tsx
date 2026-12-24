"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TaxCategory } from "@dolphin/db";
import { toDecimal } from "@dolphin/domain";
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
import { upsertTaxAction } from "@/actions/catalog-taxes";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { upsertTaxSchema } from "@/schemas/catalog";
import { TAX_CATEGORY_LABELS } from "./catalog-utils";
import type { CatalogTaxDto } from "./types";

const TAX_CATEGORIES: readonly TaxCategory[] = ["IVA", "IEPS", "ISH", "OTHER"];
const SAT_FACTORS = ["TASA", "CUOTA", "EXENTO"] as const;

const QUICK_TAX_PRESETS = [
  {
    label: "IVA 16%",
    code: "IVA_16",
    name: "IVA 16%",
    receiptLabel: "IVA 16%",
    taxCategory: "IVA" as TaxCategory,
    ratePercent: "16",
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: "20",
    satTaxCode: "002",
  },
  {
    label: "Frontera 8%",
    code: "IVA_8",
    name: "IVA 8% Frontera",
    receiptLabel: "IVA 8%",
    taxCategory: "IVA" as TaxCategory,
    ratePercent: "8",
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: "20",
    satTaxCode: "002",
  },
  {
    label: "IEPS 8% cascada",
    code: "IEPS_8",
    name: "IEPS 8% (Cascada)",
    receiptLabel: "IEPS 8%",
    taxCategory: "IEPS" as TaxCategory,
    ratePercent: "8",
    priceInclude: true,
    includeBaseAmount: true,
    isBaseAffected: false,
    sequence: "10",
    satTaxCode: "003",
  },
  {
    label: "IVA 0%",
    code: "IVA_0",
    name: "IVA 0%",
    receiptLabel: "IVA 0%",
    taxCategory: "IVA" as TaxCategory,
    ratePercent: "0",
    priceInclude: true,
    includeBaseAmount: false,
    isBaseAffected: true,
    sequence: "20",
    satTaxCode: "002",
  },
] as const;

const MORE_FIELDS = ["receiptLabel", "code", "satTaxCode", "satFactorType", "sequence"] as const;

/** "IVA 16%" becomes "IVA_16". */
function codeFromName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

function TaxForm({ tax, onClose }: { tax: CatalogTaxDto | null; onClose: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState(tax?.code ?? "");
  const [name, setName] = useState(tax?.name ?? "");
  const [receiptLabel, setReceiptLabel] = useState(tax?.receiptLabel ?? "");
  const [taxCategory, setTaxCategory] = useState<TaxCategory>(tax?.taxCategory ?? "IVA");
  const [ratePercent, setRatePercent] = useState(
    tax ? String(tax.rateBps / 100) : "16",
  );
  const [sequence, setSequence] = useState(String(tax?.sequence ?? 20));
  const [satTaxCode, setSatTaxCode] = useState(tax?.satTaxCode ?? "002");
  const [satFactorType, setSatFactorType] = useState<string>(tax?.satFactorType ?? "TASA");
  const [priceInclude, setPriceInclude] = useState(tax?.priceInclude ?? true);
  const [includeBaseAmount, setIncludeBaseAmount] = useState(tax?.includeBaseAmount ?? false);
  const [isBaseAffected, setIsBaseAffected] = useState(tax?.isBaseAffected ?? true);
  const [isActive, setIsActive] = useState(tax?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function applyPreset(preset: (typeof QUICK_TAX_PRESETS)[number]) {
    setCode(preset.code);
    setName(preset.name);
    setReceiptLabel(preset.receiptLabel);
    setTaxCategory(preset.taxCategory);
    setRatePercent(preset.ratePercent);
    setPriceInclude(preset.priceInclude);
    setIncludeBaseAmount(preset.includeBaseAmount);
    setIsBaseAffected(preset.isBaseAffected);
    setSequence(preset.sequence);
    setSatTaxCode(preset.satTaxCode);
    setSatFactorType("TASA");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let rateBps = -1;
    try {
      const cleaned = ratePercent.trim();
      if (/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
        rateBps = toDecimal(cleaned).mul(100).toDecimalPlaces(0).toNumber();
      }
    } catch {
      rateBps = -1;
    }

    if (rateBps < 0) {
      setErrors({ rateBps: "Ingresa una tasa válida en % (ej. 16 o 26.5)" });
      return;
    }

    const parsed = upsertTaxSchema.safeParse({
      id: tax?.id,
      code: code.trim() || codeFromName(name),
      name,
      receiptLabel: receiptLabel.trim() || name.trim().slice(0, 32),
      taxCategory,
      rateBps,
      priceInclude,
      includeBaseAmount,
      isBaseAffected,
      sequence: Number.parseInt(sequence, 10) || 20,
      satTaxCode,
      satFactorType,
      isActive,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await upsertTaxAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        tax ? `Impuesto "${parsed.data.name}" actualizado` : `Impuesto "${parsed.data.name}" creado`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar el impuesto");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      {!tax ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Usar uno común:</span>
          {QUICK_TAX_PRESETS.map((preset) => (
            <Button
              key={preset.code}
              type="button"
              variant="glass"
              size="sm"
              shape="control"
              disabled={submitting}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={esMxMessages.catalog.taxes.name} error={errors.name} required>
          <Input
            placeholder="IVA 16%"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
          />
        </FormField>
        <FormField label={esMxMessages.catalog.taxes.rateBps} error={errors.rateBps} required>
          <Input
            tabularNums
            inputMode="decimal"
            placeholder="16"
            value={ratePercent}
            onChange={(e) => setRatePercent(e.target.value)}
            disabled={submitting}
          />
        </FormField>
        <FormField label="Tipo">
          <Select value={taxCategory} onValueChange={(v) => setTaxCategory(v as TaxCategory)} disabled={submitting}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TAX_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {TAX_CATEGORY_LABELS[cat]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <div className="grid gap-1">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>{esMxMessages.catalog.taxes.priceIncludesTax}</span>
          <Switch checked={priceInclude} onCheckedChange={setPriceInclude} disabled={submitting} />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>Impuesto activo</span>
          <Switch checked={isActive} onCheckedChange={setIsActive} disabled={submitting} />
        </label>
      </div>

      <MoreOptions
        hint="Ticket, claves del SAT y orden de cálculo"
        hasErrors={MORE_FIELDS.some((field) => Boolean(errors[field]))}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Etiqueta en ticket" error={errors.receiptLabel}>
            <Input
              placeholder="Igual que el nombre"
              value={receiptLabel}
              onChange={(e) => setReceiptLabel(e.target.value)}
              disabled={submitting}
            />
          </FormField>
          <FormField label="Código interno" error={errors.code} hint="Se llena solo con el nombre">
            <Input
              placeholder="IVA_16"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              disabled={submitting}
            />
          </FormField>
          <FormField label="Clave SAT (002/003)" error={errors.satTaxCode}>
            <Input
              tabularNums
              maxLength={3}
              value={satTaxCode}
              onChange={(e) => setSatTaxCode(e.target.value)}
              disabled={submitting}
            />
          </FormField>
          <FormField label="Tipo factor SAT">
            <Select value={satFactorType} onValueChange={setSatFactorType} disabled={submitting}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SAT_FACTORS.map((factor) => (
                  <SelectItem key={factor} value={factor}>
                    {factor}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Orden de cálculo">
            <Input
              tabularNums
              type="number"
              min={0}
              max={9999}
              value={sequence}
              onChange={(e) => setSequence(e.target.value)}
              disabled={submitting}
            />
          </FormField>
        </div>
        <div className="grid gap-1">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
            <span>Los siguientes impuestos se calculan también sobre este (IEPS)</span>
            <Switch checked={includeBaseAmount} onCheckedChange={setIncludeBaseAmount} disabled={submitting} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
            <span>Se calcula también sobre los impuestos anteriores (IVA sobre IEPS)</span>
            <Switch checked={isBaseAffected} onCheckedChange={setIsBaseAffected} disabled={submitting} />
          </label>
        </div>
      </MoreOptions>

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

export function TaxDialog({
  open,
  onOpenChange,
  tax,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tax: CatalogTaxDto | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {tax ? "Editar impuesto" : esMxMessages.catalog.taxes.new}
          </DialogTitle>
          <DialogDescription>
            Aplícalo después a cada platillo, en sus opciones.
          </DialogDescription>
        </DialogHeader>
        {open ? <TaxForm key={tax?.id ?? "new"} tax={tax} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
