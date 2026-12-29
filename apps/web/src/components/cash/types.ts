import type { CashMovementType, PosServiceType, PosSessionState } from "@dolphin/db";
import type { ExpectedCashSummary } from "@dolphin/domain";

export type CashActionErrorCode =
  | "VALIDATION"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "SESSION_EXISTS"
  | "DRAFT_ORDERS_OPEN"
  | "MANAGER_PIN_REQUIRED";

export interface DraftOrderBlocker {
  id: string;
  dailyFolio: number;
  serviceType: PosServiceType;
  customerName: string | null;
  orderNumber: string;
  ticketCode: string;
  tableName: string | null;
  totalCents: number;
}

export interface ClosedSessionReportPayload {
  sessionId: string;
  code: string;
  terminalName: string;
  openedAt: string;
  closedAt: string;
  openedByName: string;
  closedByName: string;
  summary: ExpectedCashSummary;
  closingCashCents: number;
  differenceCents: number;
  discrepancyStatus: string;
  discrepancyLabel: string;
  ordersCount: number;
  /** Null when nobody wrote what the card terminal says. */
  terminalReportCents: number | null;
  ticketText: string;
  printJobId: string | null;
}

export type CashActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      code?: CashActionErrorCode;
      statusCode?: number;
      draftOrders?: DraftOrderBlocker[];
    };

export interface CashMovementItem {
  id: string;
  type: CashMovementType;
  amountCents: number;
  reason: string;
  employeeName: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface ActiveCashSessionItem {
  id: string;
  code: string;
  state: PosSessionState;
  terminalConfigId: string;
  terminalName: string;
  openedAt: string;
  openedByName: string;
  operatorName: string | null;
  openingCashCents: number;
  openingNotes: string | null;
  movements: CashMovementItem[];
  draftOrdersCount: number;
  /** Only populated on SSR when the viewer has manager authority (preserves blind close). */
  managerLiveSummary: ExpectedCashSummary | null;
}

export interface ClosedCashSessionItem {
  id: string;
  code: string;
  terminalConfigId: string;
  terminalName: string;
  openedAt: string;
  closedAt: string;
  openedByName: string;
  closedByName: string | null;
  openingCashCents: number;
  expectedCashCents: number;
  closingCashCents: number;
  closingDiffCents: number;
  closingNotes: string | null;
  summary: ExpectedCashSummary;
  ordersCount: number;
  /** Null when nobody wrote what the card terminal says. */
  terminalReportCents: number | null;
  ticketText: string | null;
}

export interface PosTerminalItem {
  id: string;
  name: string;
  mode: string;
  cashControlEnabled: boolean;
  maxClosingDiffCents: number;
  suggestedFloatCents: number;
  activeSession: ActiveCashSessionItem | null;
}

export const CASH_MOVEMENT_LABELS: Record<CashMovementType, string> = {
  CASH_IN: "Entró dinero",
  CASH_OUT: "Salió dinero",
  OPENING_DIFF: "Diferencia al abrir",
  BETWEEN_SHIFTS: "Retiro o cambio entre turnos",
  CLOSING_DIFF: "Diferencia al cerrar",
};
