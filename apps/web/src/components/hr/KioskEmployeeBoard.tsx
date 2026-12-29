"use client";

import { ChevronRight, Search, Users } from "lucide-react";
import { Avatar, AvatarFallback, EmptyState, GlassPanel, Input } from "@dolphin/ui";
import { describeElapsed } from "@/lib/elapsed";
import { getInitials, POS_ROLE_LABELS } from "@/lib/i18n";
import { formatClock } from "./format";
import type { KioskEmployeeDto } from "./types";

/** Below this everybody fits on the screen and searching is slower than looking. */
const SEARCH_FROM = 9;

interface KioskEmployeeBoardProps {
  employees: KioskEmployeeDto[];
  search: string;
  timezone: string;
  nowMs: number;
  onSearchChange: (next: string) => void;
  onSelect: (employee: KioskEmployeeDto) => void;
}

function matches(employee: KioskEmployeeDto, query: string): boolean {
  return [employee.fullName, employee.badgeCode ?? "", POS_ROLE_LABELS[employee.posRole]].some(
    (text) => text.toLowerCase().includes(query),
  );
}

/** Everybody in the branch, split by the only thing that decides what a touch does. */
export function KioskEmployeeBoard({
  employees,
  search,
  timezone,
  nowMs,
  onSearchChange,
  onSelect,
}: KioskEmployeeBoardProps) {
  const shown = employees.filter((employee) => matches(employee, search.trim().toLowerCase()));
  const working = shown.filter((employee) => employee.openAttendance !== null);
  const away = shown.filter((employee) => employee.openAttendance === null);
  const listProps = { timezone, nowMs, onSelect };

  if (employees.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" aria-hidden="true" />}
        title="Todavía no hay nadie en esta sucursal"
        description="Agrega a tu equipo en Personal y ponle un PIN a cada quien."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {employees.length >= SEARCH_FROM ? (
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar tu nombre"
            aria-label="Buscar tu nombre"
            className="pl-10"
          />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p className="text-base text-[var(--ink-secondary)]">
          Nadie se llama así en esta sucursal.
        </p>
      ) : null}
      <EmployeeList title="Por entrar" employees={away} {...listProps} />
      <EmployeeList title="Trabajando" employees={working} {...listProps} />
    </div>
  );
}

function describeEmployee(employee: KioskEmployeeDto, timezone: string, nowMs: number): string {
  if (!employee.hasPin) return "Sin PIN, pídeselo a tu gerente";
  if (employee.openAttendance) {
    const { checkInAtIso } = employee.openAttendance;
    return `Desde las ${formatClock(checkInAtIso, timezone)}, ${describeElapsed(checkInAtIso, nowMs)}`;
  }
  if (employee.todayShift) {
    return `Entra a las ${formatClock(employee.todayShift.startsAtIso, timezone)}`;
  }
  return POS_ROLE_LABELS[employee.posRole];
}

function EmployeeList({
  title,
  employees,
  timezone,
  nowMs,
  onSelect,
}: {
  title: string;
  employees: KioskEmployeeDto[];
  timezone: string;
  nowMs: number;
  onSelect: (employee: KioskEmployeeDto) => void;
}) {
  if (employees.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-[var(--ink-primary)]">
        {title} <span className="font-normal text-[var(--ink-muted)]">{employees.length}</span>
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {employees.map((employee) => (
          <li key={employee.id}>
            <GlassPanel asChild plane={2} radius="card">
              <button
                type="button"
                disabled={!employee.hasPin}
                onClick={() => onSelect(employee)}
                className="spatial-focus-ring flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed"
              >
                <Avatar size="md">
                  <AvatarFallback>{getInitials(employee.fullName)}</AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold text-[var(--ink-primary)]">
                    {employee.fullName}
                  </span>
                  <span className="truncate text-sm text-[var(--ink-secondary)]">
                    {describeEmployee(employee, timezone, nowMs)}
                  </span>
                </span>
                {employee.hasPin ? (
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            </GlassPanel>
          </li>
        ))}
      </ul>
    </section>
  );
}
