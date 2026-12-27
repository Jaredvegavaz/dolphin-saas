"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button, cn, DolphinLogo } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import type { AppNavIconKey, AppNavItemConfig, MainMenu } from "./nav-items";

export interface AppSidebarProps {
  organizationName: string;
  menu: MainMenu;
  activeId: AppNavIconKey;
  onSearch: () => void;
  /** Null with a single branch. */
  branchSwitcher: ReactNode;
  accountMenu: ReactNode;
}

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
        "spatial-focus-ring flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm",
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

function NavList({
  label,
  items,
  activeId,
}: {
  label: string;
  items: readonly AppNavItemConfig[];
  activeId: AppNavIconKey;
}) {
  if (items.length === 0) return null;
  return (
    <ul aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <NavRow item={item} active={item.id === activeId} />
        </li>
      ))}
    </ul>
  );
}

/** Desktop menu. Selling comes first; the rest fits without scrolling. */
export function AppSidebar({
  organizationName,
  menu,
  activeId,
  onSearch,
  branchSwitcher,
  accountMenu,
}: AppSidebarProps) {
  const { sell, daily, manage, settings } = menu;
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--glass-plane-2)] lg:flex print:hidden">
      <div className="flex flex-col gap-2 px-3 pt-4 pb-4">
        <div className="flex items-center gap-1">
          <Link
            href="/app"
            aria-label={`${organizationName}, ir al resumen`}
            className="spatial-focus-ring flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-control)] px-2"
          >
            <DolphinLogo size="sm" variant="markOnly" />
            <span className="truncate text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              {organizationName}
            </span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onSearch}
            aria-label={esMxMessages.navigation.openCommandPalette}
            title="Buscar (⌘K)"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        {branchSwitcher}
        {sell ? (
          <Button asChild variant="brand" className="w-full gap-2">
            <Link href={sell.href}>
              <sell.icon className="h-5 w-5" aria-hidden="true" />
              {sell.label}
            </Link>
          </Button>
        ) : null}
      </div>

      <nav
        aria-label="Navegación principal"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3"
      >
        <NavList label="Hoy" items={daily} activeId={activeId} />
        <div className="mx-3 border-t border-[var(--border-subtle)]" aria-hidden="true" />
        <NavList label="Tu restaurante" items={manage} activeId={activeId} />
        {settings ? (
          <div className="mt-auto">
            <NavRow item={settings} active={settings.id === activeId} />
          </div>
        ) : null}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-3">{accountMenu}</div>
    </aside>
  );
}
