import {
  AccountMoveType,
  AccountNormalSide,
  AttendanceCheckInMode,
  AttendanceCheckOutMode,
  AttendanceRecordState,
  ExpensePaidBy,
  JournalType,
  LedgerAccountType,
} from "@prisma/client";

export interface SatAccountSeed {
  code: string;
  satGroupCode: string;
  name: string;
  accountType: LedgerAccountType;
  normalSide: AccountNormalSide;
}

export interface JournalSeed {
  code: string;
  name: string;
  type: JournalType;
  sequencePrefix: string;
  nextSequence: number;
}

export interface MoveLineSeed {
  accountCode: string;
  label: string;
  debitCents: number;
  creditCents: number;
}

export interface SampleMoveSeed {
  moveNumber: string;
  journalCode: string;
  moveType: AccountMoveType;
  ref: string;
  notes: string;
  amountUntaxedCents: number;
  amountTaxCents: number;
  amountTotalCents: number;
  linkSession?: boolean;
  lines: readonly MoveLineSeed[];
}

export interface SampleExpenseSeed {
  key: string;
  moveNumber: string;
  categoryAccountCode: string;
  supplierName: string;
  supplierRfc: string | null;
  description: string;
  amountUntaxedCents: number;
  taxCents: number;
  amountTotalCents: number;
  paidBy: ExpensePaidBy;
  hasCfdi: boolean;
  cfdiUuid: string | null;
  employeeBadge?: string;
}

export interface ShiftScheduleSeed {
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
  unpaidBreakMinutes: number;
  daysOfWeek: number[];
}

export interface AttendanceRecordSeed {
  key: string;
  employeeBadge: string;
  scheduleName: string;
  dayOffset: number;
  checkInHour: number;
  checkInMinute: number;
  checkOutHour: number | null;
  checkOutMinute: number | null;
  breakMinutes: number;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  inMode: AttendanceCheckInMode;
  outMode: AttendanceCheckOutMode | null;
  state: AttendanceRecordState;
  notes: string;
}

