"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Printer, TriangleAlert } from "lucide-react";
import { cn, DolphinLogo } from "@dolphin/ui";
import { countLateTickets, usePrintStatus } from "@/components/printing/print-status";
import {
  canUseBackOffice,
  getRegisterMenu,
  type AppNavItemConfig,
  type NavAccess,
} from "./nav-items";
import { StationMenu } from "./StationMenu";

function RegisterTab({ item, active }: { item: AppNavItemConfig; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "spatial-focus-ring inline-flex h-full min-h-11 flex-1 items-center justify-center border-b-2 px-3 text-base font-medium whitespace-nowrap lg:flex-none lg:px-5",
        active
          ? "border-[var(--accent-primary)] text-[var(--ink-primary)]"
          : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
      )}
    >
      {/* Inside Caja, "Caja" would say nothing. */}
      {item.id === "cash" ? "Turno" : item.label}
    </Link>
  );
}

/** Top bar of the register: the same tabs on every screen where people charge. */
export function RegisterBar({
  access,
  locationName,
  personName,
  shiftMissing = false,
}: {
  access: NavAccess;
  locationName: string;
  personName: string;
  shiftMissing?: boolean;
}) {
  const pathname = usePathname();
  const { tabs, more } = getRegisterMenu(access);
  const links = canUseBackOffice(access.memberRole)
    ? [{ href: "/app", label: "Ir a la administración", icon: LayoutDashboard }]
    : more;

  return (
    <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center gap-x-4 border-b border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-4 lg:h-16 lg:flex-nowrap lg:px-5 print:hidden">
      <span className="flex h-16 min-w-0 items-center gap-3 lg:w-44">
        <DolphinLogo app="caja" size="sm" variant="markOnly" />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-base font-semibold text-[var(--ink-primary)]">Caja</span>
          <span className="truncate text-xs text-[var(--ink-muted)]">{locationName}</span>
        </span>
      </span>

      <nav
        aria-label="Caja"
        className="order-last flex h-12 w-full lg:order-none lg:h-full lg:w-auto lg:flex-1"
      >
        {tabs.map((item) => (
          <RegisterTab key={item.id} item={item} active={pathname.startsWith(item.href)} />
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {shiftMissing ? (
          <Link
            href="/app/caja"
            className="spatial-focus-ring hidden min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm font-medium text-[var(--status-warning)] sm:inline-flex"
          >
            <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            Falta abrir caja
          </Link>
        ) : null}
        <LateTicketsLink />
        <StationMenu personName={personName} links={links} />
      </div>
    </header>
  );
}

/** Printers only take space here when a ticket is stuck. */
function LateTicketsLink() {
  const status = usePrintStatus();
  const lateCount = status ? countLateTickets(status) : 0;
  if (lateCount === 0) return null;
  return (
    <Link
      href="/app/impresoras"
      className="spatial-focus-ring hidden min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm font-medium text-[var(--status-warning)] lg:inline-flex"
    >
      <Printer className="h-5 w-5" aria-hidden="true" />
      {lateCount === 1 ? "1 ticket detenido" : `${lateCount} tickets detenidos`}
    </Link>
  );
}
