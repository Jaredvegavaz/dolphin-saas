import Link from "next/link";
import { cn } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";

const SECTIONS = [
  { id: "team", href: "/app/equipo", label: esMxMessages.navigation.staffTeam },
  { id: "lineup", href: "/app/alineacion", label: esMxMessages.navigation.lineup },
  { id: "attendance", href: "/app/asistencia", label: esMxMessages.navigation.hr },
] as const;

export function StaffSectionTabs({ active }: { active: (typeof SECTIONS)[number]["id"] }) {
  return (
    <nav aria-label={esMxMessages.navigation.staff} className="flex flex-wrap gap-2">
      {SECTIONS.map((section) => (
        <Link
          key={section.id}
          href={section.href}
          aria-current={section.id === active ? "page" : undefined}
          className={cn(
            "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-4 text-sm font-semibold",
            section.id === active
              ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
              : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
          )}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}
