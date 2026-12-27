"use client";

import {
  Activity,
  History,
  Lock,
  MoreHorizontal,
  RefreshCw,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  GlassPanel,
  PillBar,
  StatusPill,
  type PillBarItem,
  cn,
} from "@dolphin/ui";
import { MenuExitLink } from "@/components/shell/MenuExitLink";
import type { ActiveOperator } from "@/lib/operator-pin";

export interface KdsHudMetrics {
  inPrepCount: number;
  readyWaitingCount: number;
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

export function KdsHudBar({
  canOpenMenu,
  locationName,
  operator,
  stations,
  selectedStationId,
  onSelectStation,
  metrics,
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
  const queueVariant = !isOnline
    ? "danger"
    : queuedCount > 0 || isSyncing
      ? "warning"
      : "available";

  const queueLabel = !isOnline
    ? queuedCount > 0
      ? `Sin conexión · ${queuedCount} en cola`
      : "Sin conexión"
    : isSyncing
      ? "Sincronizando..."
      : queuedCount > 0
        ? `${queuedCount} en cola`
        : "En línea";

  return (
    <header className="sticky top-3 z-30 flex flex-col gap-3">
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="flex items-center gap-3">
          {canOpenMenu ? <MenuExitLink /> : null}
          <div className="flex flex-col">
            <h1 className="text-base font-semibold leading-tight text-[var(--ink-primary)]">
              Cocina
            </h1>
            <span className="text-xs text-[var(--ink-muted)]">{locationName}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={queuedCount > 0 && isOnline ? onRetrySync : undefined}
            disabled={!(queuedCount > 0 && isOnline)}
            title={
              queuedCount > 0 && isOnline
                ? "Reintentar sincronización de cola local"
                : queueLabel
            }
            className={cn(
              "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)]",
              queuedCount > 0 && isOnline ? "cursor-pointer" : "cursor-default",
            )}
          >
            <StatusPill variant={queueVariant} size="md">
              <span className="inline-flex items-center gap-1.5">
                {!isOnline ? (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : isSyncing || queuedCount > 0 ? (
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", isSyncing && "animate-spin motion-reduce:animate-none")}
                    aria-hidden="true"
                  />
                ) : (
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{queueLabel}</span>
              </span>
            </StatusPill>
          </button>

          <Button type="button" variant="glass" size="sm" onClick={onOpenPinSwitch}>
            {operator ? (
              <UserCheck className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
            <span>{operator ? operator.fullName : "Entrar con PIN"}</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="glass" size="icon" aria-label="Más opciones">
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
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
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </GlassPanel>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <PillBar
          items={stations}
          value={selectedStationId}
          onValueChange={onSelectStation}
          ariaLabel="Estaciones de cocina"
        />
        <p
          aria-label="Resumen de cocina"
          className="tabular-nums px-1 text-sm text-[var(--ink-secondary)]"
        >
          {metrics.inPrepCount} en preparación · {metrics.readyWaitingCount} listos sin recoger
          {metrics.averagePrepMinutes > 0
            ? ` · ${metrics.averagePrepMinutes} min en promedio`
            : ""}
        </p>
      </div>
    </header>
  );
}
