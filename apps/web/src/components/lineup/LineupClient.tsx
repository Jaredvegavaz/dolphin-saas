"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { EmptyState, GlassPanel, Input, PillBar, toast } from "@dolphin/ui";
import {
  removeLineupShiftAction,
  saveLineupShiftAction,
  setLineupKitchenAction,
  type LineupActionResult,
} from "@/actions/lineup";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { useActionTransition } from "@/lib/use-action-transition";
import { CustomShiftDialog } from "./CustomShiftDialog";
import { LineupRow } from "./LineupRow";
import { worksInKitchen, type LineupData, type LineupPerson, type LineupShift } from "./types";

export function LineupClient({
  data,
  sectionTabs,
}: {
  data: LineupData;
  sectionTabs: ReactNode;
}) {
  const { date, today, tomorrow, people, schedules, kitchens } = data;
  const router = useRouter();
  const [isRefreshing, startRefresh] = useActionTransition();
  const [savingId, setSavingId] = useState<string | null>(null);
  const [customFor, setCustomFor] = useState<{
    person: LineupPerson;
    shift: LineupShift | null;
  } | null>(null);

  const covered = new Set(people.flatMap((p) => p.shifts.map((s) => s.kitchenStationId)));
  const uncovered = kitchens.filter((kitchen) => !covered.has(kitchen.id));
  const groups = [
    { label: "Cocina", people: people.filter((p) => p.posRole === "KITCHEN") },
    { label: "Resto del equipo", people: people.filter((p) => p.posRole !== "KITCHEN") },
  ].filter((group) => group.people.length > 0);

  function openDate(next: string) {
    if (!next || next === date) return;
    startRefresh(() => router.push(`/app/alineacion?fecha=${next}`));
  }

  async function run(personId: string, change: () => Promise<LineupActionResult>) {
    setSavingId(personId);
    try {
      const result = await change();
      if (!result.ok) toast.error(result.error);
      startRefresh(() => router.refresh());
      return result.ok;
    } catch {
      toast.error("No pudimos guardar el cambio. Revisa tu conexión.");
      return false;
    } finally {
      setSavingId(null);
    }
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader title="Personal" />
      {sectionTabs}

      <div className="flex flex-wrap items-center gap-2">
        <PillBar
          items={[
            { id: today, label: "Hoy" },
            { id: tomorrow, label: "Mañana" },
          ]}
          value={date}
          onValueChange={openDate}
          ariaLabel="Día"
        />
        <Input
          type="date"
          aria-label="Otro día"
          // Remounted per day so the field follows the shortcuts.
          key={date}
          defaultValue={date}
          onChange={(event) => openDate(event.target.value)}
          className="w-44 tabular-nums"
        />
      </div>

      {uncovered.length > 0 && people.length > 0 ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          Nadie está en: {uncovered.map((kitchen) => kitchen.name).join(", ")}.
        </p>
      ) : null}

      {people.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title="Aún no hay personal"
          description="Agrega a tu gente en Equipo y aquí eliges quién trabaja cada día."
        />
      ) : (
        groups.map((group) => (
          <section key={group.label} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">{group.label}</h2>
            <GlassPanel plane={1} radius="card" className="overflow-hidden">
              <ul className="divide-y divide-[var(--border-subtle)]">
                {group.people.map((person) => (
                  <LineupRow
                    key={person.id}
                    person={person}
                    schedules={schedules}
                    kitchens={worksInKitchen(person.posRole) ? kitchens : []}
                    disabled={savingId === person.id || isRefreshing}
                    onPickSchedule={(shift, scheduleId) =>
                      void run(person.id, () =>
                        saveLineupShiftAction({
                          employeeId: person.id,
                          shiftDate: date,
                          assignmentId: shift?.id ?? null,
                          shift: { scheduleId },
                        }),
                      )
                    }
                    onPickCustom={(shift) => setCustomFor({ person, shift })}
                    onRemove={(shift) =>
                      void run(person.id, () => removeLineupShiftAction({ assignmentId: shift.id }))
                    }
                    onPickKitchen={(shift, kitchenStationId) =>
                      void run(person.id, () =>
                        setLineupKitchenAction({ assignmentId: shift.id, kitchenStationId }),
                      )
                    }
                  />
                ))}
              </ul>
            </GlassPanel>
          </section>
        ))
      )}

      <CustomShiftDialog
        target={customFor}
        onClose={() => setCustomFor(null)}
        onSave={(times) =>
          customFor
            ? run(customFor.person.id, () =>
                saveLineupShiftAction({
                  employeeId: customFor.person.id,
                  shiftDate: date,
                  assignmentId: customFor.shift?.id ?? null,
                  shift: times,
                }),
              )
            : Promise.resolve(false)
        }
      />
    </GlassPanel>
  );
}
