import {
  AccountMoveState,
  AccountMoveType,
  AccountNormalSide,
  AttendanceCheckInMode,
  AttendanceCheckOutMode,
  AttendanceRecordState,
  CfdiMetodoPago,
  CfdiStatus,
  CfdiType,
  EmployeePosRole,
  ExpenseClaimState,
  ExpensePaidBy,
  JournalType,
  LedgerAccountType,
  PacProvider,
  PayrollExportStatus,
  PosOrderSource,
  PosOrderState,
  PosServiceType,
  ShiftAssignmentStatus,
  TaxZone,
  type PrismaClient,
} from "@prisma/client";

export interface FinanceHrFixtures {
  orgId: string;
  locId: string;
  userId: string;
  employeeId: string;
  customerId: string;
  order1Id: string;
  order2Id: string;
  fiscalConfigId: string;
  ledgerAccountId: string;
  journalId: string;
  accountMoveId: string;
  accountMoveLineId: string;
  expenseClaimId: string;
  customerFiscalProfileId: string;
  cfdiDocumentId: string;
  globalCfdiDocumentId: string;
  cfdiGlobalIncludedOrderId: string;
  selfInvoiceTokenId: string;
  shiftScheduleId: string;
  shiftAssignmentId: string;
  attendanceRecordId: string;
  payrollExportBatchId: string;
}

