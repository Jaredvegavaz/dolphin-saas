"use client";

import { ConciergeBell, LayoutGrid, Megaphone, Menu, RefreshCw, WifiOff } from "lucide-react";
import { Button, cn } from "@dolphin/ui";

export type WaiterTab = "tables" | "ready" | "messages" | "more";

/** Shows up only when something is not reaching the kitchen. */
export function ConnectionNotice({
  isOnline,
  syncing,
  pendingCount,
  onSync,
}: {
  isOnline: boolean;
  syncing: boolean;
  pendingCount: number;
  onSync: () => void;
}) {
  if (isOnline && pendingCount === 0) return null;
  const pending =
    pendingCount === 1 ? "1 pedido guardado sin enviar" : `${pendingCount} pedidos guardados sin enviar`;
  return (
    <div
      role="status"
      className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--status-warning-soft)] px-4 py-2 text-sm font-medium text-[var(--status-warning)]"
    >
      <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="flex-1">
        {isOnline ? pending : `Sin conexión${pendingCount > 0 ? `, ${pending}` : ""}`}
      </span>
      {isOnline ? (
        <Button type="button" variant="ghost" size="sm" loading={syncing} onClick={onSync}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Enviar
        </Button>
      ) : null}
    </div>
  );
}

const TABS = [
  { id: "tables", label: "Mesas", icon: LayoutGrid },
  { id: "ready", label: "Por recoger", icon: ConciergeBell },
  { id: "messages", label: "Avisos", icon: Megaphone },
  { id: "more", label: "Más", icon: Menu },
] as const;

export function WaiterTabBar({
  activeTab,
  readyCount,
  messagesCount,
  onTabChange,
}: {
  activeTab: WaiterTab;
  readyCount: number;
  messagesCount: number;
  onTabChange: (tab: WaiterTab) => void;
}) {
  const counts: Partial<Record<WaiterTab, number>> = {
    ready: readyCount,
    messages: messagesCount,
  };
  return (
    <nav
      aria-label="Navegación de meseros"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--glass-plane-2)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ id, label, icon: Icon }) => {
          const count = counts[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => onTabChange(id)}
              className={cn(
                "spatial-focus-ring flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 text-xs",
                activeTab === id
                  ? "font-semibold text-[var(--accent-primary)]"
                  : "font-medium text-[var(--ink-muted)]",
              )}
            >
              <span className="relative">
                <Icon className="h-6 w-6" aria-hidden="true" />
                {count > 0 ? (
                  <span className="absolute -top-1.5 left-4 inline-flex h-5 min-w-5 items-center justify-center rounded-[var(--radius-tag)] bg-[var(--accent-primary)] px-1 text-xs font-semibold tabular-nums text-[var(--accent-primary-foreground)]">
                    {count}
                    <span className="sr-only"> pendientes</span>
                  </span>
                ) : null}
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
