"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Moon, Sun } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Button,
  DolphinLogo,
  GlassPanel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SpatialCanvas,
  toast,
} from "@dolphin/ui";
import {
  clockInEmployeeAction,
  clockOutEmployeeAction,
  refreshKioskStateAction,
} from "@/actions/hr-kiosk";
import { useTheme } from "@/components/theme/ThemeProvider";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import { formatMinutesAsHours } from "@/schemas/hr";
import { KioskEmployeeBoard } from "./KioskEmployeeBoard";
import { KioskPinPanel } from "./KioskPinPanel";
import type { KioskBootstrapData, KioskEmployeeDto } from "./types";

export function ClockKioskClient({
  initialData,
}: {
  initialData: KioskBootstrapData;
}) {
  const { theme, toggleTheme } = useTheme();
  const [data, setData] = useState<KioskBootstrapData>(initialData);
  const [nowMs, setNowMs] = useState(() => Date.parse(initialData.serverNowIso));
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialData.employees.find((e) => e.hasPin)?.id ?? null,
  );
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | undefined>();
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [switchingBranch, setSwitchingBranch] = useState(false);
  const [lastBanner, setLastBanner] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.employees;
    return data.employees.filter(
      (emp) =>
        emp.fullName.toLowerCase().includes(q) ||
        (emp.badgeCode?.toLowerCase().includes(q) ?? false) ||
        POS_ROLE_LABELS[emp.posRole].toLowerCase().includes(q),
    );
  }, [data.employees, search]);

  const onShiftEmployees = useMemo(
    () => filteredEmployees.filter((emp) => emp.openAttendance !== null),
    [filteredEmployees],
  );

  const offShiftEmployees = useMemo(
    () => filteredEmployees.filter((emp) => emp.openAttendance === null),
    [filteredEmployees],
  );

  const totalOnShift = useMemo(
    () => data.employees.filter((emp) => emp.openAttendance !== null).length,
    [data.employees],
  );

  const selectedEmployee: KioskEmployeeDto | null = useMemo(
    () => data.employees.find((emp) => emp.id === selectedId) ?? null,
    [data.employees, selectedId],
  );

  function selectEmployee(emp: KioskEmployeeDto) {
    setSelectedId(emp.id);
    setPin("");
    setPinError(undefined);
    setNotes("");
    setBreakMinutes("0");
  }

  async function handleBranchChange(nextLocationId: string) {
    setSwitchingBranch(true);
    try {
      const res = await refreshKioskStateAction(nextLocationId);
      if (res.ok) {
        setData(res.data);
        setSelectedId(res.data.employees.find((e) => e.hasPin)?.id ?? null);
        setPin("");
        setPinError(undefined);
        setLastBanner(null);
      }
    } finally {
      setSwitchingBranch(false);
    }
  }

  async function handlePinSubmit(submittedPin: string) {
    if (!selectedEmployee) return;
    setPinError(undefined);
    setSubmitting(true);

    try {
      if (selectedEmployee.openAttendance === null) {
        const res = await clockInEmployeeAction({
          employeeId: selectedEmployee.id,
          locationId: data.location.id,
          pin: submittedPin,
          notes,
        });
        if (!res.ok) {
          setPinError(res.error);
          setPin("");
          return;
        }
        const timeStr = formatDateInTimezone(
          res.data.checkInAtIso,
          data.location.timezone,
          { hour: "2-digit", minute: "2-digit", hour12: false },
        );
        const msg = `${res.data.employeeName} · ${esMxMessages.hr.kiosk.clockedInAt.replace("{time}", timeStr)}`;
        setData(res.data.bootstrap);
        setLastBanner(msg);
        toast.success(msg);
        setPin("");
        setNotes("");
      } else {
        const parsedBreak = Number.parseInt(breakMinutes, 10);
        const safeBreak = Number.isFinite(parsedBreak) ? parsedBreak : 0;
        const res = await clockOutEmployeeAction({
          employeeId: selectedEmployee.id,
          locationId: data.location.id,
          pin: submittedPin,
          breakMinutes: safeBreak,
          notes,
        });
        if (!res.ok) {
          setPinError(res.error);
          setPin("");
          return;
        }
        const timeStr = formatDateInTimezone(
          res.data.checkOutAtIso,
          data.location.timezone,
          { hour: "2-digit", minute: "2-digit", hour12: false },
        );
        const msg = `${res.data.employeeName} · Salida ${timeStr} (${formatMinutesAsHours(res.data.regularMinutes)} reg, ${formatMinutesAsHours(res.data.overtimeMinutes)} extra)`;
        setData(res.data.bootstrap);
        setLastBanner(msg);
        toast.success(msg);
        setPin("");
        setNotes("");
        setBreakMinutes("0");
      }
    } catch {
      setPinError("Error de conexión. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  const liveDate = new Date(nowMs);
  const liveClockStr = formatDateInTimezone(liveDate, data.location.timezone, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const liveDateStr = formatDateInTimezone(liveDate, data.location.timezone, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <SpatialCanvas className="min-h-dvh p-4 sm:p-6">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
        <GlassPanel
          plane={2}
          radius="window"
          className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6"
        >
          <div className="flex items-center gap-3.5">
            <DolphinLogo variant="markOnly" size="md" />
            <div>
              <h1 className="text-lg font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-xl">
                {esMxMessages.hr.kiosk.title}
              </h1>
              <p className="text-xs capitalize text-[var(--ink-secondary)] sm:text-sm">
                {data.location.name} · {liveDateStr}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <GlassPanel
              plane={1}
              radius="pill"
              className="flex items-center gap-2.5 px-4 py-2"
            >
              <Clock
                className="h-4 w-4 text-[var(--accent-secondary)]"
                aria-hidden="true"
              />
              <span className="tabular-nums text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                {liveClockStr}
              </span>
            </GlassPanel>

            {data.locations.length > 1 ? (
              <Select
                value={data.location.id}
                onValueChange={handleBranchChange}
                disabled={switchingBranch}
              >
                <SelectTrigger
                  aria-label="Cambiar sucursal del reloj"
                  className="w-44"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <Button
              type="button"
              variant="glass"
              size="icon"
              onClick={toggleTheme}
              aria-label={
                theme === "spatial-dark"
                  ? "Cambiar a modo claro"
                  : "Cambiar a modo oscuro"
              }
            >
              {theme === "spatial-dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <Button asChild variant="glass" size="sm">
              <Link href="/app/asistencia">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Asistencias</span>
              </Link>
            </Button>
          </div>
        </GlassPanel>

        <div className="grid gap-5 lg:grid-cols-[1.25fr_0.95fr]">
          <KioskEmployeeBoard
            totalCount={data.employees.length}
            totalOnShift={totalOnShift}
            filteredCount={filteredEmployees.length}
            onShiftEmployees={onShiftEmployees}
            offShiftEmployees={offShiftEmployees}
            selectedId={selectedId}
            search={search}
            timezone={data.location.timezone}
            nowMs={nowMs}
            onSearchChange={setSearch}
            onSelect={selectEmployee}
          />

          <KioskPinPanel
            selectedEmployee={selectedEmployee}
            timezone={data.location.timezone}
            nowMs={nowMs}
            lastBanner={lastBanner}
            breakMinutes={breakMinutes}
            notes={notes}
            pin={pin}
            pinError={pinError}
            submitting={submitting}
            onBreakMinutesChange={setBreakMinutes}
            onNotesChange={setNotes}
            onPinChange={(next) => {
              setPin(next);
              if (pinError) setPinError(undefined);
            }}
            onPinComplete={handlePinSubmit}
          />
        </div>
      </div>
    </SpatialCanvas>
  );
}
