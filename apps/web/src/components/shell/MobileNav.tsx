"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { cn, Sheet, SheetContent, SheetHeader, SheetTitle } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { NavRow } from "./AppSidebar";
import { getPhoneMenu, type AppNavIconKey, type NavAccess } from "./nav-items";

export interface MobileNavProps {
  access: NavAccess;
  activeId: AppNavIconKey;
}

const TAB_CLASS =
  "spatial-focus-ring flex min-h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] text-xs font-medium tracking-[-0.01em]";

function tabTone(active: boolean): string {
  return active
    ? "font-semibold text-[var(--accent-primary)]"
    : "text-[var(--ink-muted)]";
}

/** Phone and portrait tablet menu: the four daily screens plus "Más", which holds the rest. */
export function MobileNav({ access, activeId }: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const { bar, more } = getPhoneMenu(access);
  const activeIsInBar = bar.some((item) => item.id === activeId);

  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--glass-plane-2)] pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center px-1 py-1.5">
        {bar.map((item) => {
          const active = item.id === activeId;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(TAB_CLASS, tabTone(active))}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
          className={cn(TAB_CLASS, tabTone(!activeIsInBar))}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>{esMxMessages.navigation.more}</span>
        </button>
      </div>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] gap-3"
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>{esMxMessages.navigation.more}</SheetTitle>
          </SheetHeader>
          <ul className="flex flex-col">
            {more.map((item) => (
              <li key={item.id}>
                <NavRow
                  item={item}
                  active={item.id === activeId}
                  onNavigate={() => setMoreOpen(false)}
                />
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
