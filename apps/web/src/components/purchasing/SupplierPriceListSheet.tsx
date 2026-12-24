"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
} from "@dolphin/ui";
import {
  deleteSupplierPriceEntryAction,
  upsertSupplierPriceEntryAction,
} from "@/actions/purchasing-suppliers";
import {
  formatCentsToInput,
  parsePesosToCents,
  parsePositiveQtyString,
} from "@/schemas/purchasing";
import {
  formatQty,
  type PurchasingItemOptionDto,
  type PurchasingUomDto,
  type SupplierDto,
  type SupplierPriceEntryDto,
} from "./types";

export function SupplierPriceListSheet({
  supplier,
  items,
  uoms,
  activeLocation,
  canManagePurchasing,
  onClose,
}: {
  supplier: SupplierDto | null;
  items: PurchasingItemOptionDto[];
  uoms: PurchasingUomDto[];
  activeLocation: { id: string; name: string };
  canManagePurchasing: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const firstItem = items[0];

  const [editingEntryId, setEditingEntryId] = useState<string | undefined>();
  const [itemId, setItemId] = useState(firstItem?.id ?? "");
  const [purchaseUomId, setPurchaseUomId] = useState(
    firstItem?.purchaseUom.id ?? "",
  );
  const [scope, setScope] = useState<"org" | "branch">("branch");
  const [vendorSku, setVendorSku] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [pricePesos, setPricePesos] = useState("0.00");
  const [leadDays, setLeadDays] = useState(String(supplier?.leadDays ?? 1));
  const [priority, setPriority] = useState("1");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  if (!supplier) return null;

  const selectedItem = items.find((i) => i.id === itemId);
  const allowedUoms = selectedItem
    ? uoms.filter((u) => selectedItem.convertibleUomIds.includes(u.id))
    : uoms;

  const startEdit = (pe: SupplierPriceEntryDto) => {
    setEditingEntryId(pe.id);
    setItemId(pe.itemId);
    setPurchaseUomId(pe.purchaseUomId);
    setScope(pe.locationId ? "branch" : "org");
    setVendorSku(pe.vendorSku ?? "");
    setMinQty(String(pe.minQty));
    setPricePesos(formatCentsToInput(pe.unitPriceCents));
    setLeadDays(String(pe.leadDays));
    setPriority(String(pe.priority));
  };

  const resetForm = () => {
    setEditingEntryId(undefined);
    setVendorSku("");
    setMinQty("1");
    setPricePesos("0.00");
    setLeadDays(String(supplier.leadDays));
    setPriority("1");
  };

  const handleSaveEntry = () => {
    const parsedMinQty = parsePositiveQtyString(minQty);
    const unitPriceCents = parsePesosToCents(pricePesos);
    const leadInt = Number.parseInt(leadDays || "1", 10);
    const priorityInt = Number.parseInt(priority || "1", 10);

    if (!itemId || !purchaseUomId) {
      toast.error("Selecciona un insumo y unidad de compra");
      return;
    }
    if (!parsedMinQty) {
      toast.error("Cantidad mínima inválida");
      return;
    }
    if (unitPriceCents === null) {
      toast.error("Precio unitario inválido");
      return;
    }

    startTransition(async () => {
      const res = await upsertSupplierPriceEntryAction({
        id: editingEntryId,
        supplierId: supplier.id,
        itemId,
        purchaseUomId,
        locationId: scope === "branch" ? activeLocation.id : null,
        vendorSku: vendorSku || null,
        minQty: parsedMinQty,
        unitPriceCents,
        leadDays: Number.isFinite(leadInt) ? leadInt : 1,
        priority: Number.isFinite(priorityInt) ? priorityInt : 1,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Precio de lista guardado");
      resetForm();
      router.refresh();
    });
  };

  const handleDeleteEntry = (entryId: string) => {
    startTransition(async () => {
      const res = await deleteSupplierPriceEntryAction({ id: entryId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Precio eliminado");
      setPendingDeleteId(null);
      router.refresh();
    });
  };

  return (
    <Sheet open={Boolean(supplier)} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full max-w-2xl">
        <SheetHeader>
          <SheetTitle>Lista de precios · {supplier.name}</SheetTitle>
          <SheetDescription>
            Vincula insumos con su unidad de compra, precio acordado, código del proveedor y prioridad.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 flex flex-col gap-4">
          {canManagePurchasing ? (
            <GlassPanel
              plane={1}
              radius="card"
              className="flex flex-col gap-3 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {editingEntryId
                    ? "Editar precio de insumo"
                    : "Agregar insumo a lista de precios"}
                </span>
                {editingEntryId ? (
                  <Button variant="ghost" size="sm" onClick={resetForm}>
                    Cancelar edición
                  </Button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Insumo" required>
                  <div>
                    <Select
                      value={itemId}
                      onValueChange={(nextId) => {
                        setItemId(nextId);
                        const nextItem = items.find((i) => i.id === nextId);
                        if (nextItem) {
                          setPurchaseUomId(nextItem.purchaseUom.id);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Elegir insumo" />
                      </SelectTrigger>
                      <SelectContent>
                        {items.map((it) => (
                          <SelectItem key={it.id} value={it.id}>
                            {it.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </FormField>

                <FormField label="Unidad de compra" required>
                  <div>
                    <Select
                      value={purchaseUomId}
                      onValueChange={setPurchaseUomId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Unidad" />
                      </SelectTrigger>
                      <SelectContent>
                        {allowedUoms.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.symbol} ({u.name})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <FormField label="Precio ($ MXN)" required>
                  <Input
                    type="text"
                    inputMode="decimal"
                    tabularNums
                    value={pricePesos}
                    onChange={(e) => setPricePesos(e.target.value)}
                  />
                </FormField>
                <FormField label="Mín. pedido">
                  <Input
                    type="text"
                    inputMode="decimal"
                    tabularNums
                    value={minQty}
                    onChange={(e) => setMinQty(e.target.value)}
                  />
                </FormField>
                <FormField label="Entrega (días)">
                  <Input
                    type="number"
                    min={0}
                    max={90}
                    tabularNums
                    value={leadDays}
                    onChange={(e) => setLeadDays(e.target.value)}
                  />
                </FormField>
                <FormField label="Prioridad (1=pref)">
                  <Input
                    type="number"
                    min={1}
                    max={99}
                    tabularNums
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Código del proveedor">
                  <Input
                    value={vendorSku}
                    onChange={(e) => setVendorSku(e.target.value)}
                    placeholder="Ej. MP-CAM-U15"
                  />
                </FormField>

                <FormField label="Alcance">
                  <div>
                    <Select
                      value={scope}
                      onValueChange={(v) => setScope(v as "org" | "branch")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="branch">
                          Solo {activeLocation.name}
                        </SelectItem>
                        <SelectItem value="org">Todas las sucursales</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </FormField>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  variant="primary"
                  size="sm"
                  loading={isPending}
                  onClick={handleSaveEntry}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {editingEntryId ? "Actualizar precio" : "Guardar precio"}
                  </span>
                </Button>
              </div>
            </GlassPanel>
          ) : null}

          <div className="flex flex-col gap-2.5">
            {supplier.priceEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--ink-secondary)]">
                Este proveedor aún no tiene precios registrados.
              </p>
            ) : (
              supplier.priceEntries.map((pe) => (
                <GlassPanel
                  key={pe.id}
                  plane={1}
                  radius="card"
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--ink-primary)]">
                        {pe.itemName}
                      </span>
                      <Badge variant="neutral" size="sm">
                        Prioridad {pe.priority}
                      </Badge>
                      <Badge variant="occupied" size="sm">
                        {pe.locationName ?? "Todas las sucursales"}
                      </Badge>
                    </div>
                    <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                      {formatCentsToMxn(pe.unitPriceCents)} /{" "}
                      {pe.purchaseUomSymbol} · Mín:{" "}
                      {formatQty(pe.minQty, pe.purchaseUomSymbol)} · Entrega{" "}
                      {pe.leadDays}d
                      {pe.vendorSku ? ` · Código: ${pe.vendorSku}` : ""}
                    </p>
                  </div>

                  {canManagePurchasing ? (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(pe)}
                      >
                        Editar
                      </Button>
                      {pendingDeleteId === pe.id ? (
                        <Button
                          variant="danger"
                          size="sm"
                          loading={isPending}
                          onClick={() => handleDeleteEntry(pe.id)}
                        >
                          Confirmar
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Eliminar precio de ${pe.itemName}`}
                          onClick={() => setPendingDeleteId(pe.id)}
                        >
                          <Trash2
                            className="h-4 w-4 text-[var(--status-danger)]"
                            aria-hidden="true"
                          />
                        </Button>
                      )}
                    </div>
                  ) : null}
                </GlassPanel>
              ))
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
