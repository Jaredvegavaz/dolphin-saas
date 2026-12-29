"use client";

import { useState } from "react";
import { MapPin, Plus } from "lucide-react";
import { Button, EmptyState } from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import { RowButton, RowList } from "@/components/screen/RowList";
import type { DeliveryZoneRule } from "@/lib/storefront/delivery-zones";
import { DeliveryZoneDialog } from "./DeliveryZoneDialog";

function describeZone(zone: DeliveryZoneRule): string {
  const codes = zone.postalCodes.slice(0, 4).join(", ");
  const rest = zone.postalCodes.length - 4;
  return `C.P. ${codes}${rest > 0 ? ` y ${rest} más` : ""}`;
}

/** Where the restaurant delivers and what it charges, by postal code. */
export function ConfigDeliveryZonesTab({
  initialZones,
  canManage,
}: {
  initialZones: DeliveryZoneRule[];
  canManage: boolean;
}) {
  const [zones, setZones] = useState(initialZones);
  const [editing, setEditing] = useState<DeliveryZoneRule | "new" | null>(null);

  const addButton = canManage ? (
    <Button type="button" variant="primary" size="sm" onClick={() => setEditing("new")}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      <span>Nueva zona</span>
    </Button>
  ) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {zones.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" aria-hidden="true" />}
          title="¿Hasta dónde llevas pedidos?"
          description="Agrega los códigos postales a los que llegas y cuánto cobras. Sin una zona, nadie puede pedir a domicilio."
          action={addButton}
        />
      ) : (
        <>
          <RowList label="Zonas de entrega">
            {zones.map((zone) => (
              <RowButton
                key={zone.id}
                gridClassName="md:grid-cols-[minmax(0,1fr)_11rem_1rem]"
                title={zone.name}
                subtitle={describeZone(zone)}
                onOpen={() => canManage && setEditing(zone)}
              >
                <span className="tabular-nums text-right text-sm text-[var(--ink-primary)]">
                  {zone.isActive
                    ? zone.feeCents === 0
                      ? "Envío gratis"
                      : `Envío ${formatMxn(zone.feeCents)}`
                    : "Apagada"}
                </span>
              </RowButton>
            ))}
          </RowList>
          <div>{addButton}</div>
        </>
      )}

      <DeliveryZoneDialog
        zone={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved) =>
          setZones((current) =>
            current.some((zone) => zone.id === saved.id)
              ? current.map((zone) => (zone.id === saved.id ? saved : zone))
              : [...current, saved],
          )
        }
        onDeleted={(id) => setZones((current) => current.filter((zone) => zone.id !== id))}
      />
    </div>
  );
}
