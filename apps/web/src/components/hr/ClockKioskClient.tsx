"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleCheck, Moon, Sun } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Button,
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
import { describeMinutes } from "@/lib/elapsed";
import { formatClock } from "./format";
import { KioskEmployeeBoard } from "./KioskEmployeeBoard";
import { KioskPinDialog, type KioskPunch } from "./KioskPinDialog";
import type { KioskBootstrapData, KioskEmployeeDto } from "./types";

/** Long enough to read it while walking away from the tablet. */
const NOTICE_MS = 10_000;

/** Entries and exits with a PIN: touch your name, type it, done. */
export function ClockKioskClient({ initialData }: { initialData: KioskBootstrapData }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "spatial-dark";
  const [data, setData] = useState(initialData);
  const [nowMs, setNowMs] = useState(() => Date.parse(initialData.serverNowIso));
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<KioskEmployeeDto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [switchingBranch, setSwitchingBranch] = useState(false);
  const { timezone } = data.location;

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const closeDialog = useCallback(() => setSelected(null), []);

  function selectEmployee(employee: KioskEmployeeDto) {
    setNotice(null);
    setSelected(employee);
  }

  async function changeBranch(locationId: string) {
    setSwitchingBranch(true);
    try {
      const result = await refreshKioskStateAction(locationId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setData(result.data);
      setNotice(null);
    } finally {
      setSwitchingBranch(false);
    }
  }

  async function punch(employee: KioskEmployeeDto, input: KioskPunch): Promise<string | null> {
    const request = {
      employeeId: employee.id,
      locationId: data.location.id,
      pin: input.pin,
      notes: input.notes,
    };
    try {
      if (employee.openAttendance) {
        const result = await clockOutEmployeeAction({
          ...request,
          breakMinutes: input.breakMinutes,
        });
        if (!result.ok) return result.error;
        const { employeeName, checkOutAtIso, workedMinutes, bootstrap } = result.data;
        setData(bootstrap);
        setNotice(
          `${employeeName}, saliste a las ${formatClock(checkOutAtIso, timezone)} Trabajaste ${describeMinutes(workedMinutes)}.`,
        );
      } else {
        const result = await clockInEmployeeAction(request);
        if (!result.ok) return result.error;
        const { employeeName, checkInAtIso, bootstrap } = result.data;
        setData(bootstrap);
        setNotice(`${employeeName}, entraste a las ${formatClock(checkInAtIso, timezone)}`);
      }
    } catch {
      return "No hubo respuesta. Revisa el internet e intenta otra vez.";
    }
    // Back to the names: staying on the same person made a second touch register the exit.
    setSelected(null);
    setSearch("");
    return null;
  }

  const today = formatDateInTimezone(new Date(nowMs), timezone, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <SpatialCanvas theme={theme} className="min-h-dvh px-4 py-5 sm:px-8 sm:py-8">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-base font-semibold text-[var(--ink-secondary)]">Reloj checador</h1>
            <p className="text-5xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)] tabular-nums">
              {formatClock(new Date(nowMs).toISOString(), timezone)}
            </p>
            <p className="text-base text-[var(--ink-secondary)] first-letter:uppercase">{today}</p>
          </div>
          <div className="flex items-center gap-2">
            {data.locations.length > 1 ? (
              <Select
                value={data.location.id}
                onValueChange={(next) => void changeBranch(next)}
                disabled={switchingBranch}
              >
                <SelectTrigger aria-label="Sucursal" className="w-auto gap-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={isDark ? "Modo claro" : "Modo oscuro"}
            >
              {isDark ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
            <Button asChild variant="ghost" size="icon">
              <Link href="/app/asistencia" aria-label="Volver a Asistencia">
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>

        <div role="status">
          {notice ? (
            <p className="flex items-center gap-3 rounded-[var(--radius-card)] bg-[var(--status-available-soft)] px-5 py-4 text-lg font-semibold text-[var(--ink-primary)]">
              <CircleCheck
                className="h-6 w-6 shrink-0 text-[var(--status-available)]"
                aria-hidden="true"
              />
              {notice}
            </p>
          ) : (
            <p className="text-xl font-semibold text-[var(--ink-primary)]">
              Toca tu nombre para registrar tu entrada o salida
            </p>
          )}
        </div>

        <KioskEmployeeBoard
          employees={data.employees}
          search={search}
          timezone={timezone}
          nowMs={nowMs}
          onSearchChange={setSearch}
          onSelect={selectEmployee}
        />
      </main>

      {selected ? (
        <KioskPinDialog
          key={selected.id}
          employee={selected}
          timezone={timezone}
          nowMs={nowMs}
          onSubmit={(input) => punch(selected, input)}
          onClose={closeDialog}
        />
      ) : null}
    </SpatialCanvas>
  );
}
