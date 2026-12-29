"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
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
  toast,
} from "@dolphin/ui";
import {
  deleteSupplierPriceEntryAction,
  upsertSupplierPriceEntryAction,
} from "@/actions/purchasing-suppliers";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { RowButton, RowList } from "@/components/screen/RowList";
import { BackButton } from "@/components/screen/ScreenHeader";
import {
  formatCentsToInput,
  parsePesosToCents,
  parsePositiveQtyString,
} from "@/schemas/purchasing";
import { formatPhone } from "@/lib/phone";
import { describeQuantity } from "@/lib/quantities";
import { useActionTransition } from "@/lib/use-action-transition";
import { SupplierFormDialog } from "./SupplierFormDialog";
import {
  type PurchasingItemOptionDto,
  type PurchasingUomDto,
  type SupplierDto,
  type SupplierPriceEntryDto,
} from "./types";

/** One supplier: how to reach them and what they sell. */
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
  const [isPending, startTransition] = useActionTransition();
  const firstItem = items[0];

  const [editingEntryId, setEditingEntryId] = useState<string | undefined>();
  const [itemId, setItemId] = useState(firstItem?.id ?? "");
  const [purchaseUomId, setPurchaseUomId] = useState(
    firstItem?.purchaseUom.id ?? "",
  );
  const [scope, setScope] = useState<"org" | "branch">("branch");
  const [vendorSku, setVendorSku] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [pricePesos, setPricePesos] = useState("");
  const [leadDays, setLeadDays] = useState(String(supplier?.leadDays ?? 1));
  const [priority, setPriority] = useState("1");
  const [view, setView] = useState<"list" | "form">("list");
  const [editingSupplier, setEditingSupplier] = useState(false);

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
    setView("form");
  };

  const resetForm = () => {
    setEditingEntryId(undefined);
    setVendorSku("");
    setMinQty("1");
    setPricePesos("");
    setLeadDays(String(supplier.leadDays));
    setPriority("1");
  };

  const showList = () => {
    resetForm();
    setView("list");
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
      toast.success("Precio guardado");
      showList();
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
      toast.success("Producto quitado de la lista");
      showList();
      router.refresh();
    });
  };

  const contact = [formatPhone(supplier.phone), supplier.email].filter(Boolean).join(", ");

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="right" className="max-w-xl">
          <SheetHeader>
            <SheetTitle>{supplier.name}</SheetTitle>
            <SheetDescription>{contact || "Sin teléfono ni correo"}</SheetDescription>
          </SheetHeader>

          {view === "form" ? (
            <div className="mt-4 flex flex-col gap-4">
              <BackButton label="Lista de precios" onClick={showList} />
              <FormField label="Producto" required>
                <Select
                  value={itemId}
                  onValueChange={(nextId) => {
                    setItemId(nextId);
                    const nextItem = items.find((i) => i.id === nextId);
                    if (nextItem) setPurchaseUomId(nextItem.purchaseUom.id);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Elige un insumo" />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((it) => (
                      <SelectItem key={it.id} value={it.id}>
                        {it.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Precio" required>
                  <Input
                    inputMode="decimal"
                    tabularNums
                    placeholder="0.00"
                    value={pricePesos}
                    onChange={(e) => setPricePesos(e.target.value)}
                  />
                </FormField>
                <FormField label="Por cada" required>
                  <Select value={purchaseUomId} onValueChange={setPurchaseUomId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Unidad" />
                    </SelectTrigger>
                    <SelectContent>
                      {allowedUoms.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <MoreOptions hint="Mínimo, entrega, código, sucursal y preferencia">
                <div className="grid items-end gap-4 sm:grid-cols-2">
                  <FormField label="Mínimo que te vende">
                    <Input
                      inputMode="decimal"
                      tabularNums
                      value={minQty}
                      onChange={(e) => setMinQty(e.target.value)}
                    />
                  </FormField>
                  <FormField label="Días en entregarlo">
                    <Input
                      type="number"
                      min={0}
                      max={90}
                      tabularNums
                      value={leadDays}
                      onChange={(e) => setLeadDays(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    label="Orden de preferencia"
                    hint="El 1 se sugiere primero cuando varios venden lo mismo"
                  >
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      tabularNums
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    />
                  </FormField>
                  <FormField label="Código del proveedor">
                    <Input
                      value={vendorSku}
                      onChange={(e) => setVendorSku(e.target.value)}
                      placeholder="Opcional"
                    />
                  </FormField>
                </div>
                <FormField label="Dónde aplica este precio">
                  <Select value={scope} onValueChange={(v) => setScope(v as "org" | "branch")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="branch">Solo en {activeLocation.name}</SelectItem>
                      <SelectItem value="org">En todas las sucursales</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </MoreOptions>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {editingEntryId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="-ml-3 text-[var(--status-danger)]"
                    disabled={isPending}
                    onClick={() => handleDeleteEntry(editingEntryId)}
                  >
                    Quitar de la lista
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  variant="primary"
                  loading={isPending}
                  onClick={handleSaveEntry}
                >
                  Guardar
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-4">
              {canManagePurchasing ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={items.length === 0}
                    onClick={() => {
                      resetForm();
                      setView("form");
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Agregar producto
                  </Button>
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    onClick={() => setEditingSupplier(true)}
                  >
                    Editar proveedor
                  </Button>
                </div>
              ) : null}

              {supplier.notes ? (
                <p className="text-sm text-[var(--ink-secondary)]">{supplier.notes}</p>
              ) : null}

              {supplier.priceEntries.length === 0 ? (
                <p className="text-sm text-[var(--ink-secondary)]">
                  {items.length === 0
                    ? "Primero registra tus insumos en Inventario."
                    : "Agrega lo que te vende y su precio, y te sugerimos cuándo pedirlo."}
                </p>
              ) : (
                <RowList label={`Lista de precios de ${supplier.name}`}>
                  {supplier.priceEntries.map((entry) => (
                    <RowButton
                      key={entry.id}
                      gridClassName="md:grid-cols-[minmax(0,1fr)_auto_1rem]"
                      title={entry.itemName}
                      subtitle={
                        entry.minQty > 1
                          ? `Mínimo ${describeQuantity(entry.minQty, entry.purchaseUomSymbol)}`
                          : undefined
                      }
                      onOpen={() => canManagePurchasing && startEdit(entry)}
                    >
                      <span className="tabular-nums text-right text-sm font-medium text-[var(--ink-primary)]">
                        {formatCentsToMxn(entry.unitPriceCents)} / {entry.purchaseUomSymbol}
                      </span>
                    </RowButton>
                  ))}
                </RowList>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {editingSupplier ? (
        <SupplierFormDialog open supplier={supplier} onOpenChange={setEditingSupplier} />
      ) : null}
    </>
  );
}
