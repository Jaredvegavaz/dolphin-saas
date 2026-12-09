"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Banknote,
  History,
  Printer,
  ShieldAlert,
  Store,
  Unlock,
} from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { ActiveSessionPanel } from "./ActiveSessionPanel";
import { BlindCloseDialog } from "./BlindCloseDialog";
import { CashMovementDialog } from "./CashMovementDialog";
import { ClosedHistoryTab } from "./ClosedHistoryTab";
import { OpenShiftDialog } from "./OpenShiftDialog";
import { ZTicketModal } from "./ZTicketModal";
import type { ClosedCashSessionItem, PosTerminalItem } from "./types";

export interface CashDeskClientProps {
  branchName: string;
  timeZone: string;
  terminals: PosTerminalItem[];
  closedHistory: ClosedCashSessionItem[];
  canOperateCash: boolean;
  isManager: boolean;
}

export function CashDeskClient({
  branchName,
  timeZone,
  terminals,
  closedHistory,
  canOperateCash,
  isManager,
}: CashDeskClientProps) {
  const [selectedTerminalId, setSelectedTerminalId] = useState(
    terminals[0]?.id ?? "",
  );
  const [openShiftOpen, setOpenShiftOpen] = useState(false);
  const [movementOpen, setMovementOpen] = useState(false);
  const [blindCloseOpen, setBlindCloseOpen] = useState(false);
  const [selectedClosed, setSelectedClosed] =
    useState<ClosedCashSessionItem | null>(null);

  const selectedTerminal =
    terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null;
  const activeSession = selectedTerminal?.activeSession ?? null;

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.cash.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Sucursal {branchName} · Apertura, movimientos y corte ciego Z
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="glass" size="sm">
              <Link href="/pos">
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Punto de venta</span>
              </Link>
            </Button>
            <Button asChild variant="glass" size="sm">
              <Link href="/app/impresoras">
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Impresoras</span>
              </Link>
            </Button>
          </div>
        </div>

        {!canOperateCash ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              Solo lectura. Tu rol actual no puede abrir/cerrar turnos ni mover
              efectivo.
            </span>
          </GlassPanel>
        ) : null}

        {terminals.length === 0 ? (
          <EmptyState
            icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
            title="Sin terminales POS configuradas"
            description="Configura una caja o terminal en esta sucursal para iniciar turnos."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {terminals.map((term) => {
              const isSelected = term.id === selectedTerminal?.id;
              const isOpen = term.activeSession !== null;
              return (
                <button
                  key={term.id}
                  type="button"
                  onClick={() => setSelectedTerminalId(term.id)}
                  className={`spatial-focus-ring cursor-pointer rounded-[var(--radius-card)] border p-4 text-left transition-transform duration-150 active:scale-[0.98] ${
                    isSelected
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {term.name}
                      </p>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Modo {term.mode}
                      </p>
                    </div>
                    <StatusPill variant={isOpen ? "available" : "neutral"}>
                      {isOpen ? "OPENED" : "Sin turno abierto"}
                    </StatusPill>
                  </div>
                  <p className="tabular-nums mt-2 text-xs text-[var(--ink-muted)]">
                    {isOpen && term.activeSession
                      ? `Turno ${term.activeSession.code} · Fondo ${formatCentsToMxn(term.activeSession.openingCashCents)}`
                      : `Fondo sugerido: ${formatCentsToMxn(term.suggestedFloatCents)}`}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <Tabs defaultValue="session" className="w-full">
          <TabsList>
            <TabsTrigger value="session">
              <Banknote className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span>Turno actual</span>
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span>Historial de cortes ({closedHistory.length})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="session" className="mt-4">
            {!selectedTerminal ? null : !activeSession ? (
              <EmptyState
                icon={<Unlock className="h-6 w-6" aria-hidden="true" />}
                title={esMxMessages.cash.session.noActiveShift}
                description={`Terminal ${selectedTerminal.name} · Fondo sugerido ${formatCentsToMxn(selectedTerminal.suggestedFloatCents)}`}
                action={
                  canOperateCash ? (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setOpenShiftOpen(true)}
                    >
                      <Unlock className="h-4 w-4" aria-hidden="true" />
                      <span>{esMxMessages.cash.session.openShift}</span>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ActiveSessionPanel
                session={activeSession}
                timeZone={timeZone}
                canOperateCash={canOperateCash}
                isManager={isManager}
                onOpenMovement={() => setMovementOpen(true)}
                onOpenBlindClose={() => setBlindCloseOpen(true)}
              />
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <ClosedHistoryTab
              closedHistory={closedHistory}
              timeZone={timeZone}
              onSelectSession={setSelectedClosed}
            />
          </TabsContent>
        </Tabs>
      </GlassPanel>

      <OpenShiftDialog
        open={openShiftOpen}
        onOpenChange={setOpenShiftOpen}
        terminal={selectedTerminal}
      />

      {activeSession && selectedTerminal ? (
        <>
          <CashMovementDialog
            open={movementOpen}
            onOpenChange={setMovementOpen}
            sessionId={activeSession.id}
            sessionCode={activeSession.code}
          />
          <BlindCloseDialog
            open={blindCloseOpen}
            onOpenChange={setBlindCloseOpen}
            session={activeSession}
            maxClosingDiffCents={selectedTerminal.maxClosingDiffCents}
            isManager={isManager}
          />
        </>
      ) : null}

      <ZTicketModal
        session={selectedClosed}
        timeZone={timeZone}
        onClose={() => setSelectedClosed(null)}
      />
    </div>
  );
}
