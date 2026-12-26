"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import {
  cn,
  GlassPanel,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import type { MemberRole } from "@dolphin/db";
import { esMxMessages } from "@/lib/i18n";
import { NavRow } from "./AppSidebar";
import {
  getMobilePrimaryNavItems,
  type AppNavIconKey,
  type VisibleNavGroup,
} from "./nav-items";

export interface MobileNavProps {
  groups: readonly VisibleNavGroup[];
  activeId: AppNavIconKey;
  memberRole: MemberRole;
}

const TAB_CLASS =
  "spatial-focus-ring flex min-h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-pill)] px-1 text-xs font-medium";

function tabTone(active: boolean): string {
  return active
    ? "bg-[var(--accent-secondary-soft)] font-semibold text-[var(--accent-secondary)]"
    : "text-[var(--ink-secondary)]";
}

/** Phone and portrait tablet menu: the four daily screens plus "Más", which holds every section. */
export function MobileNav({ groups, activeId, memberRole }: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryItems = getMobilePrimaryNavItems(memberRole);
  const activeIsPrimary = primaryItems.some((item) => item.id === activeId);

  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-lg lg:hidden print:hidden"
    >
      <GlassPanel
        plane={3}
        radius="pill"
        className="flex items-center gap-1 px-2 py-1.5"
      >
        {primaryItems.map((item) => {
          const active = item.id === activeId;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(TAB_CLASS, tabTone(active))}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
          className={cn(TAB_CLASS, tabTone(!activeIsPrimary))}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>{esMxMessages.navigation.more}</span>
        </button>
      </GlassPanel>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] gap-5"
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>{esMxMessages.navigation.allSections}</SheetTitle>
          </SheetHeader>
          {groups.map((group) => (
            <section key={group.id} aria-label={group.label}>
              {group.items.length > 1 ? (
                <h3 className="px-3 pb-1 text-xs font-semibold text-[var(--ink-secondary)]">
                  {group.label}
                </h3>
              ) : null}
              <ul className="grid grid-cols-2 gap-x-2 sm:grid-cols-3">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <NavRow
                      item={item}
                      active={item.id === activeId}
                      onNavigate={() => setMoreOpen(false)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </SheetContent>
      </Sheet>
    </nav>
  );
}
