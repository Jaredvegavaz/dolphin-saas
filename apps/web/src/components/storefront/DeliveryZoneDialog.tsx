"use client";

import { useState, type FormEvent } from "react";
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
  Textarea,
  toast,
} from "@dolphin/ui";
import { deleteDeliveryZoneAction, upsertDeliveryZoneAction } from "@/actions/storefront-zone-actions";
import { parsePesosInputToCents } from "@/components/pos/types";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { normalizePostalCodes, type DeliveryZoneRule } from "@/lib/storefront/delivery-zones";
import { useActionTransition } from "@/lib/use-action-transition";

const DEFAULT_MINUTES = 40;

interface DeliveryZoneDialogProps {
  zone: DeliveryZoneRule | "new" | null;
  onClose: () => void;
  onSaved: (zone: DeliveryZoneRule) => void;
  onDeleted: (zoneId: string) => void;
}

export function DeliveryZoneDialog({ zone, onClose, ...callbacks }: DeliveryZoneDialogProps) {
  if (!zone) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{zone === "new" ? "Nueva zona" : zone.name}</DialogTitle>
          <DialogDescription>A qué códigos postales llegas y cuánto cobras.</DialogDescription>
        </DialogHeader>
        <ZoneForm zone={zone === "new" ? null : zone} onClose={onClose} {...callbacks} />
      </DialogContent>
    </Dialog>
  );
}

function toPesos(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

function ZoneForm({
  zone,
  onClose,
  onSaved,
  onDeleted,
}: Omit<DeliveryZoneDialogProps, "zone"> & { zone: DeliveryZoneRule | null }) {
  const [name, setName] = useState(zone?.name ?? "");
  const [postalCodes, setPostalCodes] = useState(zone?.postalCodes.join(", ") ?? "");
  const [fee, setFee] = useState(zone ? toPesos(zone.feeCents) : "");
  const [freeOver, setFreeOver] = useState(
    zone && zone.freeDeliveryOverCents !== null ? toPesos(zone.freeDeliveryOverCents) : "",
  );
  const [minOrder, setMinOrder] = useState(zone?.minOrderCents ? toPesos(zone.minOrderCents) : "");
  const [minutes, setMinutes] = useState(String(zone?.estimatedMinutes ?? DEFAULT_MINUTES));
  const [isActive, setIsActive] = useState(zone?.isActive ?? true);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useActionTransition();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!fee.trim()) {
      setError("Escribe cuánto cobras de envío. Si es gratis, pon 0.");
      return;
    }
    setError(null);
    const parsedMinutes = Number.parseInt(minutes, 10);
    startTransition(async () => {
      const result = await upsertDeliveryZoneAction({
        id: zone?.id,
        name: name.trim(),
        postalCodes: normalizePostalCodes(postalCodes),
        feeCents: parsePesosInputToCents(fee),
        freeDeliveryOverCents: freeOver.trim() ? parsePesosInputToCents(freeOver) : null,
        minOrderCents: minOrder.trim() ? parsePesosInputToCents(minOrder) : 0,
        estimatedMinutes: Number.isFinite(parsedMinutes) ? parsedMinutes : DEFAULT_MINUTES,
        isActive,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(result.data.zone);
      toast.success("Zona guardada");
      onClose();
    });
  }

  function handleDelete(zoneId: string) {
    startTransition(async () => {
      const result = await deleteDeliveryZoneAction({ zoneId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDeleted(zoneId);
      toast.success("Zona eliminada");
      onClose();
    });
  }

  if (zone && confirmingDelete) {
    return (
      <>
        <p className="mt-4 text-sm text-[var(--ink-primary)]">
          ¿Eliminar esta zona? En esos códigos postales ya no podrán pedir a domicilio.
        </p>
        <FormError message={error} />
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setConfirmingDelete(false)}>
            {esMxMessages.common.cancel}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isPending}
            onClick={() => handleDelete(zone.id)}
          >
            {esMxMessages.common.delete}
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <FormField label="Nombre" htmlFor="dz-name" required>
        <Input
          id="dz-name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ej. Roma y Condesa"
        />
      </FormField>
      <FormField
        label="Códigos postales"
        htmlFor="dz-codes"
        hint="Sepáralos con una coma."
        required
      >
        <Textarea
          id="dz-codes"
          rows={2}
          value={postalCodes}
          onChange={(event) => setPostalCodes(event.target.value)}
          placeholder="06700, 06140, 06100"
        />
      </FormField>
      <FormField label="Costo de envío" htmlFor="dz-fee" required>
        <Input
          id="dz-fee"
          inputMode="decimal"
          value={fee}
          onChange={(event) => setFee(event.target.value)}
          placeholder="35"
          className="tabular-nums max-w-40"
        />
      </FormField>

      <MoreOptions hint="Pedido mínimo, envío gratis y tiempo">
        <FormField label="Pedido mínimo" htmlFor="dz-min">
          <Input
            id="dz-min"
            inputMode="decimal"
            value={minOrder}
            onChange={(event) => setMinOrder(event.target.value)}
            placeholder="Sin mínimo"
            className="tabular-nums"
          />
        </FormField>
        <FormField label="Envío gratis desde" htmlFor="dz-free">
          <Input
            id="dz-free"
            inputMode="decimal"
            value={freeOver}
            onChange={(event) => setFreeOver(event.target.value)}
            placeholder="Nunca"
            className="tabular-nums"
          />
        </FormField>
        <FormField label="Minutos que tarda en llegar" htmlFor="dz-mins">
          <Input
            id="dz-mins"
            inputMode="numeric"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
            className="tabular-nums"
          />
        </FormField>
        {zone ? (
          <>
            <SettingRow
              label="Recibir pedidos en esta zona"
              checked={isActive}
              onCheckedChange={setIsActive}
            />
            <Button
              type="button"
              variant="ghost"
              className="-ml-3 self-start text-[var(--status-danger)]"
              onClick={() => setConfirmingDelete(true)}
            >
              Eliminar zona
            </Button>
          </>
        ) : null}
      </MoreOptions>

      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={isPending}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}
