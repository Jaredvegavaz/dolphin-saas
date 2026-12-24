"use client";

import { useState, type ComponentProps } from "react";
import {
  ArrowDownUp,
  Banknote,
  Lock,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  EmptyState,
  GlassPanel,
  PillBar,
  StatusPill,
} from "@dolphin/ui";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { ActiveSessionPanel } from "./ActiveSessionPanel";
import { BlindCloseDialog } from "./BlindCloseDialog";
import { CashMovementDialog } from "./CashMovementDialog";
import { ClosedHistoryTab } from "./ClosedHistoryTab";
import { OpenShiftDialog } from "./OpenShiftDialog";
import { ZTicketModal } from "./ZTicketModal";
import type { ClosedCashSessionItem, PosTerminalItem } from "./types";

type CashTab = "session" | "history";

export interface CashDeskClientProps {
  timeZone: string;
  terminals: PosTerminalItem[];
  closedHistory: ClosedCashSessionItem[];
  canOperateCash: boolean;
  isManager: boolean;
}

export function CashDeskClient({
  timeZone,
  terminals,
  closedHistory,
  canOperateCash,
  isManager,
}: CashDeskClientProps) {
  const [selectedTerminalId, setSelectedTerminalId] = useState(
    terminals[0]?.id ?? "",
  );
  const [tab, setTab] = useState<CashTab>("session");
  const [openShiftOpen, setOpenShiftOpen] = useState(false);
  const [movementOpen, setMovementOpen] = useState(false);
  const [blindCloseOpen, setBlindCloseOpen] = useState(false);
  const [selectedClosed, setSelectedClosed] =
    useState<ClosedCashSessionItem | null>(null);

  const selectedTerminal =
    terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null;
  const activeSession = selectedTerminal?.activeSession ?? null;

  let primary: ComponentProps<typeof ScreenHeader>["primary"] = null;
  const actions: ScreenAction[] = [];
  if (canOperateCash && selectedTerminal) {
    primary = activeSession
      ? {
          label: esMxMessages.cash.session.blindCount,
          icon: <Lock className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => setBlindCloseOpen(true),
        }
      : {
          label: "Abrir caja",
          icon: <Unlock className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => setOpenShiftOpen(true),
        };
    if (activeSession) {
      actions.push({
        id: "movement",
        label: "Entrada o salida",
        icon: <ArrowDownUp className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => setMovementOpen(true),
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
        <ScreenHeader title={esMxMessages.cash.title} actions={actions} primary={primary} />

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
              Solo puedes consultar. Tu puesto no permite abrir o cerrar la caja ni
              mover efectivo.
            </span>
          </GlassPanel>
        ) : null}

        {terminals.length === 0 ? (
          <EmptyState
            icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
            title="Sin cajas configuradas"
            description="Configura una caja o terminal en esta sucursal para iniciar turnos."
          />
        ) : terminals.length === 1 ? null : (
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
                    </div>
                    <StatusPill variant={isOpen ? "available" : "neutral"}>
                      {isOpen ? "Abierta" : "Cerrada"}
                    </StatusPill>
                  </div>
                  <p className="tabular-nums mt-2 text-xs text-[var(--ink-muted)]">
                    {isOpen && term.activeSession
                      ? `Fondo inicial: ${formatCentsToMxn(term.activeSession.openingCashCents)}`
                      : `Fondo sugerido: ${formatCentsToMxn(term.suggestedFloatCents)}`}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <PillBar
          ariaLabel="Secciones de caja"
          className="self-start"
          value={tab}
          onValueChange={(value) => setTab(value as CashTab)}
          items={[
            { id: "session", label: "Turno actual" },
            { id: "history", label: "Cortes anteriores" },
          ]}
        />

        {tab === "history" ? (
          <ClosedHistoryTab
            closedHistory={closedHistory}
            timeZone={timeZone}
            onSelectSession={setSelectedClosed}
          />
        ) : !selectedTerminal ? null : activeSession ? (
          <ActiveSessionPanel session={activeSession} timeZone={timeZone} isManager={isManager} />
        ) : (
          <EmptyState
            icon={<Unlock className="h-6 w-6" aria-hidden="true" />}
            title="La caja está cerrada"
            description={`Ábrela para cobrar en efectivo. Fondo sugerido: ${formatCentsToMxn(selectedTerminal.suggestedFloatCents)}.`}
          />
        )}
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
