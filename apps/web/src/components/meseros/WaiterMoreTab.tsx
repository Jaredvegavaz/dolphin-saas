"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { GlassPanel } from "@dolphin/ui";
import { signOutAction } from "@/actions/auth";
import { silenceAlertsBeforeSignOut } from "@/lib/ready-alerts/device-alerts";
import type { ReadyAlerts } from "@/lib/ready-alerts/use-ready-alerts";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ReadyAlertsRow } from "./ReadyAlerts";

const ROW_CLASS =
  "spatial-focus-ring spatial-hover-surface flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 text-left text-base font-medium text-[var(--ink-primary)]";

function RowContent({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <>
      <Icon className="h-5 w-5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      <span className="flex-1">{children}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
    </>
  );
}

/** Everything that is not serving: who is using the phone, its look, and the way out. */
export function WaiterMoreTab({
  personName,
  personRole,
  locationName,
  canOpenMenu,
  alerts,
  onChangePerson,
}: {
  personName: string;
  personRole: string | null;
  locationName: string;
  canOpenMenu: boolean;
  alerts: ReadyAlerts;
  onChangePerson: () => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "spatial-dark";

  async function handleSignOut() {
    await silenceAlertsBeforeSignOut();
    await signOutAction();
  }

  return (
    <section aria-label="Más" className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {personName}
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">
          {[personRole, locationName].filter(Boolean).join(", ")}
        </p>
      </header>
      <GlassPanel plane={2} radius="card" className="overflow-hidden">
        <ul className="divide-y divide-[var(--border-subtle)]">
          <li>
            <button type="button" className={ROW_CLASS} onClick={onChangePerson}>
              <RowContent icon={KeyRound}>Entrar con otro PIN</RowContent>
            </button>
          </li>
          <ReadyAlertsRow alerts={alerts} className={ROW_CLASS} />
          <li>
            <button type="button" className={ROW_CLASS} onClick={toggleTheme}>
              <RowContent icon={isDark ? Sun : Moon}>
                {isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              </RowContent>
            </button>
          </li>
          {canOpenMenu ? (
            <li>
              <Link href="/app" className={ROW_CLASS}>
                <RowContent icon={LayoutDashboard}>Ir a la administración</RowContent>
              </Link>
            </li>
          ) : null}
          <li>
            <button type="button" className={ROW_CLASS} onClick={() => void handleSignOut()}>
              <RowContent icon={LogOut}>Cerrar sesión</RowContent>
            </button>
          </li>
        </ul>
      </GlassPanel>
    </section>
  );
}
