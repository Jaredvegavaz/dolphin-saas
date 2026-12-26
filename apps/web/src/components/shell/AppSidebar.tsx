"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn, DolphinLogo, GlassPanel } from "@dolphin/ui";
import {
  APP_HOME_NAV_ITEM,
  type AppNavIconKey,
  type AppNavItemConfig,
  type VisibleNavGroup,
} from "./nav-items";

export interface AppSidebarProps {
  groups: readonly VisibleNavGroup[];
  activeId: AppNavIconKey;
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
        "spatial-focus-ring flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm",
        active
          ? "bg-[var(--accent-secondary-soft)] font-semibold text-[var(--accent-secondary)]"
          : "spatial-hover-surface font-medium text-[var(--ink-primary)]",
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{item.label}</span>
    </Link>
  );
}

/** Desktop menu: one section open at a time, starting with the current one. */
export function AppSidebar({ groups, activeId }: AppSidebarProps) {
  const activeGroupId =
    groups.find((group) => group.items.some((item) => item.id === activeId))
      ?.id ?? groups[0]?.id;
  const [openState, setOpenState] = useState({
    forActiveId: activeId,
    openId: activeGroupId as VisibleNavGroup["id"] | undefined,
  });

  // Arriving at another page reopens the section that holds it.
  if (openState.forActiveId !== activeId) {
    setOpenState({ forActiveId: activeId, openId: activeGroupId });
  }

  return (
    <GlassPanel asChild plane={2} radius="sheet">
      <nav
        aria-label="Navegación principal"
        className="flex max-h-[calc(100dvh-2rem)] w-52 flex-col gap-1 overflow-y-auto p-3"
      >
        <Link
          href="/app"
          aria-label="Dolphin, ir a Inicio"
          className="spatial-focus-ring mb-2 flex min-h-11 items-center rounded-[var(--radius-control)] px-2"
        >
          <DolphinLogo size="sm" />
        </Link>

        <NavRow
          item={APP_HOME_NAV_ITEM}
          active={activeId === APP_HOME_NAV_ITEM.id}
        />

        {groups.map((group) => {
          const [onlyItem] = group.items;
          if (onlyItem && group.items.length === 1) {
            return (
              <NavRow key={group.id} item={onlyItem} active={onlyItem.id === activeId} />
            );
          }
          const isOpen = openState.openId === group.id;
          const listId = `nav-group-${group.id}`;
          const holdsActive = group.id === activeGroupId && activeId !== "dashboard";
          return (
            <div key={group.id} className="flex flex-col">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() =>
                  setOpenState({
                    forActiveId: activeId,
                    openId: isOpen ? undefined : group.id,
                  })
                }
                className={cn(
                  "spatial-focus-ring flex min-h-11 cursor-pointer items-center justify-between rounded-[var(--radius-control)] px-3 text-left text-xs font-semibold",
                  holdsActive && !isOpen
                    ? "text-[var(--accent-secondary)]"
                    : "text-[var(--ink-secondary)]",
                )}
              >
                {group.label}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4 transition-transform duration-150 motion-reduce:transition-none",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              <ul id={listId} hidden={!isOpen}>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <NavRow item={item} active={item.id === activeId} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
    </GlassPanel>
  );
}
