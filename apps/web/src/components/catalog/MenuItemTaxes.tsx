import { Checkbox } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import type { CatalogTaxDto } from "./types";

export function MenuItemTaxes({
  taxes,
  selectedTaxIds,
  disabled,
  onToggle,
}: {
  taxes: CatalogTaxDto[];
  selectedTaxIds: string[];
  disabled: boolean;
  onToggle: (taxId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
        {esMxMessages.catalog.taxes.taxApplied}
      </h3>
      {taxes.length === 0 ? (
        <p className="text-xs text-[var(--ink-secondary)]">
          No hay impuestos configurados. Agrega impuestos en la pestaña &ldquo;Impuestos y Listas de Precios&rdquo;.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {taxes.filter((t) => t.isActive || selectedTaxIds.includes(t.id)).map((tax) => (
            <label
              key={tax.id}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2 text-sm text-[var(--ink-primary)]"
            >
              <Checkbox
                checked={selectedTaxIds.includes(tax.id)}
                onCheckedChange={() => onToggle(tax.id)}
                disabled={disabled}
              />
              <span className="truncate font-medium">{tax.name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
