"use client";

import { useState, type ComponentProps } from "react";
import { ArrowDownUp, Banknote, Lock, Unlock } from "lucide-react";
import { EmptyState, GlassPanel, PillBar } from "@dolphin/ui";
import { ScreenHeader, type ScreenAction } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { ActiveSessionPanel } from "./ActiveSessionPanel";
import { BlindCloseDialog } from "./BlindCloseDialog";
import { CashMovementDialog } from "./CashMovementDialog";
import { ClosedHistoryList } from "./ClosedHistoryList";
import { OpenShiftDialog } from "./OpenShiftDialog";
import { ZTicketModal } from "./ZTicketModal";
import type { ActiveCashSessionItem, ClosedCashSessionItem, PosTerminalItem } from "./types";

const { session: copy, movements } = esMxMessages.cash;

interface CashDeskClientProps {
  timeZone: string;
  terminals: PosTerminalItem[];
  closedHistory: ClosedCashSessionItem[];
  canOperateCash: boolean;
  isManager: boolean;
}

/** The register is either closed or open; the header always has the one thing that comes next. */
export function CashDeskClient({
  timeZone,
  terminals,
  closedHistory,
  canOperateCash,
  isManager,
}: CashDeskClientProps) {
  const [terminalId, setTerminalId] = useState(terminals[0]?.id ?? "");
  const [dialog, setDialog] = useState<"open" | "movement" | null>(null);
  /** Kept apart from the page data: its report must outlive the shift it closed. */
  const [closing, setClosing] = useState<ActiveCashSessionItem | null>(null);
  const [selectedClosed, setSelectedClosed] = useState<ClosedCashSessionItem | null>(null);

  const terminal = terminals.find((item) => item.id === terminalId) ?? terminals[0] ?? null;
  const session = terminal?.activeSession ?? null;

  let primary: ComponentProps<typeof ScreenHeader>["primary"] = null;
  const actions: ScreenAction[] = [];
  if (canOperateCash && terminal && session) {
    primary = {
      label: copy.closeShift,
      icon: <Lock className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => setClosing(session),
    };
    actions.push({
      id: "movement",
      label: movements.title,
      icon: <ArrowDownUp className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => setDialog("movement"),
    });
  } else if (canOperateCash && terminal) {
    primary = {
      label: copy.openShift,
      icon: <Unlock className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => setDialog("open"),
    };
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-6 p-4 sm:p-6">
      <ScreenHeader title={esMxMessages.cash.title} actions={actions} primary={primary} />

      {terminals.length > 1 ? (
        <PillBar
          ariaLabel="Qué caja"
          className="max-w-full self-start"
          value={terminal?.id ?? ""}
          onValueChange={setTerminalId}
          items={terminals.map((item) => ({ id: item.id, label: item.name }))}
        />
      ) : null}

      {!terminal ? (
        <EmptyState
          icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
          title="Esta sucursal no tiene caja"
          description="Escríbenos para activarla."
        />
      ) : session ? (
        <ActiveSessionPanel session={session} timeZone={timeZone} />
      ) : (
        <EmptyState
          icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
          title={copy.noActiveShift}
          description={
            canOperateCash
              ? "Ábrela para empezar a cobrar."
              : "Tu puesto no permite abrirla. Pídeselo a quien esté en la caja."
          }
        />
      )}

      <ClosedHistoryList
        closedHistory={closedHistory}
        timeZone={timeZone}
        showsTerminal={terminals.length > 1}
        onSelectSession={setSelectedClosed}
      />

      <OpenShiftDialog
        open={dialog === "open"}
        onOpenChange={(open) => setDialog(open ? "open" : null)}
        terminal={terminal}
      />
      {session ? (
        <CashMovementDialog
          open={dialog === "movement"}
          onOpenChange={(open) => setDialog(open ? "movement" : null)}
          sessionId={session.id}
        />
      ) : null}
      {closing ? (
        <BlindCloseDialog
          session={closing}
          isManager={isManager}
          onClose={() => setClosing(null)}
        />
      ) : null}
      <ZTicketModal
        session={selectedClosed}
        timeZone={timeZone}
        onClose={() => setSelectedClosed(null)}
      />
    </GlassPanel>
  );
}
