"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Plus } from "lucide-react";
import {
  Button,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import { openStockCountAction } from "@/actions/inventory-counts";
import { CycleCountSessionPanel } from "./CycleCountSessionPanel";
import { COUNT_STATE_LABELS, formatInventoryTimestamp } from "./inventory-utils";
import type {
  InventoryItemDto,
  StockCountSessionDto,
  StorageZoneDto,
  UomDto,
} from "./types";

interface CycleCountsTabProps {
  sessions: StockCountSessionDto[];
  items: InventoryItemDto[];
  zones: StorageZoneDto[];
  uoms: UomDto[];
  timezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
}

export function CycleCountsTab({
  sessions,
  items,
  zones,
  uoms,
  timezone,
  canManageInventory,
  canOperateFloor,
}: CycleCountsTabProps) {
  const router = useRouter();
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    sessions[0]?.id ?? "",
  );
  const [newName, setNewName] = useState(
    zones[0] ? `Conteo ${zones[0].name}` : "Conteo de Sucursal",
  );
  const [newZoneId, setNewZoneId] = useState<string>(zones[0]?.id ?? "__all__");
  const [newBlindMode, setNewBlindMode] = useState(true);
  const [opening, setOpening] = useState(false);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null,
    [selectedSessionId, sessions],
  );

  async function handleOpenCount(event: FormEvent) {
    event.preventDefault();
    setOpening(true);
    try {
      const res = await openStockCountAction({
        name: newName,
        zoneId: newZoneId === "__all__" ? null : newZoneId,
        blindMode: newBlindMode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Conteo iniciado (${res.data.lineCount} insumos)`);
      setSelectedSessionId(res.data.sessionId);
      router.refresh();
    } catch {
      toast.error("No pudimos iniciar el conteo físico");
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-4">
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            1. Abrir conteo físico
          </h2>
          <form onSubmit={handleOpenCount} className="flex flex-col gap-3">
            <FormField label="Nombre de sesión" required>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Conteo semanal Cámara Fría"
                disabled={!canOperateFloor}
                required
              />
            </FormField>

            <FormField label="Zona a contar">
              <Select
                value={newZoneId}
                onValueChange={(val) => {
                  setNewZoneId(val);
                  const found = zones.find((z) => z.id === val);
                  setNewName(
                    found ? `Conteo ${found.name}` : "Conteo General de Sucursal",
                  );
                }}
                disabled={!canOperateFloor}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Zona" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas las zonas internas</SelectItem>
                  {zones.map((z) => (
                    <SelectItem key={z.id} value={z.id}>
                      {z.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <label className="flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-[var(--ink-primary)]">
                  Modo ciego
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  Oculta existencias teóricas mientras capturas
                </span>
              </div>
              <Switch
                checked={newBlindMode}
                onCheckedChange={setNewBlindMode}
                disabled={!canOperateFloor}
              />
            </label>

            <Button
              type="submit"
              variant="primary"
              loading={opening}
              disabled={!canOperateFloor}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar conteo</span>
            </Button>
          </form>
        </GlassPanel>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-2.5 p-4">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Sesiones recientes
          </h3>
          {sessions.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              Aún no hay sesiones de conteo registradas.
            </p>
          ) : (
            <div className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
              {sessions.map((s) => {
                const selected = activeSession?.id === s.id;
                const variant =
                  s.state === "POSTED"
                    ? "available"
                    : s.state === "REVIEW"
                      ? "warning"
                      : s.state === "CANCELLED"
                        ? "danger"
                        : "occupied";
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSessionId(s.id)}
                    className={
                      selected
                        ? "spatial-focus-ring flex min-h-11 flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] p-3 text-left"
                        : "spatial-focus-ring spatial-hover-surface flex min-h-11 flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] p-3 text-left"
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {s.name}
                      </span>
                      <StatusPill variant={variant}>
                        {COUNT_STATE_LABELS[s.state]}
                      </StatusPill>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                      <span>{s.zoneName ?? "Todas las zonas"}</span>
                      <span className="tabular-nums">
                        {s.lines.length} líneas ·{" "}
                        {formatInventoryTimestamp(s.createdAt, timezone)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </GlassPanel>
      </div>

      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-4 p-4 sm:p-5 lg:col-span-8"
      >
        {!activeSession ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
            title="Selecciona o inicia un conteo físico"
            description="El modo ciego oculta el inventario teórico durante la captura y muestra varianzas exactas antes de ajustar existencias."
          />
        ) : (
          <CycleCountSessionPanel
            key={`${activeSession.id}:${activeSession.state}:${activeSession.lines.length}`}
            session={activeSession}
            items={items}
            uoms={uoms}
            timezone={timezone}
            canManageInventory={canManageInventory}
            canOperateFloor={canOperateFloor}
          />
        )}
      </GlassPanel>
    </div>
  );
}
