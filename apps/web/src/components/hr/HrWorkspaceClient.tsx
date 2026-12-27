"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, CheckCheck, Clock, Plus } from "lucide-react";
import { GlassPanel, PillBar, toast, type PillBarItem } from "@dolphin/ui";
import { bulkValidateAttendanceAction } from "@/actions/hr-attendance-approvals";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { AttendanceTab } from "./AttendanceTab";
import { PayrollTab } from "./PayrollTab";
import { SchedulesTab } from "./SchedulesTab";
import type { HrWorkspaceBootstrap } from "./types";

type HrTab = "attendance" | "schedules" | "payroll";

const TABS: PillBarItem[] = [
  { id: "attendance", label: "Asistencia" },
  { id: "schedules", label: "Horarios" },
  { id: "payroll", label: "Nómina" },
];

export function HrWorkspaceClient({ initialData }: { initialData: HrWorkspaceBootstrap }) {
  const { canManageTeam, activeLocation, locations } = initialData;
  const router = useRouter();
  const [tab, setTab] = useState<HrTab>("attendance");
  const [records, setRecords] = useState(initialData.attendanceRecords);
  const [schedules, setSchedules] = useState(initialData.schedules);
  const [assignments, setAssignments] = useState(initialData.assignments);
  const [batches, setBatches] = useState(initialData.payrollBatches);
  const [creating, setCreating] = useState<"shift" | "schedule" | null>(null);
  const [approving, setApproving] = useState(false);

  const pendingIds = records
    .filter((record) => record.state === "DRAFT" && record.checkOutAtIso !== null)
    .map((record) => record.id);

  async function approvePending() {
    if (approving) return;
    setApproving(true);
    try {
      const result = await bulkValidateAttendanceAction({ attendanceIds: pendingIds });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const updated = new Map(result.data.updatedRows.map((row) => [row.id, row]));
      setRecords((current) => current.map((row) => updated.get(row.id) ?? row));
      toast.success("Asistencias aprobadas");
    } finally {
      setApproving(false);
    }
  }

  const clockAction: ScreenAction = {
    id: "clock",
    label: "Abrir reloj checador",
    icon: <Clock className="h-4 w-4" aria-hidden="true" />,
    onSelect: () => router.push("/reloj"),
  };
  const newScheduleAction: ScreenAction = {
    id: "new-schedule",
    label: "Nuevo horario",
    icon: <Plus className="h-4 w-4" aria-hidden="true" />,
    onSelect: () => setCreating("schedule"),
  };
  const actions = {
    attendance: [clockAction],
    schedules: canManageTeam ? [newScheduleAction] : [],
    payroll: [],
  }[tab];
  const primary = {
    attendance:
      pendingIds.length > 0
        ? {
            label: pendingIds.length === 1 ? "Aprobar 1" : `Aprobar las ${pendingIds.length}`,
            icon: <CheckCheck className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => void approvePending(),
          }
        : null,
    schedules: {
      label: "Asignar turno",
      icon: <CalendarPlus className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => setCreating("shift"),
    },
    payroll: null,
  }[tab];

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title="Horarios y asistencia"
        actions={actions}
        primary={canManageTeam ? primary : null}
      />

      <PillBar
        items={canManageTeam ? TABS : TABS.filter((item) => item.id !== "payroll")}
        value={tab}
        onValueChange={(next) => setTab(next as HrTab)}
        ariaLabel="Secciones de Horarios y asistencia"
        className="max-w-full self-start"
      />

      {tab === "attendance" ? (
        <AttendanceTab
          records={records}
          onRecordsChange={setRecords}
          locations={locations}
          timezone={activeLocation.timezone}
          defaultDateFrom={initialData.defaultDateFrom}
          defaultDateTo={initialData.defaultDateTo}
          canManageTeam={canManageTeam}
        />
      ) : null}

      {tab === "schedules" ? (
        <SchedulesTab
          schedules={schedules}
          onSchedulesChange={setSchedules}
          assignments={assignments}
          onAssignmentsChange={setAssignments}
          employees={initialData.employees}
          locations={locations}
          activeLocation={activeLocation}
          todayStr={initialData.defaultDateTo}
          canManageTeam={canManageTeam}
          creating={creating}
          onCreatingChange={setCreating}
        />
      ) : null}

      {tab === "payroll" ? (
        <PayrollTab
          initialPreview={initialData.payrollPreview}
          batches={batches}
          onBatchesChange={setBatches}
          locations={locations}
        />
      ) : null}
    </GlassPanel>
  );
}
