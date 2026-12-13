"use client";

import { useState, useTransition } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  StatusPill,
  Switch,
  Textarea,
  toast,
} from "@dolphin/ui";
import {
  deleteDeliveryZoneAction,
  upsertDeliveryZoneAction,
} from "@/actions/storefront-zone-actions";
import { formatMxn, parsePesosInputToCents } from "@/components/pos/types";
import {
  normalizePostalCodes,
  type DeliveryZoneRule,
} from "@/lib/storefront/delivery-zones";

export function ConfigDeliveryZonesTab({
  initialZones,
  branchName,
  canManage,
}: {
  initialZones: DeliveryZoneRule[];
  branchName: string;
  canManage: boolean;
}) {
  const [zones, setZones] = useState<DeliveryZoneRule[]>(initialZones);
  const [editingZone, setEditingZone] = useState<DeliveryZoneRule | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeliveryZoneRule | null>(null);

  const [name, setName] = useState("");
  const [postalCodesRaw, setPostalCodesRaw] = useState("");
  const [feePesos, setFeePesos] = useState("35");
  const [freeOverPesos, setFreeOverPesos] = useState("");
  const [minOrderPesos, setMinOrderPesos] = useState("0");
  const [estimatedMinutes, setEstimatedMinutes] = useState("40");
  const [isActive, setIsActive] = useState(true);

  const [isSaving, startSave] = useTransition();
  const [isDeleting, startDelete] = useTransition();

  function openCreateDialog() {
    setEditingZone(null);
    setName("");
    setPostalCodesRaw("");
    setFeePesos("35");
    setFreeOverPesos("");
    setMinOrderPesos("0");
    setEstimatedMinutes("40");
    setIsActive(true);
    setDialogOpen(true);
  }

  function openEditDialog(zone: DeliveryZoneRule) {
    setEditingZone(zone);
    setName(zone.name);
    setPostalCodesRaw(zone.postalCodes.join(", "));
    setFeePesos(String((zone.feeCents / 100).toFixed(2).replace(/\.00$/, "")));
    setFreeOverPesos(
      zone.freeDeliveryOverCents !== null
        ? String((zone.freeDeliveryOverCents / 100).toFixed(2).replace(/\.00$/, ""))
        : "",
    );
    setMinOrderPesos(
      String((zone.minOrderCents / 100).toFixed(2).replace(/\.00$/, "")),
    );
    setEstimatedMinutes(String(zone.estimatedMinutes));
    setIsActive(zone.isActive);
    setDialogOpen(true);
  }

  function handleSaveZone() {
    const normalizedCodes = normalizePostalCodes(postalCodesRaw);
    const feeCents = parsePesosInputToCents(feePesos);
    const minOrderCents = parsePesosInputToCents(minOrderPesos);
    const freeDeliveryOverCents = freeOverPesos.trim()
      ? parsePesosInputToCents(freeOverPesos)
      : null;
    const estMins = Number.parseInt(estimatedMinutes, 10);

    startSave(async () => {
      const res = await upsertDeliveryZoneAction({
        id: editingZone?.id,
        name: name.trim(),
        postalCodes: normalizedCodes,
        feeCents,
        freeDeliveryOverCents,
        minOrderCents,
        estimatedMinutes: Number.isFinite(estMins) ? estMins : 40,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setZones((prev) => {
        const exists = prev.some((z) => z.id === res.data.zone.id);
        return exists
          ? prev.map((z) => (z.id === res.data.zone.id ? res.data.zone : z))
          : [...prev, res.data.zone];
      });
      setDialogOpen(false);
      toast.success("Zona de entrega guardada");
    });
  }

  function handleDeleteZone() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    startDelete(async () => {
      const res = await deleteDeliveryZoneAction({ zoneId: targetId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setZones((prev) => prev.filter((z) => z.id !== res.data.deletedId));
      setDeleteTarget(null);
      toast.success("Zona eliminada");
    });
  }

  return (
    <GlassPanel plane={2} radius="card" className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Zonas de entrega · {branchName}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Define códigos postales cubiertos, tarifa de envío y montos mínimos.
            </p>
          </div>
        </div>

        {canManage ? (
          <Button variant="primary" size="sm" onClick={openCreateDialog}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nueva zona</span>
          </Button>
        ) : null}
      </div>

      {zones.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-6">
          <EmptyState
            icon={<MapPin className="h-6 w-6" aria-hidden="true" />}
            title="Sin zonas de entrega configuradas"
            description="Agrega al menos una zona con códigos postales para habilitar entregas a domicilio."
            action={
              canManage ? (
                <Button variant="brand" size="sm" onClick={openCreateDialog}>
                  Agregar primera zona
                </Button>
              ) : undefined
            }
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {zones.map((zone) => (
            <GlassPanel
              key={zone.id}
              plane={1}
              radius="card"
              className="flex flex-col justify-between gap-3 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                      {zone.name}
                    </h3>
                    <StatusPill
                      variant={zone.isActive ? "available" : "neutral"}
                      size="sm"
                    >
                      {zone.isActive ? "Activa" : "Inactiva"}
                    </StatusPill>
                  </div>
                  <p className="tabular-nums mt-1 text-xs text-[var(--ink-secondary)]">
                    Envío {formatMxn(zone.feeCents)} · ~{zone.estimatedMinutes} min
                    {zone.freeDeliveryOverCents !== null
                      ? ` · Gratis desde ${formatMxn(zone.freeDeliveryOverCents)}`
                      : ""}
                    {zone.minOrderCents > 0
                      ? ` · Mínimo ${formatMxn(zone.minOrderCents)}`
                      : ""}
                  </p>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${zone.name}`}
                      onClick={() => openEditDialog(zone)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Eliminar ${zone.name}`}
                      onClick={() => setDeleteTarget(zone)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {zone.postalCodes.map((cp) => (
                  <Badge key={cp} variant="neutral" size="sm">
                    CP {cp}
                  </Badge>
                ))}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingZone ? "Editar zona de entrega" : "Nueva zona de entrega"}
            </DialogTitle>
            <DialogDescription>
              Ingresa los códigos postales separados por coma o espacio.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <FormField label="Nombre de la zona" htmlFor="dz-name" required>
              <Input
                id="dz-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Roma / Condesa"
                maxLength={80}
              />
            </FormField>

            <FormField
              label="Códigos postales (5 dígitos)"
              htmlFor="dz-codes"
              required
            >
              <Textarea
                id="dz-codes"
                rows={2}
                value={postalCodesRaw}
                onChange={(e) => setPostalCodesRaw(e.target.value)}
                placeholder="06700, 06140, 06100"
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Costo de envío ($ MXN)" htmlFor="dz-fee" required>
                <Input
                  id="dz-fee"
                  value={feePesos}
                  onChange={(e) => setFeePesos(e.target.value)}
                  inputMode="decimal"
                />
              </FormField>
              <FormField label="Tiempo estimado (min)" htmlFor="dz-mins" required>
                <Input
                  id="dz-mins"
                  type="number"
                  min={5}
                  max={240}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                />
              </FormField>
              <FormField
                label="Envío gratis desde ($ MXN)"
                htmlFor="dz-free"
                hint="Opcional"
              >
                <Input
                  id="dz-free"
                  value={freeOverPesos}
                  onChange={(e) => setFreeOverPesos(e.target.value)}
                  placeholder="Ej. 450"
                  inputMode="decimal"
                />
              </FormField>
              <FormField label="Pedido mínimo ($ MXN)" htmlFor="dz-min">
                <Input
                  id="dz-min"
                  value={minOrderPesos}
                  onChange={(e) => setMinOrderPesos(e.target.value)}
                  inputMode="decimal"
                />
              </FormField>
            </div>

            <GlassPanel
              plane={1}
              radius="control"
              className="flex items-center justify-between p-3"
            >
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                Zona activa para pedidos
              </span>
              <Switch
                checked={isActive}
                onCheckedChange={setIsActive}
                aria-label="Zona activa"
              />
            </GlassPanel>
          </div>

          <DialogFooter>
            <Button variant="glass" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={isSaving} onClick={handleSaveZone}>
              Guardar zona
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar zona de entrega</DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas eliminar la zona &ldquo;{deleteTarget?.name}&rdquo;? Los clientes en esos códigos postales ya no podrán pedir a domicilio.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="glass" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={isDeleting} onClick={handleDeleteZone}>
              Eliminar zona
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  );
}
