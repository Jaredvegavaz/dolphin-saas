"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Maximize2, Printer, TriangleAlert } from "lucide-react";
import { Button, cn, DolphinLogo } from "@dolphin/ui";
import { countLateTickets, usePrintStatus } from "@/components/printing/print-status";
import { StationMenu } from "@/components/shell/StationMenu";
import { OpenAccountsMenu } from "./OpenAccountsMenu";
import type { PosWorkspaceBootstrap } from "./types";

const TAB_CLASS =
  "spatial-focus-ring inline-flex h-full min-h-11 shrink-0 cursor-pointer items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap sm:px-4";
const IDLE_TAB = "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]";

function TabLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn(TAB_CLASS, IDLE_TAB)}>
      {children}
    </Link>
  );
}

/** Top bar of the cashier's computer. */
export function PosTopBar({
  bootstrap,
  activeOrderId,
  personName,
  canOpenMenu,
}: {
  bootstrap: PosWorkspaceBootstrap;
  activeOrderId: string | null;
  personName: string;
  canOpenMenu: boolean;
}) {
  return (
    <header className="z-30 flex shrink-0 flex-wrap items-center gap-x-4 border-b border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-4 lg:h-16 lg:flex-nowrap lg:px-5">
      <span className="flex h-16 min-w-0 items-center gap-3 lg:w-44">
        <DolphinLogo app="caja" size="sm" variant="markOnly" />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-base font-semibold text-[var(--ink-primary)]">Caja</span>
          <span className="truncate text-xs text-[var(--ink-muted)]">
            {bootstrap.locationName}
          </span>
        </span>
      </span>

      <nav
        aria-label="Caja"
        className="no-scrollbar order-last -mx-1 flex h-12 w-full overflow-x-auto lg:order-none lg:mx-0 lg:h-full lg:w-auto lg:flex-1"
      >
        <h1 className={cn(TAB_CLASS, "border-[var(--accent-primary)] text-[var(--ink-primary)]")}>
          Vender
        </h1>
        <OpenAccountsMenu
          orders={bootstrap.openOrders}
          activeOrderId={activeOrderId}
          triggerClassName={cn(TAB_CLASS, IDLE_TAB)}
        />
        {canOpenMenu ? (
          <>
            <TabLink href="/app/mesas">Mesas</TabLink>
            <TabLink href="/app/caja">
              {bootstrap.activeSession ? "Turno" : "Abrir turno"}
            </TabLink>
          </>
        ) : null}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {bootstrap.activeSession ? null : (
          <span className="hidden items-center gap-2 text-sm font-medium text-[var(--status-warning)] sm:inline-flex">
            <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            Sin turno de caja
          </span>
        )}
        <PrintersLabel canOpen={canOpenMenu} />
        <StationMenu personName={personName} canOpenMenu={canOpenMenu} />
      </div>
    </header>
  );
}

function PrintersLabel({ canOpen }: { canOpen: boolean }) {
  const status = usePrintStatus();
  if (!status || status.printersCount === 0) return null;
  const lateCount = countLateTickets(status);
  const label =
    lateCount === 0
      ? "Impresoras al día"
      : lateCount === 1
        ? "1 ticket detenido"
        : `${lateCount} tickets detenidos`;
  const className = cn(
    "hidden min-h-11 items-center gap-2 text-sm lg:inline-flex",
    lateCount > 0 ? "font-medium text-[var(--status-warning)]" : "text-[var(--ink-muted)]",
  );
  const content = (
    <>
      <Printer className="h-5 w-5" aria-hidden="true" />
      {label}
    </>
  );
  return canOpen ? (
    <Link
      href="/app/impresoras"
      className={cn(className, "spatial-focus-ring rounded-[var(--radius-control)] px-2")}
    >
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}

/** Heading of one table's account, opened inside the administration. */
export function TableAccountHeader({
  tableName,
  activeOrderId,
}: {
  tableName: string;
  activeOrderId: string | null;
}) {
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        <Button asChild variant="ghost" size="icon" className="-ml-2">
          <Link href="/app/mesas" aria-label="Volver a mesas">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
        </Button>
        <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {tableName}
        </h1>
      </div>
      {activeOrderId ? (
        <Button asChild variant="glass" size="sm">
          <Link href={`/pos?orderId=${activeOrderId}`}>
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
            Abrir en Caja
          </Link>
        </Button>
      ) : null}
    </header>
  );
}
