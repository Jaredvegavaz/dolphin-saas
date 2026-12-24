"use client";

import {
  Activity,
  Clock,
  History,
  Lock,
  Monitor,
  RefreshCw,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  Button,
  DolphinLogo,
  GlassPanel,
  PillBar,
  StatusPill,
  type PillBarItem,
  cn,
} from "@dolphin/ui";
import { MenuExitLink } from "@/components/shell/MenuExitLink";
import type { ActiveOperator } from "@/lib/operator-pin";
import { POS_ROLE_LABELS } from "@/lib/i18n";

export interface KdsHudMetrics {
  activeCount: number;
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

  const wakeLabel =
    wakeLockStatus === "active"
      ? "Pantalla activa"
      : wakeLockStatus === "unsupported"
        ? "La pantalla puede apagarse"
        : "Activar pantalla";

  return (
    <header className="sticky top-3 z-30 flex flex-col gap-3">
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="flex items-center gap-3">
          {canOpenMenu ? <MenuExitLink /> : null}
          <DolphinLogo size="sm" label="dolphin cocina" />
          <div className="h-6 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <div className="flex flex-col">
            <span className="text-sm font-semibold leading-tight text-[var(--ink-primary)]">
              Cocina
            </span>
            <span className="text-xs text-[var(--ink-muted)]">{locationName}</span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Resumen de cocina"
        >
          <div className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5">
            <span className="text-xs text-[var(--ink-muted)]">Pedidos activos</span>
            <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {metrics.activeCount}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5">
            <span className="text-xs text-[var(--ink-muted)]">En preparación</span>
            <span className="tabular-nums text-sm font-semibold text-[var(--accent-secondary)]">
              {metrics.inPrepCount}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5">
            <span className="text-xs text-[var(--ink-muted)]">Listos sin recoger</span>
            <span className="tabular-nums text-sm font-semibold text-[var(--status-available)]">
              {metrics.readyWaitingCount}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5">
            <Clock className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            <span className="text-xs text-[var(--ink-muted)]">Tiempo promedio</span>
            <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {metrics.averagePrepMinutes} min
            </span>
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
              "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-pill)]",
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

          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={onToggleWakeLock}
            disabled={wakeLockStatus === "unsupported"}
            aria-pressed={wakeLockStatus === "active"}
            title="Mantener pantalla encendida durante el servicio"
          >
            <Monitor
              className={cn(
                "h-4 w-4",
                wakeLockStatus === "active"
                  ? "text-[var(--status-available)]"
                  : "text-[var(--ink-muted)]",
              )}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">{wakeLabel}</span>
          </Button>

          <Button
            type="button"
            variant={ttsEnabled ? "brand" : "glass"}
            size="sm"
            onClick={onToggleTts}
            aria-pressed={ttsEnabled}
            title="Lectura en voz alta de pedidos nuevos y alergias"
          >
            {ttsEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Leer en voz alta</span>
          </Button>

          <Button
            type="button"
            variant={soundEnabled ? "glass" : "ghost"}
            size="icon"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "Silenciar alertas sonoras" : "Activar alertas sonoras"}
            title={soundEnabled ? "Alertas sonoras activas" : "Alertas sonoras silenciadas"}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
          </Button>

          <Button type="button" variant="glass" size="sm" onClick={onOpenShiftSummary}>
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span>Resumen</span>
          </Button>

          <Button type="button" variant="glass" size="sm" onClick={onOpenHistory}>
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Historial</span>
          </Button>

          <Button type="button" variant="glass" size="sm" onClick={onOpenPinSwitch}>
            {operator ? (
              <UserCheck className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
            <span>
              {operator
                ? `${operator.fullName} · ${POS_ROLE_LABELS[operator.posRole]}`
                : "PIN operador"}
            </span>
          </Button>
        </div>
      </GlassPanel>

      <div className="flex items-center justify-between gap-3">
        <PillBar
          items={stations}
          value={selectedStationId}
          onValueChange={onSelectStation}
          ariaLabel="Estaciones de cocina"
        />
      </div>
    </header>
  );
}
