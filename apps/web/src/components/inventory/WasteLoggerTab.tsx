"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Flame, Search } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  toast,
} from "@dolphin/ui";
import { recordWasteAction } from "@/actions/inventory-waste";
import {
  computeEstimatedWasteLoss,
  formatQty,
  getCompatibleUomsForItem,
} from "./inventory-utils";
import type {
  InventoryItemDto,
  StockMoveDto,
  StorageZoneDto,
  UomDto,
  WasteReasonTagDto,
} from "./types";
import { WasteHistoryPanel } from "./WasteHistoryPanel";

interface WasteLoggerTabProps {
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  uoms: UomDto[];
  wasteReasons: WasteReasonTagDto[];
  wasteMoves: StockMoveDto[];
  timezone: string;
  canOperateFloor: boolean;
  preselectedItemId: string | null;
}

const QUICK_INCREMENTS = [1, 5, 10, 50, 100] as const;

function resolveInitialZoneId(
  item: InventoryItemDto | undefined,
  fallbackZoneId: string,
): string {
  if (!item) return fallbackZoneId;
  const topZone = [...item.balances].sort(
    (a, b) => Number(b.quantity) - Number(a.quantity),
  )[0];
  return topZone?.zoneId ?? fallbackZoneId;
}

export function WasteLoggerTab({
  items,
  zones,
  uoms,
  wasteReasons,
  wasteMoves,
  timezone,
  canOperateFloor,
  preselectedItemId,
}: WasteLoggerTabProps) {
  const router = useRouter();
  const activeItems = useMemo(
    () => items.filter((it) => it.isActive && it.trackInventory),
    [items],
  );
  const defaultZoneId =
    zones.find((z) => z.isDefaultStock)?.id ?? zones[0]?.id ?? "";
  const initialItem =
    activeItems.find((it) => it.id === preselectedItemId) ?? activeItems[0];

  const [itemSearch, setItemSearch] = useState("");
  const [selectedItemId, setSelectedItemId] = useState(initialItem?.id ?? "");
  const [zoneId, setZoneId] = useState(
    resolveInitialZoneId(initialItem, defaultZoneId),
  );
  const [qty, setQty] = useState("1");
  const [uomId, setUomId] = useState(initialItem?.stockUomId ?? "");
  const [wasteReasonId, setWasteReasonId] = useState(wasteReasons[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedItem = useMemo(
    () => activeItems.find((it) => it.id === selectedItemId) ?? activeItems[0],
    [activeItems, selectedItemId],
  );

  const compatibleUoms = useMemo(
    () => getCompatibleUomsForItem(selectedItem, uoms),
    [selectedItem, uoms],
  );

  function handleSelectItem(nextItemId: string) {
    setSelectedItemId(nextItemId);
    const found = activeItems.find((it) => it.id === nextItemId);
    if (found) {
      setUomId(found.stockUomId);
      setZoneId(resolveInitialZoneId(found, defaultZoneId));
    }
  }

  const quickPickItems = useMemo(() => {
    const needle = itemSearch.trim().toLowerCase();
    const list = needle
      ? activeItems.filter((it) =>
          `${it.name} ${it.sku ?? ""} ${it.categoryName}`
            .toLowerCase()
            .includes(needle),
        )
      : activeItems;
    return list.slice(0, 8);
  }, [activeItems, itemSearch]);

  const estimatedLoss = useMemo(
    () => computeEstimatedWasteLoss({ item: selectedItem, uomId, qty, uoms }),
    [qty, selectedItem, uomId, uoms],
  );

  function addIncrement(delta: number) {
    const current = toDecimal(qty || "0");
    const next = (current.isFinite() ? current : toDecimal(0)).plus(delta);
    setQty(formatQty(next.toFixed(4), 4));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedItem) return;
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
        toast.error(res.error);
        return;
      }

      toast.success(
        `Merma registrada: -${formatQty(res.data.stockQty, 2)} ${selectedItem.stockUomSymbol} (${formatCentsToMxn(res.data.totalValueCents)})`,
      );
      setQty("1");
      setNotes("");
      router.refresh();
    } catch {
      toast.error("No pudimos registrar la merma");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-4 p-4 sm:p-5 lg:col-span-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              Registro rápido de merma (10 s)
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Selecciona insumo, cantidad y motivo. Descuenta existencias al costo AVCO vigente.
            </p>
          </div>
          <Badge variant="danger" dot>Salida directa</Badge>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <Input
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Buscar rápido insumo o SKU..."
                aria-label="Buscar insumo para merma"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {quickPickItems.map((it) => {
                const active = selectedItem?.id === it.id;
                return (
                  <Button
                    key={it.id}
                    type="button"
                    size="sm"
                    variant={active ? "brand" : "glass"}
                    onClick={() => handleSelectItem(it.id)}
                  >
                    {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    <span>{it.name}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Insumo" required>
              <Select
                value={selectedItem?.id ?? ""}
                onValueChange={handleSelectItem}
                disabled={!canOperateFloor}
              >
                <SelectTrigger><SelectValue placeholder="Selecciona insumo" /></SelectTrigger>
                <SelectContent>
                  {activeItems.map((it) => (
                    <SelectItem key={it.id} value={it.id}>
                      {it.name} ({formatQty(it.onHandQty, 2)} {it.stockUomSymbol})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Zona origen" required>
              <Select value={zoneId} onValueChange={setZoneId} disabled={!canOperateFloor}>
                <SelectTrigger><SelectValue placeholder="Selecciona zona" /></SelectTrigger>
                <SelectContent>
                  {zones.map((z) => (
                    <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <FormField label="Cantidad mermada" required className="sm:col-span-7">
              <Input
                tabularNums
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="min-h-12 text-lg font-semibold"
                disabled={!canOperateFloor}
                required
              />
            </FormField>

            <FormField label="Unidad" required className="sm:col-span-5">
              <Select value={uomId} onValueChange={setUomId} disabled={!canOperateFloor}>
                <SelectTrigger className="min-h-12"><SelectValue placeholder="Unidad" /></SelectTrigger>
                <SelectContent>
                  {compatibleUoms.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.symbol} · {u.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_INCREMENTS.map((inc) => (
              <Button
                key={inc}
                type="button"
                size="sm"
                variant="glass"
                shape="control"
                disabled={!canOperateFloor}
                onClick={() => addIncrement(inc)}
                className="tabular-nums"
              >
                +{inc}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">Motivo de merma</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {wasteReasons.map((tag) => {
                const selected = wasteReasonId === tag.id;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    disabled={!canOperateFloor}
                    onClick={() => setWasteReasonId(tag.id)}
                    aria-pressed={selected}
                    className={
                      selected
                        ? "spatial-focus-ring flex min-h-11 items-center justify-between rounded-[var(--radius-control)] border border-[var(--accent-secondary)] bg-[var(--accent-secondary)] px-3.5 py-2 text-left text-sm font-medium text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                        : "spatial-focus-ring spatial-hover-surface flex min-h-11 items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-left text-sm font-medium text-[var(--ink-primary)]"
                    }
                  >
                    <span>{tag.name}</span>
                    {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField label="Nota opcional">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Producto golpeado en servicio o caducado en turno"
              rows={2}
              disabled={!canOperateFloor}
            />
          </FormField>

          <GlassPanel plane={2} radius="control" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <div className="text-xs text-[var(--ink-secondary)]">Costo estimado de merma (AVCO)</div>
              {estimatedLoss?.error ? (
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-danger)]">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{estimatedLoss.error}</span>
                </div>
              ) : (
                <div className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(estimatedLoss?.cents ?? 0)}
                  {selectedItem && estimatedLoss ? (
                    <span className="ml-2 text-xs font-normal text-[var(--ink-secondary)]">
                      (-{formatQty(estimatedLoss.stockQty, 2)} {selectedItem.stockUomSymbol})
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              disabled={!canOperateFloor || !selectedItem || !wasteReasonId || Boolean(estimatedLoss?.error)}
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>Registrar merma</span>
            </Button>
          </GlassPanel>
        </form>
      </GlassPanel>

      <WasteHistoryPanel wasteMoves={wasteMoves} timezone={timezone} />
    </div>
  );
}
