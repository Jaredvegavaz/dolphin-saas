"use client";

import { useId } from "react";
import {
  BellRing,
  LayoutGrid,
  Megaphone,
  Moon,
  RefreshCw,
  Sun,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { motion } from "motion/react";
import {
  DolphinLogo,
  GlassPanel,
  SPATIAL_SPRING,
  StatusPill,
  cn,
  useSpatialReducedMotion,
} from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { MenuExitLink } from "@/components/shell/MenuExitLink";
import type { WaiterOperatorDto } from "@/components/meseros/types";
import { POS_ROLE_LABELS } from "@/lib/i18n";

export type WaiterDockTab = "tables" | "ready" | "messages";

export function WaiterHeaderBar({
  canOpenMenu,
  locationName,
  operator,
  userName,
  isOnline,
  syncingOffline,
  pendingQueueCount,
  theme,
  onSyncOffline,
  onOpenPinModal,
  onToggleTheme,
}: {
  canOpenMenu: boolean;
  locationName: string;
  operator: WaiterOperatorDto | null;
  userName: string;
  isOnline: boolean;
  syncingOffline: boolean;
  pendingQueueCount: number;
  theme: "light" | "spatial-dark";
  onSyncOffline: () => void;
  onOpenPinModal: () => void;
  onToggleTheme: () => void;
}) {
  return (
    <header className="sticky top-2 z-30">
      <GlassPanel
        plane={2}
        radius="pill"
        className="flex min-h-14 items-center justify-between gap-2 border border-[var(--border-subtle)] px-3 py-1.5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {canOpenMenu ? (
            <MenuExitLink />
          ) : (
            <DolphinLogo variant="markOnly" size="sm" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
              {esMxMessages.navigation.waiter}
              <span className="hidden font-normal text-[var(--ink-secondary)] sm:inline">
                {" "}
                · {locationName}
              </span>
            </p>
            <button
              type="button"
              onClick={onSyncOffline}
              className="spatial-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] text-xs font-medium text-[var(--ink-secondary)]"
            >
              {syncingOffline ? (
                <RefreshCw
                  className="h-3 w-3 animate-spin text-[var(--accent-secondary)]"
                  aria-hidden="true"
                />
              ) : isOnline ? (
                <Wifi className="h-3 w-3 text-[var(--status-available)]" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3 text-[var(--status-warning)]" aria-hidden="true" />
              )}
              <span>
                {syncingOffline
                  ? "Sincronizando..."
                  : isOnline
                    ? pendingQueueCount > 0
                      ? `${pendingQueueCount} pendiente(s)`
                      : "En línea"
                    : `Sin conexión${pendingQueueCount > 0 ? ` · ${pendingQueueCount}` : ""}`}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenPinModal}
            className="spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-3)] px-3 text-xs font-semibold text-[var(--ink-primary)] shadow-[var(--elevation-1)]"
          >
            <UserCheck className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            <span className="max-w-16 truncate sm:max-w-28">
              {operator ? operator.fullName : userName}
            </span>
            {operator ? (
              <StatusPill variant="occupied" dot={false} className="hidden sm:inline-flex">
                {POS_ROLE_LABELS[operator.posRole]}
              </StatusPill>
            ) : null}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Cambiar tema claro/oscuro"
            className="spatial-focus-ring inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-primary)]"
          >
            {theme === "spatial-dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </GlassPanel>
    </header>
  );
}

export function WaiterBottomDock({
  activeTab,
  readyCount,
  activeMessagesCount,
  onTabChange,
}: {
  activeTab: WaiterDockTab;
  readyCount: number;
  activeMessagesCount: number;
  onTabChange: (tab: WaiterDockTab) => void;
}) {
  const dockId = useId();
  const reducedMotion = useSpatialReducedMotion();

  const dockItems = [
    { id: "tables" as const, label: esMxMessages.waiter.tabs.tables, icon: LayoutGrid },
    {
      id: "ready" as const,
      label: "Listos",
      icon: BellRing,
      badge: readyCount > 0 ? readyCount : undefined,
    },
    {
      id: "messages" as const,
      label: "Avisos",
      icon: Megaphone,
      badge: activeMessagesCount > 0 ? activeMessagesCount : undefined,
    },
  ];

  return (
    <nav
      aria-label="Navegación de meseros"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-4"
    >
      <GlassPanel
        plane={3}
        radius="pill"
        className="pointer-events-auto grid w-full max-w-md grid-cols-3 gap-1 border border-[var(--border-subtle)] p-1.5"
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          const isSelected = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={cn(
                "spatial-focus-ring relative inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-pill)] px-3 text-sm font-semibold transition-colors select-none",
                isSelected
                  ? "text-[var(--accent-secondary-foreground)]"
                  : "text-[var(--ink-secondary)]",
              )}
            >
              {isSelected ? (
                reducedMotion ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[var(--radius-pill)] bg-[var(--accent-secondary)] shadow-[var(--elevation-1)]"
                  />
                ) : (
                  <motion.span
                    aria-hidden="true"
                    layoutId={`waiter-dock-${dockId}`}
                    transition={SPATIAL_SPRING}
                    className="pointer-events-none absolute inset-0 rounded-[var(--radius-pill)] bg-[var(--accent-secondary)] shadow-[var(--elevation-1)]"
                  />
                )
              ) : null}
              <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="relative z-10 truncate">{item.label}</span>
              {item.badge !== undefined ? (
                <span className="tabular-nums relative z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] px-1.5 text-xs font-semibold text-[var(--accent-primary-foreground)]">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </GlassPanel>
    </nav>
  );
}
