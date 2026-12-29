"use client";

import Link from "next/link";
import {
  Activity,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  User,
  WifiOff,
} from "lucide-react";
import {
  Button,
  DolphinLogo,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  PillBar,
  type PillBarItem,
} from "@dolphin/ui";
import { signOutAction } from "@/actions/auth";
import type { ActiveOperator } from "@/lib/operator-pin";

export interface KdsHudMetrics {
  cookingCount: number;
  averagePrepMinutes: number;
}

export interface KdsHudBarProps {
  canOpenMenu: boolean;
  locationName: string;
  operator: ActiveOperator | null;
  stations: PillBarItem[];
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
  metrics: KdsHudMetrics;
  /** Time in the restaurant, e.g. "7:42 p.m.". */
  clock: string;
  wakeLockStatus: "active" | "inactive" | "unsupported";
  onToggleWakeLock: () => void;
  ttsEnabled: boolean;
  onToggleTts: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isOnline: boolean;
  queuedCount: number;
  isSyncing: boolean;
  onRetrySync: () => void;
  onOpenPinSwitch: () => void;
  onOpenShiftSummary: () => void;
  onOpenHistory: () => void;
}

/** Name of the kitchen, how much is waiting, and the clock; everything else is in the menu. */
export function KdsHudBar({
  canOpenMenu,
  locationName,
  operator,
  stations,
  selectedStationId,
  onSelectStation,
  metrics,
  clock,
  wakeLockStatus,
  onToggleWakeLock,
  ttsEnabled,
  onToggleTts,
  soundEnabled,
  onToggleSound,
  isOnline,
  queuedCount,
  isSyncing,
  onRetrySync,
  onOpenPinSwitch,
  onOpenShiftSummary,
  onOpenHistory,
}: KdsHudBarProps) {
  // The first pill means "all of them"; with a single kitchen there is nothing to choose.
  const kitchens = stations.slice(1);
  const current =
    kitchens.length === 1
      ? kitchens[0]
      : kitchens.find((station) => station.id === selectedStationId);

  return (
    <header className="sticky top-0 z-30 -mx-4 flex flex-col gap-3 bg-[var(--canvas-base)] px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <DolphinLogo app="cocina" size="md" variant="markOnly" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
              {current?.label ?? "Cocina"}
            </h1>
            <p className="truncate text-sm text-[var(--ink-muted)]">{locationName}</p>
          </div>
        </div>

        <p
          aria-label="Resumen de cocina"
          className="order-last flex w-full gap-5 text-base tabular-nums md:order-none md:w-auto"
        >
          <span className="font-medium text-[var(--ink-primary)]">
            {metrics.cookingCount === 1 ? "1 comanda" : `${metrics.cookingCount} comandas`}
          </span>
          {metrics.averagePrepMinutes > 0 ? (
            <span className="text-[var(--ink-muted)]">
              {metrics.averagePrepMinutes} min en promedio
            </span>
          ) : null}
        </p>
        <time className="hidden text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[var(--ink-primary)] sm:block">
          {clock}
        </time>

        <div className="flex items-center gap-2">
          <Button type="button" variant="glass" onClick={onOpenPinSwitch}>
            {operator ? (
              <User className="h-5 w-5" aria-hidden="true" />
            ) : (
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            )}
            <span className="max-w-32 truncate">
              {operator ? operator.fullName : "Entrar con PIN"}
            </span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="glass" size="icon" aria-label="Más opciones">
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            {/* The menu opens outside the dark canvas, so it needs the theme again. */}
            <DropdownMenuContent data-theme="spatial-dark" align="end" className="min-w-64">
              <DropdownMenuItem onSelect={onOpenShiftSummary}>
                <Activity className="h-4 w-4" aria-hidden="true" />
                Resumen del turno
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onOpenHistory}>
                <History className="h-4 w-4" aria-hidden="true" />
                Historial de pedidos
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem checked={soundEnabled} onCheckedChange={onToggleSound}>
                Sonar con pedidos nuevos
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={ttsEnabled} onCheckedChange={onToggleTts}>
                Leer pedidos en voz alta
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={wakeLockStatus === "active"}
                disabled={wakeLockStatus === "unsupported"}
                onCheckedChange={onToggleWakeLock}
              >
                {wakeLockStatus === "unsupported"
                  ? "Este equipo puede apagar la pantalla"
                  : "Mantener la pantalla encendida"}
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              {canOpenMenu ? (
                <DropdownMenuItem asChild>
                  <Link href="/app">
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span>Ir a la administración</span>
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => void signOutAction()}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {!isOnline || queuedCount > 0 ? (
        <div
          role="status"
          className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--status-warning-soft)] px-4 text-base font-medium text-[var(--status-warning)]"
        >
          <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">
            {isOnline ? "Hay cambios sin guardar" : "Sin conexión, puedes seguir marcando"}
            {queuedCount > 0 ? ` (${queuedCount})` : ""}
          </span>
          {isOnline ? (
            <Button type="button" variant="ghost" loading={isSyncing} onClick={onRetrySync}>
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              Reintentar
            </Button>
          ) : null}
        </div>
      ) : null}

      {kitchens.length > 1 ? (
        <PillBar
          items={stations}
          value={selectedStationId}
          onValueChange={onSelectStation}
          ariaLabel="Estaciones de cocina"
        />
      ) : null}
    </header>
  );
}