export async function createFinanceHrFixtures(
  client: PrismaClient,
  tag: string,
): Promise<FinanceHrFixtures> {
  const org = await client.organization.create({
    data: { name: `FinHR Org ${tag}`, slug: `finhr-org-${tag}` },
  });
  const loc = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Sucursal FinHR ${tag}`,
      slug: `finhr-loc-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const user = await client.user.create({
    data: { name: `Admin ${tag}`, email: `finhr-${tag}@test.local` },
  });
  const employee = await client.employee.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      userId: user.id,
      fullName: `Empleado ${tag}`,
      badgeCode: `FH-${tag}`,
      posRole: EmployeePosRole.MANAGER,
      hourlyRateCents: 15000,
    },
  });
  const customer = await client.customer.create({
    data: {
      organizationId: org.id,
      preferredLocationId: loc.id,
      fullName: `Cliente Fiscal ${tag}`,
      loyaltyCardCode: `FHC-${tag}`,
    },
  });
  const order1 = await client.posOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      uuid: `finhr-ord1-${tag}`,
      orderNumber: `FH1-${tag}`,
      dailyFolio: 1,
      ticketCode: `F1${tag}`,
      state: PosOrderState.PAID,
      serviceType: PosServiceType.DINE_IN,
      source: PosOrderSource.POS,
      subtotalExclCents: 10000,
      taxCents: 1600,
      totalCents: 11600,
      paidCents: 11600,
    },
  });
  const order2 = await client.posOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      uuid: `finhr-ord2-${tag}`,
      orderNumber: `FH2-${tag}`,
      dailyFolio: 2,
      ticketCode: `F2${tag}`,
      state: PosOrderState.PAID,
      serviceType: PosServiceType.TAKEOUT,
      source: PosOrderSource.POS,
      subtotalExclCents: 20000,
      taxCents: 3200,
      totalCents: 23200,
      paidCents: 23200,
    },
  });

  const fiscalConfig = await client.fiscalConfig.create({
    data: {
      organizationId: org.id,
      rfc: "CMA240101AB1",
      legalName: `Empresa ${tag} S.A. de C.V.`,
      regimenFiscal: "601",
      expeditionZip: "06700",
      pacProvider: PacProvider.SANDBOX,
      pacSandboxMode: true,
      defaultSerie: "A",
      nextFolio: 1,
    },
  });
  const ledgerAccount = await client.ledgerAccount.create({
    data: {
      organizationId: org.id,
      code: "101.01.01",
      satGroupCode: "101.01",
      name: "Caja y efectivo",
      accountType: LedgerAccountType.ASSET_CASH,
      normalSide: AccountNormalSide.DEBIT,
    },
  });
  const journal = await client.journal.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      code: "VENT",
      name: "Diario de Ventas",
      type: JournalType.SALE,
      sequencePrefix: "VENT/2026/",
    },
  });
  const accountMove = await client.accountMove.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      journalId: journal.id,
      moveNumber: `VENT-${tag}`,
      moveType: AccountMoveType.OUT_INVOICE,
      state: AccountMoveState.POSTED,
      date: new Date("2026-12-10T00:00:00.000Z"),
      amountUntaxedCents: 10000,
      amountTaxCents: 1600,
      amountTotalCents: 11600,
      postedByUserId: user.id,
    },
  });
  const accountMoveLine = await client.accountMoveLine.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      moveId: accountMove.id,
      accountId: ledgerAccount.id,
      label: "Venta mostrador",
      debitCents: 11600,
      creditCents: 0,
      balanceCents: 11600,
    },
  });
  const expenseClaim = await client.expenseClaim.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      employeeId: employee.id,
      categoryAccountCode: "601.54.01",
      description: `Gasto ${tag}`,
      expenseDate: new Date("2026-12-10T00:00:00.000Z"),
      amountUntaxedCents: 5000,
      taxCents: 800,
      amountTotalCents: 5800,
      paidBy: ExpensePaidBy.COMPANY_CASH_DRAWER,
      state: ExpenseClaimState.POSTED,
      moveId: accountMove.id,
      createdByUserId: user.id,
    },
  });
  const customerFiscalProfile = await client.customerFiscalProfile.create({
    data: {
      organizationId: org.id,
      customerId: customer.id,
      rfc: "XAXX010101000",
      legalName: `Cliente ${tag}`,
      regimenFiscal: "616",
      fiscalZip: "06700",
      emailForCfdi: `cfdi-${tag}@test.local`,
    },
  });
  const cfdiDocument = await client.cfdiDocument.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      posOrderId: order1.id,
      cfdiType: CfdiType.I,
      serie: "A",
      folio: "1",
      issuerRfc: "CMA240101AB1",
      receiverRfc: "XAXX010101000",
      receiverName: "PUBLICO EN GENERAL",
      receiverZip: "06700",
      receiverRegimen: "616",
      usoCfdi: "S01",
      formaPago: "01",
      metodoPago: CfdiMetodoPago.PUE,
      subtotalCents: 10000,
      totalTaxesCents: 1600,
      totalCents: 11600,
      pacProvider: "SANDBOX",
      satUuid: `uuid-ind-${tag}`,
      status: CfdiStatus.STAMPED,
    },
  });
  const globalCfdiDocument = await client.cfdiDocument.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      isGlobalInvoice: true,
      globalPeriodicity: "04",
      globalMonth: "12",
      globalYear: 2026,
      cfdiType: CfdiType.I,
      serie: "G",
      folio: "1",
      issuerRfc: "CMA240101AB1",
      receiverRfc: "XAXX010101000",
      receiverName: "PUBLICO EN GENERAL",
      receiverZip: "06700",
      receiverRegimen: "616",
      usoCfdi: "S01",
      formaPago: "01",
      metodoPago: CfdiMetodoPago.PUE,
      subtotalCents: 20000,
      totalTaxesCents: 3200,
      totalCents: 23200,
      pacProvider: "SANDBOX",
      satUuid: `uuid-glb-${tag}`,
      status: CfdiStatus.STAMPED,
    },
  });
  const cfdiGlobalIncludedOrder = await client.cfdiGlobalIncludedOrder.create({
    data: {
      organizationId: org.id,
      cfdiDocumentId: globalCfdiDocument.id,
      posOrderId: order2.id,
      amountCents: 23200,
    },
  });
  const selfInvoiceToken = await client.selfInvoiceToken.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      posOrderId: order1.id,
      ticketCode: `TKT-${tag}`,
      pinCode: "1234",
      totalCents: 11600,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      claimedCfdiId: cfdiDocument.id,
    },
  });
  const shiftSchedule = await client.shiftSchedule.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Turno ${tag}`,
      startTimeHHMM: "08:00",
      endTimeHHMM: "16:00",
      unpaidBreakMinutes: 30,
      daysOfWeek: [1, 2, 3, 4, 5],
    },
  });
  const shiftAssignment = await client.shiftAssignment.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      employeeId: employee.id,
      scheduleId: shiftSchedule.id,
      shiftDate: new Date("2026-12-10T00:00:00.000Z"),
      startsAt: new Date("2026-12-10T08:00:00.000Z"),
      endsAt: new Date("2026-12-10T16:30:00.000Z"),
      status: ShiftAssignmentStatus.CONFIRMED,
    },
  });
  const attendanceRecord = await client.attendanceRecord.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      employeeId: employee.id,
      shiftAssignmentId: shiftAssignment.id,
      workDate: new Date("2026-12-10T00:00:00.000Z"),
      checkInAt: new Date("2026-12-10T08:00:00.000Z"),
      checkOutAt: new Date("2026-12-10T16:30:00.000Z"),
      breakMinutes: 30,
      workedMinutes: 480,
      regularMinutes: 480,
      overtimeMinutes: 0,
      inMode: AttendanceCheckInMode.KIOSK_PIN,
      outMode: AttendanceCheckOutMode.KIOSK_PIN,
      state: AttendanceRecordState.VALIDATED,
      validatedByUserId: user.id,
      validatedAt: new Date("2026-12-10T17:00:00.000Z"),
    },
  });
  const payrollExportBatch = await client.payrollExportBatch.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      periodStart: new Date("2026-12-01T00:00:00.000Z"),
      periodEnd: new Date("2026-12-15T23:59:59.000Z"),
      status: PayrollExportStatus.EXPORTED,
      totalRegularMinutes: 480,
      totalOvertimeMinutes: 0,
      totalGrossEstimateCents: 120000,
      totalReportedTipsCents: 9000,
      exportedByUserId: user.id,
    },
  });

  return {
    orgId: org.id,
    locId: loc.id,
    userId: user.id,
    employeeId: employee.id,
    customerId: customer.id,
    order1Id: order1.id,
    order2Id: order2.id,
    fiscalConfigId: fiscalConfig.id,
    ledgerAccountId: ledgerAccount.id,
    journalId: journal.id,
    accountMoveId: accountMove.id,
    accountMoveLineId: accountMoveLine.id,
    expenseClaimId: expenseClaim.id,
    customerFiscalProfileId: customerFiscalProfile.id,
    cfdiDocumentId: cfdiDocument.id,
    globalCfdiDocumentId: globalCfdiDocument.id,
    cfdiGlobalIncludedOrderId: cfdiGlobalIncludedOrder.id,
    selfInvoiceTokenId: selfInvoiceToken.id,
    shiftScheduleId: shiftSchedule.id,
    shiftAssignmentId: shiftAssignment.id,
    attendanceRecordId: attendanceRecord.id,
    payrollExportBatchId: payrollExportBatch.id,
  };
}
