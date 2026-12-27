"use client";

import {
  Button,
  Input,
  PillBar,
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { SERVICE_LABELS } from "./order-title";
import type {
  FloorPlanTableDto,
  PosOrderDetailDto,
  PosPricelistDto,
  PosServiceTypeDto,
} from "./types";

export interface DraftOrderSettings {
  serviceType: PosServiceTypeDto;
  tableId: string | null;
  guestCount: number;
  pricelistId: string | null;
  customerName: string;
  customerPhone: string;
}

const SERVICE_ITEMS = (["DINE_IN", "TAKEOUT", "DELIVERY"] as const).map((id) => ({
  id,
  label: SERVICE_LABELS[id],
}));

/** Kind of service and only the details that kind needs. */
export function PosTicketContextBar({
  usesTables,
  tables,
  pricelists,
  order,
  draftSettings,
  onDraftSettingsChange,
  onSyncContext,
  onDone,
}: {
  usesTables: boolean;
  tables: FloorPlanTableDto[];
  pricelists: PosPricelistDto[];
  order: PosOrderDetailDto | null;
  draftSettings: DraftOrderSettings;
  onDraftSettingsChange: (next: DraftOrderSettings) => void;
  onSyncContext: (patch: Partial<DraftOrderSettings>) => void;
  /** Present while editing an open account: adds the price list and a way out. */
  onDone?: () => void;
}) {
  const { serviceType } = draftSettings;
  const freeTables = tables.filter(
    (t) =>
      t.parentTableId === null &&
      (t.status === "FREE" || t.id === order?.tableId || t.id === draftSettings.tableId),
  );

  function chooseService(next: PosServiceTypeDto) {
    const tableId =
      next === "DINE_IN" && usesTables
        ? (draftSettings.tableId ?? freeTables[0]?.id ?? null)
        : null;
    onSyncContext({ serviceType: next, tableId });
  }

  return (
    <div className="flex flex-col gap-3">
      <PillBar
        ariaLabel="Tipo de servicio"
        value={serviceType}
        onValueChange={(value) => chooseService(value as PosServiceTypeDto)}
        items={SERVICE_ITEMS}
      />

      {serviceType === "DINE_IN" && usesTables ? (
        <>
          <Select
            value={draftSettings.tableId ?? ""}
            onValueChange={(id) => onSyncContext({ tableId: id })}
          >
            <SelectTrigger aria-label="Mesa">
              <SelectValue placeholder="Selecciona una mesa" />
            </SelectTrigger>
            <SelectContent>
              {freeTables.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} ({t.seats} sillas)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-[var(--ink-secondary)]">Personas</span>
            <QuantityStepper
              size="sm"
              min={1}
              max={100}
              value={order?.guestCount ?? draftSettings.guestCount}
              onValueChange={(guestCount) => onSyncContext({ guestCount })}
            />
          </div>
        </>
      ) : (
        <Input
          value={draftSettings.customerName}
          onChange={(e) =>
            onDraftSettingsChange({ ...draftSettings, customerName: e.target.value })
          }
          onBlur={() => onSyncContext({ customerName: draftSettings.customerName })}
          aria-label="Nombre del cliente"
          placeholder="Nombre del cliente (opcional)"
        />
      )}
      {serviceType === "DELIVERY" ? (
        <Input
          type="tel"
          value={draftSettings.customerPhone}
          onChange={(e) =>
            onDraftSettingsChange({ ...draftSettings, customerPhone: e.target.value })
          }
          onBlur={() => onSyncContext({ customerPhone: draftSettings.customerPhone })}
          aria-label="Teléfono del cliente"
          placeholder="Teléfono"
        />
      ) : null}

      {onDone ? (
        <>
          {pricelists.length > 0 ? (
            <Select
              value={order?.pricelistId ?? draftSettings.pricelistId ?? "__none__"}
              onValueChange={(value) =>
                onSyncContext({ pricelistId: value === "__none__" ? null : value })
              }
            >
              <SelectTrigger aria-label="Lista de precios">
                <SelectValue placeholder="Lista de precios" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Precios normales</SelectItem>
                {pricelists.map((pl) => (
                  <SelectItem key={pl.id} value={pl.id}>
                    {pl.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Button type="button" variant="glass" onClick={onDone}>
            Listo
          </Button>
        </>
      ) : null}
    </div>
  );
}
