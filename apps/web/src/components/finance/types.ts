import type {
  AccountMoveState,
  AccountMoveType,
  AccountNormalSide,
  CfdiMetodoPago,
  CfdiStatus,
  CfdiType,
  ExpenseClaimState,
  ExpensePaidBy,
  JournalType,
  LedgerAccountType,
} from "@dolphin/db";
import type { CashFlowSummary, PnlSummary } from "@dolphin/domain";
import type { CfdiPacProviderValue, FinanceDateRangeKey } from "@/schemas/finance";

export type FinanceTabKey = "summary" | "ledger" | "expenses" | "cfdi";

export interface PosSalesPeriodSummaryDto {
  ordersCount: number;
  subtotalExclCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  refundsCount: number;
  refundsTotalCents: number;
}

export interface LedgerAccountSummaryDto {
  id: string;
  code: string;
  satGroupCode: string | null;
  name: string;
  accountType: LedgerAccountType;
  normalSide: AccountNormalSide;
  periodDebitCents: number;
  periodCreditCents: number;
  periodNetCents: number;
}

export interface FinanceOverviewDto {
  range: FinanceDateRangeKey;
  startDateStr: string;
  endDateStr: string;
  pnl: PnlSummary;
  cashFlow: CashFlowSummary;
  posSummary: PosSalesPeriodSummaryDto;
  accounts: LedgerAccountSummaryDto[];
  postedMovesCount: number;
}

export interface AccountMoveLineDto {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  label: string;
  debitCents: number;
  creditCents: number;
  balanceCents: number;
}

export interface AccountMoveDto {
  id: string;
  moveNumber: string;
  journalCode: string;
  journalName: string;
  journalType: JournalType;
  ref: string | null;
  moveType: AccountMoveType;
  state: AccountMoveState;
  dateIso: string;
  amountUntaxedCents: number;
  amountTaxCents: number;
  amountTotalCents: number;
  totalDebitCents: number;
  totalCreditCents: number;
  isBalanced: boolean;
  posSessionId: string | null;
  notes: string | null;
  postedAtIso: string | null;
  lines: AccountMoveLineDto[];
}

export interface PendingPosShiftDto {
  id: string;
  code: string;
  terminalName: string;
  openedAtIso: string;
  closedAtIso: string | null;
  ordersCount: number;
  totalSalesCents: number;
  closingDiffCents: number;
}

export interface ExpenseClaimDto {
  id: string;
  categoryAccountCode: string;
  supplierName: string | null;
  supplierRfc: string | null;
  description: string;
  expenseDateIso: string;
  amountUntaxedCents: number;
  taxCents: number;
  amountTotalCents: number;
  paidBy: ExpensePaidBy;
  hasCfdi: boolean;
  cfdiUuid: string | null;
  state: ExpenseClaimState;
  employeeId: string | null;
  employeeName: string | null;
  moveId: string | null;
  moveNumber: string | null;
  createdAtIso: string;
}

export interface EmployeeOptionDto {
  id: string;
  fullName: string;
  badgeCode: string | null;
}

export interface FiscalConfigDto {
  id: string;
  rfc: string;
  legalName: string;
  regimenFiscal: string;
  expeditionZip: string;
  pacProvider: CfdiPacProviderValue;
  pacSandboxMode: boolean;
  defaultSerie: string;
  nextFolio: number;
  updatedAtIso: string;
}

export interface EligibleGlobalOrderDto {
  id: string;
  orderNumber: string;
  ticketCode: string;
  paidAtIso: string;
  subtotalExclCents: number;
  taxCents: number;
  totalCents: number;
  formaPagoCode: string;
}

export interface CfdiDocumentDto {
  id: string;
  isGlobalInvoice: boolean;
  globalPeriodicity: string | null;
  globalMonth: string | null;
  globalYear: number | null;
  includedOrdersCount: number;
  cfdiType: CfdiType;
  serie: string;
  folio: string;
  issuerRfc: string;
  receiverRfc: string;
  receiverName: string;
  receiverZip: string;
  receiverRegimen: string;
  usoCfdi: string;
  formaPago: string;
  metodoPago: CfdiMetodoPago;
  subtotalCents: number;
  discountCents: number;
  totalTaxesCents: number;
  totalCents: number;
  pacProvider: string;
  pacInvoiceId: string | null;
  satUuid: string | null;
  status: CfdiStatus;
  cancellationReason: string | null;
  xmlPayload: string | null;
  lastPacError: string | null;
  stampedAtIso: string | null;
  createdAtIso: string;
}

export interface FinanceWorkspaceData {
  activeLocation: {
    id: string;
    name: string;
    timezone: string;
    postalCode: string | null;
    taxZone: "GENERAL_16" | "BORDER_8";
  };
  organizationFiscalHint: {
    rfc: string | null;
    legalName: string | null;
    regimenFiscal: string | null;
  };
  overview: FinanceOverviewDto;
  moves: AccountMoveDto[];
  pendingShifts: PendingPosShiftDto[];
  expenses: ExpenseClaimDto[];
  employees: EmployeeOptionDto[];
  fiscalConfig: FiscalConfigDto | null;
  eligibleGlobalOrders: EligibleGlobalOrderDto[];
  cfdis: CfdiDocumentDto[];
  serverNowIso: string;
}
