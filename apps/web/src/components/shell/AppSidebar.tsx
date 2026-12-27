"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { cn, DolphinLogo } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import {
  APP_HOME_NAV_ITEM,
  type AppNavIconKey,
  type AppNavItemConfig,
  type VisibleNavGroup,
} from "./nav-items";

export interface AppSidebarProps {
  organizationName: string;
  groups: readonly VisibleNavGroup[];
  activeId: AppNavIconKey;
  onSearch: () => void;
  branchSwitcher: ReactNode;
  accountMenu: ReactNode;
}

const ROW_CLASS =
  "spatial-focus-ring flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm";

export function NavRow({
  item,
  active,
  onNavigate,
}: {
  item: AppNavItemConfig;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        ROW_CLASS,
        active
          ? "bg-[var(--accent-secondary-soft)] font-semibold text-[var(--accent-primary)]"
          : "spatial-hover-surface font-medium text-[var(--ink-primary)]",
      )}
    >
      <Icon
        className={cn("h-5 w-5 shrink-0", !active && "text-[var(--ink-muted)]")}
        aria-hidden="true"
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

/** Desktop menu: every section in sight, from the restaurant's name to whoever is using it. */
export function AppSidebar({
  organizationName,
  groups,
  activeId,
  onSearch,
  branchSwitcher,
  accountMenu,
}: AppSidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--glass-plane-2)] lg:flex print:hidden">
      <div className="flex flex-col gap-2 px-3 pt-4 pb-3">
        <Link
          href="/app"
          aria-label={`${organizationName}, ir al resumen`}
          className="spatial-focus-ring flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-2"
        >
          <DolphinLogo size="sm" variant="markOnly" />
          <span className="truncate text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
            {organizationName}
          </span>
        </Link>
        {branchSwitcher}
      </div>

      <nav
        aria-label="Navegación principal"
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4"
      >
        <div>
          <button
            type="button"
            onClick={onSearch}
            aria-label={esMxMessages.navigation.openCommandPalette}
            className={cn(
              ROW_CLASS,
              "spatial-hover-surface cursor-pointer font-medium text-[var(--ink-primary)]",
            )}
          >
            <Search className="h-5 w-5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
            <span className="flex-1 text-left">Buscar</span>
            <kbd className="text-xs font-normal text-[var(--ink-muted)]">⌘K</kbd>
          </button>
          <NavRow item={APP_HOME_NAV_ITEM} active={activeId === APP_HOME_NAV_ITEM.id} />
          {groups
            .filter((group) => group.id === "operation")
            .flatMap((group) => group.items)
            .map((item) => (
              <NavRow key={item.id} item={item} active={item.id === activeId} />
            ))}
        </div>

        {groups
          .filter((group) => group.id !== "operation")
          .map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h2 className="px-3 pb-1 text-xs font-medium text-[var(--ink-muted)]">
                {group.label}
              </h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <NavRow item={item} active={item.id === activeId} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-3">{accountMenu}</div>
    </aside>
  );
}
