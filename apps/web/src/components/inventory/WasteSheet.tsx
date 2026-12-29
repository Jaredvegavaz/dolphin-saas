"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
  toast,
} from "@dolphin/ui";
import { recordWasteAction } from "@/actions/inventory-waste";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { describeQuantity } from "@/lib/quantities";
import { computeEstimatedWasteLoss, getCompatibleUomsForItem, getSpokenUomId } from "./inventory-utils";
import type {
  InventoryItemDto,
  StockMoveDto,
  StorageZoneDto,
  UomDto,
  WasteReasonTagDto,
} from "./types";
import { WasteHistoryPanel } from "./WasteHistoryPanel";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

interface WasteFormProps {
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  uoms: UomDto[];
  wasteReasons: WasteReasonTagDto[];
  wasteMoves: StockMoveDto[];
  timezone: string;
  canOperateFloor: boolean;
  preselectedItemId: string | null;
  onOpenHistory: () => void;
}

function resolveInitialZoneId(item: InventoryItemDto | undefined, fallbackZoneId: string): string {
  if (!item) return fallbackZoneId;
  const topZone = [...item.balances].sort((a, b) => Number(b.quantity) - Number(a.quantity))[0];
  return topZone?.zoneId ?? fallbackZoneId;
}

function WasteForm({
  items,
  zones,
  uoms,
  wasteReasons,
  wasteMoves,
  timezone,
  canOperateFloor,
  preselectedItemId,
  onOpenHistory,
}: WasteFormProps) {
  const router = useRouter();
  const activeItems = useMemo(
    () => items.filter((it) => it.isActive && it.trackInventory),
    [items],
  );
  const defaultZoneId = zones.find((z) => z.isDefaultStock)?.id ?? zones[0]?.id ?? "";
  const initialItem = activeItems.find((it) => it.id === preselectedItemId);

  const [itemSearch, setItemSearch] = useState("");
  const [selectedItemId, setSelectedItemId] = useState(initialItem?.id ?? "");
  const [zoneId, setZoneId] = useState(resolveInitialZoneId(initialItem, defaultZoneId));
  const [qty, setQty] = useState("");
  const [uomId, setUomId] = useState(initialItem ? getSpokenUomId(initialItem, uoms) : "");
  const [wasteReasonId, setWasteReasonId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedItem = activeItems.find((it) => it.id === selectedItemId);

  const compatibleUoms = useMemo(
    () => getCompatibleUomsForItem(selectedItem, uoms),
    [selectedItem, uoms],
  );

  function handleSelectItem(nextItemId: string) {
    setSelectedItemId(nextItemId);
    const found = activeItems.find((it) => it.id === nextItemId);
    if (found) {
      setUomId(getSpokenUomId(found, uoms));
      setZoneId(resolveInitialZoneId(found, defaultZoneId));
    }
  }

  const quickPickItems = useMemo(() => {
    const needle = itemSearch.trim().toLowerCase();
    const list = needle
      ? activeItems.filter((it) =>
          `${it.name} ${it.sku ?? ""} ${it.categoryName}`.toLowerCase().includes(needle),
        )
      : activeItems;
    return list.slice(0, 8);
  }, [activeItems, itemSearch]);

  const zoneQty = selectedItem?.balances.find((b) => b.zoneId === zoneId)?.quantity ?? "0";

  const estimatedLoss = useMemo(
    () => computeEstimatedWasteLoss({ item: selectedItem, uomId, qty, uoms }),
    [qty, selectedItem, uomId, uoms],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedItem) return;
    if (!wasteReasonId) {
      setError("Elige por qué se perdió.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await recordWasteAction({
        itemId: selectedItem.id,
        zoneId,
        qty,
        uomId,
        wasteReasonId,
        notes: notes || null,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        `Merma guardada: ${describeQuantity(res.data.stockQty, selectedItem.stockUomSymbol)}, ${formatCentsToMxn(res.data.totalValueCents)}`,
      );
      setSelectedItemId("");
      setItemSearch("");
      setQty("");
      setNotes("");
      router.refresh();
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSubmitting(false);
    }
  }

  const hasLoss = selectedItem && Number(qty) > 0 && estimatedLoss && !estimatedLoss.error;

  return (
    <div className="mt-4 flex flex-col gap-6">
      {selectedItem ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3.5 py-2">
            <span className="flex flex-col">
              <span className="text-base font-semibold text-[var(--ink-primary)]">
                {selectedItem.name}
              </span>
              <span className="text-sm text-[var(--ink-secondary)]">
                Hay {describeQuantity(zoneQty, selectedItem.stockUomSymbol)}
              </span>
            </span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedItemId("")}>
              Cambiar
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="¿Cuánto se perdió?" required>
              <Input
                key={selectedItem.id}
                autoFocus
                tabularNums
                inputMode="decimal"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
                className="min-h-12 text-lg font-semibold"
                disabled={!canOperateFloor}
                required
              />
            </FormField>
            <FormField label="Medida" required>
              <Select value={uomId} onValueChange={setUomId} disabled={!canOperateFloor}>
                <SelectTrigger className="min-h-12">
                  <SelectValue placeholder="Medida" />
                </SelectTrigger>
                <SelectContent>
                  {compatibleUoms.map((uom) => (
                    <SelectItem key={uom.id} value={uom.id}>
                      {uom.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">¿Por qué?</span>
            <div className="flex flex-wrap gap-2">
              {wasteReasons.map((reason) => (
                <Button
                  key={reason.id}
                  type="button"
                  size="sm"
                  variant={wasteReasonId === reason.id ? "brand" : "glass"}
                  aria-pressed={wasteReasonId === reason.id}
                  disabled={!canOperateFloor}
                  onClick={() => {
                    setWasteReasonId(reason.id);
                    setError(null);
                  }}
                >
                  {reason.name}
                </Button>
              ))}
            </div>
          </div>

          <MoreOptions hint={zones.length > 1 ? "De dónde salió y una nota" : "Agregar una nota"}>
            {zones.length > 1 ? (
              <FormField label="¿De dónde salió?">
                <Select value={zoneId} onValueChange={setZoneId} disabled={!canOperateFloor}>
                  <SelectTrigger>
                    <SelectValue placeholder="Elige" />
                  </SelectTrigger>
                  <SelectContent>
                    {zones.map((zone) => (
                      <SelectItem key={zone.id} value={zone.id}>
                        {zone.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            ) : null}
            <FormField label="Nota">
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Ej. Se cayó la charola"
                rows={2}
                disabled={!canOperateFloor}
              />
            </FormField>
          </MoreOptions>

          <FormError message={error ?? estimatedLoss?.error ?? null} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
              {hasLoss ? `Son ${formatCentsToMxn(estimatedLoss.cents)}` : ""}
            </p>
            <Button type="submit" variant="primary" loading={submitting} disabled={!canOperateFloor}>
              Guardar merma
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <Input
            value={itemSearch}
            onChange={(event) => setItemSearch(event.target.value)}
            placeholder="Buscar insumo"
            aria-label="Buscar insumo"
          />
          <div className="flex flex-wrap gap-2">
            {quickPickItems.map((it) => (
              <Button
                key={it.id}
                type="button"
                size="sm"
                variant="glass"
                onClick={() => handleSelectItem(it.id)}
              >
                {it.name}
              </Button>
            ))}
          </div>
          {quickPickItems.length === 0 ? (
            <p className="text-sm text-[var(--ink-secondary)]">Ningún insumo se llama así.</p>
          ) : null}
        </div>
      )}

      {selectedItem || wasteMoves.length === 0 ? null : (
        <WasteHistoryPanel
          wasteMoves={wasteMoves}
          timezone={timezone}
          onOpenHistory={onOpenHistory}
        />
      )}
    </div>
  );
}

interface WasteSheetProps extends WasteFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WasteSheet({ open, onOpenChange, ...formProps }: WasteSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl">
        <SheetHeader>
          <SheetTitle>Registrar merma</SheetTitle>
          <SheetDescription>
            Lo que se echó a perder se descuenta de lo que tienes.
          </SheetDescription>
        </SheetHeader>
        <WasteForm {...formProps} />
      </SheetContent>
    </Sheet>
  );
}
