"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  ShieldAlert,
} from "lucide-react";
import {
  Button,
  GlassPanel,
  PillBar,
  type PillBarItem,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { AttendanceApprovalsTab } from "./AttendanceApprovalsTab";
import { PayrollExportTab } from "./PayrollExportTab";
import { SchedulesTab } from "./SchedulesTab";
import type { HrWorkspaceBootstrap } from "./types";

type HrTabKey = "approvals" | "schedules" | "payroll";

export function HrWorkspaceClient({
  initialData,
}: {
  initialData: HrWorkspaceBootstrap;
}) {
  const [activeTab, setActiveTab] = useState<HrTabKey>("approvals");
  const [attendanceRecords, setAttendanceRecords] = useState(
    initialData.attendanceRecords,
  );
  const [schedules, setSchedules] = useState(initialData.schedules);
  const [assignments, setAssignments] = useState(initialData.assignments);
  const [payrollBatches, setPayrollBatches] = useState(
    initialData.payrollBatches,
  );

  const stats = useMemo(() => {
    let openCount = 0;
    let draftCount = 0;
    let validatedCount = 0;
    for (const rec of attendanceRecords) {
      if (rec.state === "OPEN") openCount += 1;
      else if (rec.state === "DRAFT") draftCount += 1;
      else if (rec.state === "VALIDATED") validatedCount += 1;
    }
    const activeSchedules = schedules.filter((s) => s.isActive).length;
    return {
      openCount,
      draftCount,
      validatedCount,
      activeSchedules,
    };
  }, [attendanceRecords, schedules]);

  const tabItems: PillBarItem[] = [
    {
      id: "approvals",
      label: esMxMessages.hr.tabs.approvals,
      count: stats.openCount + stats.draftCount,
      icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "schedules",
      label: "Horarios y turnos",
      count: stats.activeSchedules,
      icon: <CalendarClock className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "payroll",
      label: "Exportar nómina CSV",
      icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.hr.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {esMxMessages.hr.subtitle}
            </p>
          </div>

          <Button asChild variant="brand" size="md">
            <Link href="/reloj">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Abrir reloj checador</span>
            </Link>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <GlassPanel plane={1} radius="card" className="p-3.5">
            <p className="text-xs text-[var(--ink-secondary)]">
              En turno ahora
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--accent-secondary)]">
              {stats.openCount}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-3.5">
            <p className="text-xs text-[var(--ink-secondary)]">
              Por validar (borrador)
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--status-warning)]">
              {stats.draftCount}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-3.5">
            <p className="text-xs text-[var(--ink-secondary)]">
              Validadas en rango
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--status-available)]">
              {stats.validatedCount}
            </p>
          </GlassPanel>
          <GlassPanel plane={1} radius="card" className="p-3.5">
            <p className="text-xs text-[var(--ink-secondary)]">
              Horarios activos
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
              {stats.activeSchedules}
            </p>
          </GlassPanel>
        </div>

        {!initialData.canManageTeam ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              Vista de solo lectura. Solo propietarios o administradores pueden
              aprobar asistencias, editar horarios o exportar nómina.
            </span>
          </GlassPanel>
        ) : null}

        <div className="flex items-center">
          <PillBar
            items={tabItems}
            value={activeTab}
            onValueChange={(next) => setActiveTab(next as HrTabKey)}
            ariaLabel="Secciones de asistencia y nómina"
          />
        </div>

        {activeTab === "approvals" ? (
          <AttendanceApprovalsTab
            records={attendanceRecords}
            onRecordsChange={setAttendanceRecords}
            locations={initialData.locations}
            activeTimezone={initialData.activeLocation.timezone}
            defaultDateFrom={initialData.defaultDateFrom}
            defaultDateTo={initialData.defaultDateTo}
            canManageTeam={initialData.canManageTeam}
          />
        ) : null}

        {activeTab === "schedules" ? (
          <SchedulesTab
            schedules={schedules}
            onSchedulesChange={setSchedules}
            assignments={assignments}
            onAssignmentsChange={setAssignments}
            employees={initialData.employees}
            locations={initialData.locations}
            activeLocation={initialData.activeLocation}
            todayStr={initialData.defaultDateTo}
            canManageTeam={initialData.canManageTeam}
          />
        ) : null}

        {activeTab === "payroll" ? (
          <PayrollExportTab
            initialPreview={initialData.payrollPreview}
            batches={payrollBatches}
            onBatchesChange={setPayrollBatches}
            locations={initialData.locations}
            canManageTeam={initialData.canManageTeam}
          />
        ) : null}
      </GlassPanel>
    </div>
  );
}
