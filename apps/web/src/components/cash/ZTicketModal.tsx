"use client";

import { Printer } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { ShiftReport } from "./ShiftReport";
import { useReprintShift } from "./useReprintShift";
import type { ClosedCashSessionItem } from "./types";

/** A past closing, to check it or print it again. */
export function ZTicketModal({
  session,
  timeZone,
  onClose,
}: {
  session: ClosedCashSessionItem | null;
  timeZone: string;
  onClose: () => void;
}) {
  const { isPrinting, reprint } = useReprintShift();
  if (!session) return null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Corte del{" "}
            {formatDateInTimezone(session.closedAt, timeZone, { day: "numeric", month: "long" })}
          </DialogTitle>
          <DialogDescription>
            {[
              formatDateInTimezone(session.closedAt, timeZone, { timeStyle: "short" }),
              session.closedByName ?? session.openedByName,
              session.terminalName,
            ].join(" · ")}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex flex-col gap-4">
          <ShiftReport
            expectedCashCents={session.expectedCashCents}
            countedCashCents={session.closingCashCents}
            differenceCents={session.closingDiffCents}
            summary={session.summary}
            terminalReportCents={session.terminalReportCents}
            ticketText={session.ticketText}
          />
          {session.closingNotes ? (
            <p className="text-sm text-[var(--ink-secondary)]">Nota: {session.closingNotes}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="primary"
            loading={isPrinting}
            onClick={() => reprint(session.id)}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.common.print}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
