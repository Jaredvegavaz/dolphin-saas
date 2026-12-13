import {
  AttendanceRecordState,
  OrderPaymentStatus,
  PosOrderState,
  type TenantDbClient,
  type TenantTxClient,
} from "@dolphin/db";
import { computePayrollGrossEstimateCents, getZonedDateRange } from "@dolphin/domain";
import type {
  PayrollBatchHistoryDto,
  PayrollPreviewRowDto,
  PayrollPreviewSummaryDto,
} from "@/components/hr/types";
import { POS_ROLE_LABELS } from "@/lib/i18n";

export function serializePayrollBatch(row: {
  id: string;
  locationId: string | null;
  periodStart: Date;
  periodEnd: Date;
  status: PayrollBatchHistoryDto["status"];
  totalRegularMinutes: number;
  totalOvertimeMinutes: number;
  totalGrossEstimateCents: number;
  totalReportedTipsCents: number;
  createdAt: Date;
  location: { name: string } | null;
  exportedByUser: { name: string } | null;
}): PayrollBatchHistoryDto {
  return {
    id: row.id,
    locationId: row.locationId,
    locationName: row.location?.name ?? "Todas las sucursales",
    periodStartIso: row.periodStart.toISOString(),
    periodEndIso: row.periodEnd.toISOString(),
    status: row.status,
    totalRegularMinutes: row.totalRegularMinutes,
    totalOvertimeMinutes: row.totalOvertimeMinutes,
    totalGrossEstimateCents: row.totalGrossEstimateCents,
    totalReportedTipsCents: row.totalReportedTipsCents,
    exportedByName: row.exportedByUser?.name ?? null,
    createdAtIso: row.createdAt.toISOString(),
  };
}

export async function buildPayrollPreviewData(
  db: TenantDbClient | TenantTxClient,
  params: {
    periodStart: string;
    periodEnd: string;
    locationId?: string;
    onlyValidated: boolean;
    overtimeMultiplier: number;
    timeZone: string;
  },
): Promise<PayrollPreviewSummaryDto> {
  const locationFilter =
    params.locationId && params.locationId !== "ALL"
      ? params.locationId
      : undefined;

  const workDateStart = new Date(`${params.periodStart}T00:00:00.000Z`);
  const workDateEnd = new Date(`${params.periodEnd}T23:59:59.999Z`);
  const { start: paidStart } = getZonedDateRange(
    params.periodStart,
    params.timeZone,
  );
  const { end: paidEnd } = getZonedDateRange(params.periodEnd, params.timeZone);

  const [records, tipPayments, employees] = await Promise.all([
    db.attendanceRecord.findMany({
      where: {
        workDate: { gte: workDateStart, lte: workDateEnd },
        checkOutAt: { not: null },
        ...(locationFilter ? { locationId: locationFilter } : {}),
        state: params.onlyValidated
          ? AttendanceRecordState.VALIDATED
          : {
              in: [
                AttendanceRecordState.VALIDATED,
                AttendanceRecordState.DRAFT,
              ],
            },
      },
      select: {
        employeeId: true,
        regularMinutes: true,
        overtimeMinutes: true,
      },
    }),
    db.orderPayment.findMany({
      where: {
        status: OrderPaymentStatus.DONE,
        isChange: false,
        tipCents: { gt: 0 },
        paidAt: { gte: paidStart, lte: paidEnd },
        ...(locationFilter ? { locationId: locationFilter } : {}),
        order: {
          isRefund: false,
          state: { not: PosOrderState.CANCELLED },
        },
      },
      select: {
        tipCents: true,
        createdByEmployeeId: true,
        order: {
          select: { operatorEmployeeId: true },
        },
      },
    }),
    db.employee.findMany({
      where: locationFilter ? { locationId: locationFilter } : undefined,
      include: {
        location: { select: { name: true } },
      },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));
  const statsByEmployee = new Map<
    string,
    {
      attendanceCount: number;
      regularMinutes: number;
      overtimeMinutes: number;
      tipsCents: number;
    }
  >();

  const ensureBucket = (employeeId: string) => {
    const existing = statsByEmployee.get(employeeId);
    if (existing) return existing;
    const created = {
      attendanceCount: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      tipsCents: 0,
    };
    statsByEmployee.set(employeeId, created);
    return created;
  };

  for (const rec of records) {
    const bucket = ensureBucket(rec.employeeId);
    bucket.attendanceCount += 1;
    bucket.regularMinutes += rec.regularMinutes;
    bucket.overtimeMinutes += rec.overtimeMinutes;
  }

  for (const payment of tipPayments) {
    const targetEmployeeId =
      payment.order.operatorEmployeeId ?? payment.createdByEmployeeId;
    if (!targetEmployeeId || !employeeMap.has(targetEmployeeId)) {
      continue;
    }
    const bucket = ensureBucket(targetEmployeeId);
    bucket.tipsCents += payment.tipCents;
  }

  const rows: PayrollPreviewRowDto[] = [];
  let totalRegularMinutes = 0;
  let totalOvertimeMinutes = 0;
  let totalGrossEstimateCents = 0;
  let totalReportedTipsCents = 0;

  for (const emp of employees) {
    const bucket = statsByEmployee.get(emp.id);
    if (
      !bucket ||
      (bucket.attendanceCount === 0 && bucket.tipsCents === 0)
    ) {
      continue;
    }

    const grossEstimateCents = computePayrollGrossEstimateCents({
      regularMinutes: bucket.regularMinutes,
      overtimeMinutes: bucket.overtimeMinutes,
      hourlyRateCents: emp.hourlyRateCents,
      overtimeMultiplier: params.overtimeMultiplier,
    });

    rows.push({
      employeeId: emp.id,
      employeeCode: emp.badgeCode ?? emp.id,
      fullName: emp.fullName,
      posRole: emp.posRole,
      department: POS_ROLE_LABELS[emp.posRole],
      locationId: emp.locationId,
      locationName: emp.location.name,
      hourlyRateCents: emp.hourlyRateCents,
      attendanceCount: bucket.attendanceCount,
      regularMinutes: bucket.regularMinutes,
      overtimeMinutes: bucket.overtimeMinutes,
      grossEstimateCents,
      tipsCents: bucket.tipsCents,
      totalPerceptionsCents: grossEstimateCents + bucket.tipsCents,
    });

    totalRegularMinutes += bucket.regularMinutes;
    totalOvertimeMinutes += bucket.overtimeMinutes;
    totalGrossEstimateCents += grossEstimateCents;
    totalReportedTipsCents += bucket.tipsCents;
  }

  return {
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    onlyValidated: params.onlyValidated,
    overtimeMultiplier: params.overtimeMultiplier,
    rows,
    totalRegularMinutes,
    totalOvertimeMinutes,
    totalGrossEstimateCents,
    totalReportedTipsCents,
  };
}