export const SAT_COA_SEEDS: readonly SatAccountSeed[] = [
  { code: "101.01.01", satGroupCode: "101.01", name: "Caja y efectivo", accountType: LedgerAccountType.ASSET_CASH, normalSide: AccountNormalSide.DEBIT },
  { code: "102.01.01", satGroupCode: "102.01", name: "Bancos nacionales", accountType: LedgerAccountType.ASSET_CASH, normalSide: AccountNormalSide.DEBIT },
  { code: "105.01.02", satGroupCode: "105.01", name: "Clientes nacionales (POS)", accountType: LedgerAccountType.ASSET_RECEIVABLE, normalSide: AccountNormalSide.DEBIT },
  { code: "115.02.01", satGroupCode: "115.02", name: "Materia prima", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "118.01.01", satGroupCode: "118.01", name: "IVA acreditable pagado", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "119.01.01", satGroupCode: "119.01", name: "IVA pendiente de pago", accountType: LedgerAccountType.ASSET_CURRENT, normalSide: AccountNormalSide.DEBIT },
  { code: "201.01.01", satGroupCode: "201.01", name: "Proveedores nacionales", accountType: LedgerAccountType.LIABILITY_PAYABLE, normalSide: AccountNormalSide.CREDIT },
  { code: "201.01.02", satGroupCode: "201.01", name: "Reembolso a empleados", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "205.02.01", satGroupCode: "205.02", name: "Acreedores diversos", accountType: LedgerAccountType.LIABILITY_PAYABLE, normalSide: AccountNormalSide.CREDIT },
  { code: "208.01.01", satGroupCode: "208.01", name: "IVA trasladado cobrado", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "208.02.01", satGroupCode: "208.02", name: "IEPS trasladado cobrado", accountType: LedgerAccountType.LIABILITY_CURRENT, normalSide: AccountNormalSide.CREDIT },
  { code: "401.01.01", satGroupCode: "401.01", name: "Ventas y servicios gravados", accountType: LedgerAccountType.INCOME, normalSide: AccountNormalSide.CREDIT },
  { code: "402.01.01", satGroupCode: "402.01", name: "Devoluciones y descuentos sobre ventas", accountType: LedgerAccountType.INCOME_OTHER, normalSide: AccountNormalSide.DEBIT },
  { code: "403.01.01", satGroupCode: "403.01", name: "Otros ingresos y propinas", accountType: LedgerAccountType.INCOME_OTHER, normalSide: AccountNormalSide.CREDIT },
  { code: "501.01.01", satGroupCode: "501.01", name: "Costo de venta", accountType: LedgerAccountType.EXPENSE_COGS, normalSide: AccountNormalSide.DEBIT },
  { code: "601.54.01", satGroupCode: "601.54", name: "Limpieza y suministros", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.83.01", satGroupCode: "601.83", name: "Gastos no deducibles (sin CFDI)", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
  { code: "601.84.02", satGroupCode: "601.84", name: "Otros gastos generales", accountType: LedgerAccountType.EXPENSE, normalSide: AccountNormalSide.DEBIT },
];

export const JOURNAL_SEEDS: readonly JournalSeed[] = [
  { code: "VENT", name: "Diario de Ventas", type: JournalType.SALE, sequencePrefix: "VENT/2026/", nextSequence: 2 },
  { code: "COMP", name: "Diario de Compras y Gastos", type: JournalType.PURCHASE, sequencePrefix: "COMP/2026/", nextSequence: 3 },
  { code: "CAJA", name: "Diario de Caja Efectivo", type: JournalType.CASH, sequencePrefix: "CAJA/2026/", nextSequence: 1 },
  { code: "BANC", name: "Diario de Bancos", type: JournalType.BANK, sequencePrefix: "BANC/2026/", nextSequence: 1 },
];

export const SAMPLE_MOVES: readonly SampleMoveSeed[] = [
  {
    moveNumber: "VENT/2026/0001",
    journalCode: "VENT",
    moveType: AccountMoveType.OUT_INVOICE,
    ref: "RN-2026-0001",
    notes: "Póliza de venta POS — Ticket RN-2026-0001 (Roma Norte)",
    amountUntaxedCents: 51724,
    amountTaxCents: 8276,
    amountTotalCents: 69000,
    linkSession: true,
    lines: [
      { accountCode: "101.01.01", label: "Cobro en efectivo RN-2026-0001", debitCents: 69000, creditCents: 0 },
      { accountCode: "401.01.01", label: "Consumo alimentos y bebidas gravado", debitCents: 0, creditCents: 51724 },
      { accountCode: "208.01.01", label: "IVA trasladado 16%", debitCents: 0, creditCents: 8276 },
      { accountCode: "403.01.01", label: "Propinas registradas en orden", debitCents: 0, creditCents: 9000 },
    ],
  },
  {
    moveNumber: "COMP/2026/0001",
    journalCode: "COMP",
    moveType: AccountMoveType.EXPENSE_REPORT,
    ref: "GASTO-RN-0001",
    notes: "Compra de insumos de limpieza biodegradables con CFDI",
    amountUntaxedCents: 100000,
    amountTaxCents: 16000,
    amountTotalCents: 116000,
    lines: [
      { accountCode: "601.54.01", label: "Insumos de limpieza biodegradables", debitCents: 100000, creditCents: 0 },
      { accountCode: "118.01.01", label: "IVA acreditable pagado 16%", debitCents: 16000, creditCents: 0 },
      { accountCode: "101.01.01", label: "Salida de caja chica Roma Norte", debitCents: 0, creditCents: 116000 },
    ],
  },
  {
    moveNumber: "COMP/2026/0002",
    journalCode: "COMP",
    moveType: AccountMoveType.EXPENSE_REPORT,
    ref: "GASTO-RN-0002",
    notes: "Reembolso pendiente por compra urgente de hielo sin CFDI",
    amountUntaxedCents: 35000,
    amountTaxCents: 0,
    amountTotalCents: 35000,
    lines: [
      { accountCode: "601.83.01", label: "Compra urgente de hielo y servilletas", debitCents: 35000, creditCents: 0 },
      { accountCode: "201.01.02", label: "Por reembolsar a Carlos Herrera", debitCents: 0, creditCents: 35000 },
    ],
  },
];

export const SAMPLE_EXPENSES: readonly SampleExpenseSeed[] = [
  {
    key: "limpieza-cfdi",
    moveNumber: "COMP/2026/0001",
    categoryAccountCode: "601.54.01",
    supplierName: "Proveedora Limpia MX S.A. de C.V.",
    supplierRfc: "PLM180512XY9",
    description: "Insumos de limpieza biodegradables — Roma Norte",
    amountUntaxedCents: 100000,
    taxCents: 16000,
    amountTotalCents: 116000,
    paidBy: ExpensePaidBy.COMPANY_CASH_DRAWER,
    hasCfdi: true,
    cfdiUuid: "8f4b2a10-6c7d-4e9a-b1f2-1234567890ab",
  },
  {
    key: "hielo-reembolso",
    moveNumber: "COMP/2026/0002",
    categoryAccountCode: "601.83.01",
    supplierName: "Hielera El Polo",
    supplierRfc: null,
    description: "Compra urgente de hielo y servilletas en mercado local",
    amountUntaxedCents: 35000,
    taxCents: 0,
    amountTotalCents: 35000,
    paidBy: ExpensePaidBy.EMPLOYEE_REIMBURSE,
    hasCfdi: false,
    cfdiUuid: null,
    employeeBadge: "CM-MGR-01",
  },
];

export const SHIFT_SCHEDULE_SEEDS: readonly ShiftScheduleSeed[] = [
  {
    name: "Matutino",
    startTimeHHMM: "08:00",
    endTimeHHMM: "16:00",
    unpaidBreakMinutes: 30,
    daysOfWeek: [1, 2, 3, 4, 5, 6],
  },
  {
    name: "Vespertino",
    startTimeHHMM: "15:30",
    endTimeHHMM: "23:30",
    unpaidBreakMinutes: 30,
    daysOfWeek: [1, 2, 3, 4, 5, 6],
  },
];

export const ATTENDANCE_RECORD_SEEDS: readonly AttendanceRecordSeed[] = [
  {
    key: "att-mgr-validated",
    employeeBadge: "CM-MGR-01",
    scheduleName: "Matutino",
    dayOffset: -1,
    checkInHour: 8,
    checkInMinute: 0,
    checkOutHour: 16,
    checkOutMinute: 30,
    breakMinutes: 30,
    workedMinutes: 480,
    regularMinutes: 480,
    overtimeMinutes: 0,
    inMode: AttendanceCheckInMode.KIOSK_PIN,
    outMode: AttendanceCheckOutMode.KIOSK_PIN,
    state: AttendanceRecordState.VALIDATED,
    notes: "seed:att-mgr-validated — Turno matutino completo",
  },
  {
    key: "att-csh-draft",
    employeeBadge: "CM-CSH-01",
    scheduleName: "Matutino",
    dayOffset: -1,
    checkInHour: 8,
    checkInMinute: 0,
    checkOutHour: 17,
    checkOutMinute: 0,
    breakMinutes: 30,
    workedMinutes: 510,
    regularMinutes: 480,
    overtimeMinutes: 30,
    inMode: AttendanceCheckInMode.KIOSK_PIN,
    outMode: AttendanceCheckOutMode.POS_TERMINAL,
    state: AttendanceRecordState.DRAFT,
    notes: "seed:att-csh-draft — Cierre de caja extendido (30m extra)",
  },
  {
    key: "att-wtr-open",
    employeeBadge: "CM-WTR-01",
    scheduleName: "Vespertino",
    dayOffset: 0,
    checkInHour: 15,
    checkInMinute: 30,
    checkOutHour: null,
    checkOutMinute: null,
    breakMinutes: 0,
    workedMinutes: 0,
    regularMinutes: 0,
    overtimeMinutes: 0,
    inMode: AttendanceCheckInMode.KIOSK_PIN,
    outMode: null,
    state: AttendanceRecordState.OPEN,
    notes: "seed:att-wtr-open — Turno vespertino en curso",
  },
];
