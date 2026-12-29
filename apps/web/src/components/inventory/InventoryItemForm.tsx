"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetFooter,
  toast,
} from "@dolphin/ui";
import { upsertInventoryItemAction } from "@/actions/inventory-items";
import { FormError } from "@/components/screen/FormError";
import { InventoryItemMoreFields } from "./InventoryItemMoreFields";
import { parseCostCents, seedItemDraft, toItemInput, type ItemDraft } from "./item-draft";
import type { InventoryItemDto, MenuItemChoiceDto, StorageZoneDto, UomDto } from "./types";

interface InventoryItemFormProps {
  item: InventoryItemDto | null;
  uoms: UomDto[];
  zones: StorageZoneDto[];
  menuItems: MenuItemChoiceDto[];
  categoryNames: string[];
  onClose: () => void;
}

/** Units of a small kitchen first; the rest keep their order. */
const COMMON_UNITS = ["kg", "L", "pieza"];

function sortUnits(uoms: readonly UomDto[]): UomDto[] {
  const rank = (uom: UomDto) => {
    const index = COMMON_UNITS.indexOf(uom.symbol);
    return index === -1 ? COMMON_UNITS.length : index;
  };
  return [...uoms].sort((a, b) => rank(a) - rank(b));
}

export function InventoryItemForm({
  item,
  uoms,
  zones,
  menuItems,
  categoryNames,
  onClose,
}: InventoryItemFormProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => seedItemDraft(item, uoms, zones));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const patch = (change: Partial<ItemDraft>) => {
    setError(null);
    setDraft((current) => ({ ...current, ...change }));
  };
  const stockUom = uoms.find((uom) => uom.id === draft.stockUomId);
  const symbol = stockUom?.symbol ?? "";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const unitCostCents = parseCostCents(draft.unitCostPesos);
    if (unitCostCents === null) {
      setError("Escribe el costo solo con números, por ejemplo 38.50.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await upsertInventoryItemAction(toItemInput(draft, item, unitCostCents));
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`${draft.name.trim()}, guardado`);
      onClose();
      router.refresh();
    } catch {
      setError("No pudimos guardar el insumo. Inténtalo de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label="Nombre del insumo" required>
        <Input
          value={draft.name}
          onChange={(event) => patch({ name: event.target.value })}
          placeholder="Ej. Aguacate"
          required
        />
      </FormField>

      {item ? null : (
        <>
          <FormField label="¿En qué lo mides?" required>
            <Select
              value={draft.stockUomId}
              onValueChange={(uomId) => patch({ stockUomId: uomId, purchaseUomId: uomId })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Elige" />
              </SelectTrigger>
              <SelectContent>
                {sortUnits(uoms).map((uom) => (
                  <SelectItem key={uom.id} value={uom.id}>
                    {uom.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={`¿Cuánto tienes hoy? (${symbol})`}>
              <Input
                tabularNums
                inputMode="decimal"
                value={draft.initialQty}
                onChange={(event) => patch({ initialQty: event.target.value })}
                placeholder="0"
              />
            </FormField>
            <FormField label={`¿Cuánto cuesta cada ${stockUom?.name.toLowerCase() ?? "uno"}?`}>
              <Input
                tabularNums
                inputMode="decimal"
                value={draft.unitCostPesos}
                onChange={(event) => patch({ unitCostPesos: event.target.value })}
                placeholder="0.00"
              />
            </FormField>
          </div>
        </>
      )}

      <FormField
        label={`Avísame cuando queden (${symbol})`}
        hint="Si lo dejas vacío, no te avisamos."
      >
        <Input
          tabularNums
          inputMode="decimal"
          value={draft.minQty}
          onChange={(event) => patch({ minQty: event.target.value })}
        />
      </FormField>

      <InventoryItemMoreFields
        draft={draft}
        patch={patch}
        uoms={uoms}
        zones={zones}
        menuItems={menuItems}
        categoryNames={categoryNames}
        isNew={item === null}
      />

      <FormError message={error} />
      <SheetFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          Guardar
        </Button>
      </SheetFooter>
    </form>
  );
}
