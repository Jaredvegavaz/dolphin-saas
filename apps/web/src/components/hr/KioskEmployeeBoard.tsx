"use client";

import { LogIn, LogOut, Search, Users } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Avatar,
  AvatarFallback,
  Badge,
  EmptyState,
  GlassPanel,
  Input,
  StatusPill,
} from "@dolphin/ui";
import { getInitials, POS_ROLE_LABELS } from "@/lib/i18n";
import type { KioskEmployeeDto } from "./types";

export function formatElapsedCompact(startIso: string, nowMs: number): string {
  const diffMin = Math.max(
    0,
    Math.floor((nowMs - Date.parse(startIso)) / 60_000),
  );
  const hours = Math.floor(diffMin / 60);
  const minutes = diffMin % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export function KioskEmployeeBoard({
  totalCount,
  totalOnShift,
  filteredCount,
  onShiftEmployees,
  offShiftEmployees,
  selectedId,
  search,
  timezone,
  nowMs,
  onSearchChange,
  onSelect,
}: {
  totalCount: number;
  totalOnShift: number;
  filteredCount: number;
  onShiftEmployees: KioskEmployeeDto[];
  offShiftEmployees: KioskEmployeeDto[];
  selectedId: string | null;
  search: string;
  timezone: string;
  nowMs: number;
  onSearchChange: (next: string) => void;
  onSelect: (emp: KioskEmployeeDto) => void;
}) {
  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill variant="available" size="md">
            En turno ({totalOnShift})
          </StatusPill>
          <StatusPill variant="neutral" size="md">
            Fuera de turno ({totalCount - totalOnShift})
          </StatusPill>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar colaborador..."
            aria-label="Buscar colaborador"
            className="pl-10"
          />
        </div>
      </div>

      {filteredCount === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="Sin colaboradores coincidentes"
          description="No hay personal activo en esta sucursal que coincida con la búsqueda."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <EmployeeBoardSection
            title="En turno"
            employees={onShiftEmployees}
            selectedId={selectedId}
            onSelect={onSelect}
            timezone={timezone}
            nowMs={nowMs}
            emptyHint="Ningún colaborador está en turno actualmente."
          />
          <EmployeeBoardSection
            title="Fuera de turno"
            employees={offShiftEmployees}
            selectedId={selectedId}
            onSelect={onSelect}
            timezone={timezone}
            nowMs={nowMs}
            emptyHint="Todo el personal activo se encuentra en turno."
          />
        </div>
      )}
    </GlassPanel>
  );
}

function EmployeeBoardSection({
  title,
  employees,
  selectedId,
  onSelect,
  timezone,
  nowMs,
  emptyHint,
}: {
  title: string;
  employees: KioskEmployeeDto[];
  selectedId: string | null;
  onSelect: (emp: KioskEmployeeDto) => void;
  timezone: string;
  nowMs: number;
  emptyHint: string;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-sm font-semibold text-[var(--ink-secondary)]">
        {title}
      </h2>
      {employees.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--ink-muted)]">
          {emptyHint}
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {employees.map((emp) => {
            const isSelected = emp.id === selectedId;
            const isOpen = emp.openAttendance !== null;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => onSelect(emp)}
                className={`spatial-focus-ring flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-card)] border p-3 text-left transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.98] ${
                  isSelected
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] shadow-[var(--elevation-1)]"
                    : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] hover:bg-[var(--glass-plane-3)]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar size="sm">
                    <AvatarFallback>{getInitials(emp.fullName)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {emp.fullName}
                    </p>
                    <p className="truncate text-xs text-[var(--ink-secondary)]">
                      {POS_ROLE_LABELS[emp.posRole]}
                      {!emp.hasPin ? " · Sin PIN" : ""}
                    </p>
                  </div>
                </div>

                {isOpen && emp.openAttendance ? (
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusPill variant="available" size="sm">
                      <LogIn className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {formatDateInTimezone(
                          emp.openAttendance.checkInAtIso,
                          timezone,
                          { hour: "2-digit", minute: "2-digit", hour12: false },
                        )}
                      </span>
                    </StatusPill>
                    <span className="tabular-nums text-[11px] font-medium text-[var(--ink-secondary)]">
                      {formatElapsedCompact(
                        emp.openAttendance.checkInAtIso,
                        nowMs,
                      )}
                    </span>
                  </div>
                ) : emp.todayShift ? (
                  <Badge variant="neutral" size="sm">
                    <LogOut className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {formatDateInTimezone(
                        emp.todayShift.startsAtIso,
                        timezone,
                        { hour: "2-digit", minute: "2-digit", hour12: false },
                      )}
                    </span>
                  </Badge>
                ) : (
                  <Badge variant="neutral" size="sm">
                    Disponible
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
