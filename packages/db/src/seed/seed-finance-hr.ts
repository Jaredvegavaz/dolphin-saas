import {
  AccountMoveState,
  ExpenseClaimState,
  PacProvider,
  ShiftAssignmentStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  ATTENDANCE_RECORD_SEEDS,
  JOURNAL_SEEDS,
  SAMPLE_EXPENSES,
  SAMPLE_MOVES,
  SAT_COA_SEEDS,
  SHIFT_SCHEDULE_SEEDS,
} from "./seed-finance-hr-data";
import type { FinanceHrSeedOutput } from "./types";

function requireId(map: Record<string, string>, key: string, label: string): string {
  const id = map[key];
  if (!id) {
    throw new Error(`Missing seeded ${label} "${key}"`);
  }
  return id;
}

function utcDayWithTime(baseDate: Date, dayOffset: number, hour: number, minute: number): Date {
  return new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + dayOffset,
      hour,
      minute,
      0,
      0,
    ),
  );
}

export async function seedFinanceAndHrData(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
  userIds: Record<string, string>,
  employeeIds: Record<string, string>,
  sessionIds: Record<string, string>,
  orderIds: Record<string, string>,
): Promise<FinanceHrSeedOutput> {
  const romaId = requireId(locationIds, "roma-norte", "location");
  const ownerUserId = requireId(userIds, "sofia@casamarea.mx", "user");
  const posSessionId = requireId(sessionIds, "POS/2026/001", "session");
  const paidOrderId = requireId(orderIds, "RN-2026-0001", "order");
  const anchorDate = new Date("2026-12-10T00:00:00.000Z");

  const fiscalConfig = await client.fiscalConfig.upsert({
    where: { organizationId },
    update: {
      rfc: "CMA240101AB1",
      legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
      regimenFiscal: "601",
      expeditionZip: "06700",
      pacProvider: PacProvider.SANDBOX,
      pacSandboxMode: true,
      defaultSerie: "A",
    },
    create: {
      organizationId,
      rfc: "CMA240101AB1",
      legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
      regimenFiscal: "601",
      expeditionZip: "06700",
      pacProvider: PacProvider.SANDBOX,
      pacSandboxMode: true,
      defaultSerie: "A",
      nextFolio: 1,
    },
  });

  const ledgerAccountIds: Record<string, string> = {};
  for (const acc of SAT_COA_SEEDS) {
    const record = await client.ledgerAccount.upsert({
      where: { organizationId_code: { organizationId, code: acc.code } },
      update: {
        satGroupCode: acc.satGroupCode,
        name: acc.name,
        accountType: acc.accountType,
        normalSide: acc.normalSide,
        isActive: true,
      },
      create: {
        organizationId,
        code: acc.code,
        satGroupCode: acc.satGroupCode,
        name: acc.name,
        accountType: acc.accountType,
        normalSide: acc.normalSide,
        isActive: true,
      },
    });
    ledgerAccountIds[acc.code] = record.id;
  }

  const journalIds: Record<string, string> = {};
  for (const j of JOURNAL_SEEDS) {
    const record = await client.journal.upsert({
      where: { organizationId_code: { organizationId, code: j.code } },
      update: {
        name: j.name,
        type: j.type,
        sequencePrefix: j.sequencePrefix,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: null,
        code: j.code,
        name: j.name,
        type: j.type,
        sequencePrefix: j.sequencePrefix,
        nextSequence: j.nextSequence,
        isActive: true,
      },
    });
    journalIds[j.code] = record.id;
  }

  const accountMoveIds: Record<string, string> = {};
  for (const moveSeed of SAMPLE_MOVES) {
    const journalId = requireId(journalIds, moveSeed.journalCode, "journal");
    const move = await client.accountMove.upsert({
      where: {
        organizationId_moveNumber: {
          organizationId,
          moveNumber: moveSeed.moveNumber,
        },
      },
      update: {
        locationId: romaId,
        journalId,
        ref: moveSeed.ref,
        moveType: moveSeed.moveType,
        state: AccountMoveState.POSTED,
        amountUntaxedCents: moveSeed.amountUntaxedCents,
        amountTaxCents: moveSeed.amountTaxCents,
        amountTotalCents: moveSeed.amountTotalCents,
        posSessionId: moveSeed.linkSession ? posSessionId : null,
        notes: moveSeed.notes,
        postedByUserId: ownerUserId,
      },
      create: {
        organizationId,
        locationId: romaId,
        journalId,
        moveNumber: moveSeed.moveNumber,
        ref: moveSeed.ref,
        moveType: moveSeed.moveType,
        state: AccountMoveState.POSTED,
        date: anchorDate,
        amountUntaxedCents: moveSeed.amountUntaxedCents,
        amountTaxCents: moveSeed.amountTaxCents,
        amountTotalCents: moveSeed.amountTotalCents,
        posSessionId: moveSeed.linkSession ? posSessionId : null,
        notes: moveSeed.notes,
        postedAt: anchorDate,
        postedByUserId: ownerUserId,
      },
    });
    accountMoveIds[moveSeed.moveNumber] = move.id;

    const lineCount = await client.accountMoveLine.count({
      where: { moveId: move.id },
    });
    if (lineCount === 0) {
      await client.accountMoveLine.createMany({
        data: moveSeed.lines.map((line) => ({
          organizationId,
          locationId: romaId,
          moveId: move.id,
          accountId: requireId(ledgerAccountIds, line.accountCode, "ledger account"),
          label: line.label,
          debitCents: line.debitCents,
          creditCents: line.creditCents,
          balanceCents: line.debitCents - line.creditCents,
        })),
      });
    }
  }

  const expenseClaimIds: Record<string, string> = {};
  for (const exp of SAMPLE_EXPENSES) {
    const moveId = requireId(accountMoveIds, exp.moveNumber, "account move");
    const employeeId = exp.employeeBadge
      ? requireId(employeeIds, exp.employeeBadge, "employee")
      : null;

    const existing = await client.expenseClaim.findFirst({
      where: { organizationId, moveId, description: exp.description },
      select: { id: true },
    });
    if (existing) {
      expenseClaimIds[exp.key] = existing.id;
    } else {
      const created = await client.expenseClaim.create({
        data: {
          organizationId,
          locationId: romaId,
          employeeId,
          categoryAccountCode: exp.categoryAccountCode,
          supplierName: exp.supplierName,
          supplierRfc: exp.supplierRfc,
          description: exp.description,
          expenseDate: anchorDate,
          amountUntaxedCents: exp.amountUntaxedCents,
          taxCents: exp.taxCents,
          amountTotalCents: exp.amountTotalCents,
          paidBy: exp.paidBy,
          hasCfdi: exp.hasCfdi,
          cfdiUuid: exp.cfdiUuid,
          state: ExpenseClaimState.POSTED,
          moveId,
          createdByUserId: ownerUserId,
        },
      });
      expenseClaimIds[exp.key] = created.id;
    }
  }

  const tokenExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const selfInvoiceToken = await client.selfInvoiceToken.upsert({
    where: { posOrderId: paidOrderId },
    update: {
      locationId: romaId,
      ticketCode: "CM001",
      pinCode: "4829",
      totalCents: 69000,
    },
    create: {
      organizationId,
      locationId: romaId,
      posOrderId: paidOrderId,
      ticketCode: "CM001",
      pinCode: "4829",
      totalCents: 69000,
      expiresAt: tokenExpiresAt,
    },
  });

  const shiftScheduleIds: Record<string, string> = {};
  for (const sched of SHIFT_SCHEDULE_SEEDS) {
    const record = await client.shiftSchedule.upsert({
      where: {
        organizationId_locationId_name: {
          organizationId,
          locationId: romaId,
          name: sched.name,
        },
      },
      update: {
        startTimeHHMM: sched.startTimeHHMM,
        endTimeHHMM: sched.endTimeHHMM,
        unpaidBreakMinutes: sched.unpaidBreakMinutes,
        daysOfWeek: sched.daysOfWeek,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: romaId,
        name: sched.name,
        startTimeHHMM: sched.startTimeHHMM,
        endTimeHHMM: sched.endTimeHHMM,
        unpaidBreakMinutes: sched.unpaidBreakMinutes,
        daysOfWeek: sched.daysOfWeek,
        isActive: true,
      },
    });
    shiftScheduleIds[sched.name] = record.id;
  }

  const attendanceRecordIds: Record<string, string> = {};
  for (const att of ATTENDANCE_RECORD_SEEDS) {
    const employeeId = requireId(employeeIds, att.employeeBadge, "employee");
    const scheduleId = requireId(shiftScheduleIds, att.scheduleName, "shift schedule");
    const existing = await client.attendanceRecord.findFirst({
      // Older demos kept the key inside the note.
      where: {
        organizationId,
        employeeId,
        OR: [{ notes: att.notes }, { notes: { startsWith: `seed:${att.key} ` } }],
      },
      select: { id: true },
    });
    if (existing) {
      attendanceRecordIds[att.key] = existing.id;
      continue;
    }

    const workDate = utcDayWithTime(anchorDate, att.dayOffset, 0, 0);
    const checkInAt = utcDayWithTime(anchorDate, att.dayOffset, att.checkInHour, att.checkInMinute);
    const checkOutAt =
      att.checkOutHour !== null && att.checkOutMinute !== null
        ? utcDayWithTime(anchorDate, att.dayOffset, att.checkOutHour, att.checkOutMinute)
        : null;

    const assignment = await client.shiftAssignment.create({
      data: {
        organizationId,
        locationId: romaId,
        employeeId,
        scheduleId,
        shiftDate: workDate,
        startsAt: checkInAt,
        endsAt: checkOutAt ?? utcDayWithTime(anchorDate, att.dayOffset, 23, 30),
        unpaidBreakMinutes: 30,
        status:
          att.state === "OPEN"
            ? ShiftAssignmentStatus.CONFIRMED
            : ShiftAssignmentStatus.COMPLETED,
      },
    });

    const record = await client.attendanceRecord.create({
      data: {
        organizationId,
        locationId: romaId,
        employeeId,
        shiftAssignmentId: assignment.id,
        workDate,
        checkInAt,
        checkOutAt,
        breakMinutes: att.breakMinutes,
        workedMinutes: att.workedMinutes,
        regularMinutes: att.regularMinutes,
        overtimeMinutes: att.overtimeMinutes,
        inMode: att.inMode,
        outMode: att.outMode,
        state: att.state,
        validatedByUserId: att.state === "VALIDATED" ? ownerUserId : null,
        validatedAt: att.state === "VALIDATED" ? anchorDate : null,
        notes: att.notes,
      },
    });
    attendanceRecordIds[att.key] = record.id;
  }

  return {
    fiscalConfigId: fiscalConfig.id,
    ledgerAccountIds,
    journalIds,
    accountMoveIds,
    expenseClaimIds,
    selfInvoiceTokenIds: { "RN-2026-0001": selfInvoiceToken.id },
    shiftScheduleIds,
    attendanceRecordIds,
  };
}
