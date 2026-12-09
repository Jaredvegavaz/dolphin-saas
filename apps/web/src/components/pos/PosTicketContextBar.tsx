"use client";

import {
  Input,
  PillBar,
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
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

export function PosTicketContextBar({
  mode,
  tables,
  pricelists,
  order,
  draftSettings,
  onDraftSettingsChange,
  onSyncContext,
}: {
  mode: "table" | "fullscreen";
  tables: FloorPlanTableDto[];
  pricelists: PosPricelistDto[];
  order: PosOrderDetailDto | null;
  draftSettings: DraftOrderSettings;
  onDraftSettingsChange: (next: DraftOrderSettings) => void;
  onSyncContext: (patch: Partial<DraftOrderSettings>) => void;
}) {
  const freeTables = tables.filter(
    (t) =>
      t.parentTableId === null &&
      (t.status === "FREE" || t.id === order?.tableId || t.id === draftSettings.tableId),
  );

  return (
    <div className="flex flex-col gap-2">
      {mode === "fullscreen" ? (
        <div className="flex flex-col gap-2">
          <PillBar
            ariaLabel="Tipo de servicio"
            value={draftSettings.serviceType}
            onValueChange={(v) => {
              const nextType = v as PosServiceTypeDto;
              const nextTable =
                nextType === "DINE_IN"
                  ? (draftSettings.tableId ?? freeTables[0]?.id ?? null)
                  : null;
              onSyncContext({ serviceType: nextType, tableId: nextTable });
            }}
            items={[
              { id: "DINE_IN", label: "Comer aquí" },
              { id: "TAKEOUT", label: "Para llevar" },
              { id: "DELIVERY", label: "Domicilio" },
            ]}
          />

          {draftSettings.serviceType === "DINE_IN" ? (
            <Select
              value={draftSettings.tableId ?? ""}
              onValueChange={(id) => onSyncContext({ tableId: id })}
            >
              <SelectTrigger>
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
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={draftSettings.customerName}
                onChange={(e) =>
                  onDraftSettingsChange({ ...draftSettings, customerName: e.target.value })
                }
                onBlur={() => onSyncContext({ customerName: draftSettings.customerName })}
                placeholder="Nombre cliente"
              />
              <Input
                value={draftSettings.customerPhone}
                onChange={(e) =>
                  onDraftSettingsChange({ ...draftSettings, customerPhone: e.target.value })
                }
                onBlur={() => onSyncContext({ customerPhone: draftSettings.customerPhone })}
                placeholder="Teléfono"
              />
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--ink-secondary)]">Personas</span>
          <QuantityStepper
            size="sm"
            min={1}
            max={100}
            value={order?.guestCount ?? draftSettings.guestCount}
            onValueChange={(g) => onSyncContext({ guestCount: g })}
          />
        </div>

        {pricelists.length > 0 ? (
          <Select
            value={order?.pricelistId ?? draftSettings.pricelistId ?? "__none__"}
            onValueChange={(val) =>
              onSyncContext({ pricelistId: val === "__none__" ? null : val })
            }
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Tarifa" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Precio base</SelectItem>
              {pricelists.map((pl) => (
                <SelectItem key={pl.id} value={pl.id}>
                  {pl.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
    </div>
  );
}
