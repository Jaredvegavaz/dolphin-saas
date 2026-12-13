"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  getTenantDb,
  PayrollExportStatus,
  withTenantTransaction,
} from "@dolphin/db";
import { AttendanceError, buildPayrollExportCsv } from "@dolphin/domain";
import type {
  PayrollBatchHistoryDto,
  PayrollPreviewSummaryDto,
} from "@/components/hr/types";
import { requireTenantContext } from "@/lib/session";
import {
  exportPayrollBatchSchema,
  payrollPreviewSchema,
  updateEmployeeHourlyRateSchema,
  type ExportPayrollBatchInput,
  type PayrollPreviewInput,
  type UpdateEmployeeHourlyRateInput,
} from "@/schemas/hr";
import {
  buildPayrollPreviewData,
  serializePayrollBatch,
} from "./hr-payroll-shared";
import {
  assertCanManageHr,
  resolveLocationTimezone,
  writeHrAuditLog,
  type HrActionResult,
} from "./hr-shared";

class PayrollActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayrollActionError";
  }
}

export async function previewPayrollPeriodAction(
  rawInput: PayrollPreviewInput,
): Promise<HrActionResult<PayrollPreviewSummaryDto>> {
  const parsed = payrollPreviewSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Revisa el periodo de nómina",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const locationId =
    parsed.data.locationId && parsed.data.locationId !== "ALL"
      ? parsed.data.locationId
      : "ALL";
  if (
    locationId !== "ALL" &&
    !ctx.locations.some((loc) => loc.id === locationId)
  ) {
    return { ok: false, error: "Sucursal no válida" };
  }

  const db = getTenantDb(ctx.tenantCtx);
  const summary = await buildPayrollPreviewData(db, {
    periodStart: parsed.data.periodStart,
    periodEnd: parsed.data.periodEnd,
    locationId,
    onlyValidated: parsed.data.onlyValidated,
    overtimeMultiplier: parsed.data.overtimeMultiplier,
    timeZone: resolveLocationTimezone(ctx, locationId === "ALL" ? null : locationId),
  });

  return { ok: true, data: summary };
}

export async function exportPayrollBatchAction(
  rawInput: ExportPayrollBatchInput,
): Promise<
  HrActionResult<{
    batch: PayrollBatchHistoryDto;
    preview: PayrollPreviewSummaryDto;
    csvContent: string;
    fileName: string;
  }>
> {
  const parsed = exportPayrollBatchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa los parámetros de exportación",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const locationId =
    parsed.data.locationId && parsed.data.locationId !== "ALL"
      ? parsed.data.locationId
      : null;

  if (locationId && !ctx.locations.some((loc) => loc.id === locationId)) {
    return { ok: false, error: "Sucursal no válida" };
  }

  const metaByEmployee = new Map(
    (parsed.data.employeeMetadata ?? []).map((item) => [item.employeeId, item]),
  );

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const preview = await buildPayrollPreviewData(tx, {
        periodStart: parsed.data.periodStart,
        periodEnd: parsed.data.periodEnd,
        locationId: locationId ?? "ALL",
        onlyValidated: parsed.data.onlyValidated,
        overtimeMultiplier: parsed.data.overtimeMultiplier,
        timeZone: resolveLocationTimezone(ctx, locationId),
      });

      if (preview.rows.length === 0) {
        throw new PayrollActionError(
          "No hay asistencias ni propinas en el periodo seleccionado para exportar",
        );
      }

      const csvContent = buildPayrollExportCsv(
        preview.rows.map((row) => {
          const meta = metaByEmployee.get(row.employeeId);
          return {
            employeeId: row.employeeId,
            employeeCode: row.employeeCode,
            fullName: row.fullName,
            rfc: meta?.rfc ?? null,
            curp: meta?.curp ?? null,
            nss: meta?.nss ?? null,
            department: row.department,
            regularMinutes: row.regularMinutes,
            overtimeMinutes: row.overtimeMinutes,
            hourlyRateCents: row.hourlyRateCents,
            overtimeMultiplier: parsed.data.overtimeMultiplier,
            tipsCents: row.tipsCents,
            grossEstimateCents: row.grossEstimateCents,
          };
        }),
        {
          overtimeMultiplier: parsed.data.overtimeMultiplier,
          includeBom: parsed.data.includeBom,
          lineEnding: "\r\n",
        },
      );

      const batchRecord = await tx.payrollExportBatch.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId,
          periodStart: new Date(`${parsed.data.periodStart}T00:00:00.000Z`),
          periodEnd: new Date(`${parsed.data.periodEnd}T23:59:59.999Z`),
          status: PayrollExportStatus.EXPORTED,
          totalRegularMinutes: preview.totalRegularMinutes,
          totalOvertimeMinutes: preview.totalOvertimeMinutes,
          totalGrossEstimateCents: preview.totalGrossEstimateCents,
          totalReportedTipsCents: preview.totalReportedTipsCents,
          exportedByUserId: ctx.actorUserId,
        },
        include: {
          location: { select: { name: true } },
          exportedByUser: { select: { name: true } },
        },
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.payroll_exported",
        entityType: "PayrollExportBatch",
        entityId: batchRecord.id,
        locationId: locationId ?? ctx.location.id,
        metadata: {
          periodStart: parsed.data.periodStart,
          periodEnd: parsed.data.periodEnd,
          employeeCount: preview.rows.length,
          totalGrossEstimateCents: preview.totalGrossEstimateCents,
          totalReportedTipsCents: preview.totalReportedTipsCents,
        },
      });

      const fileName = `dolphin-nomina-${parsed.data.periodStart}-a-${parsed.data.periodEnd}.csv`;

      return {
        batch: serializePayrollBatch(batchRecord),
        preview,
        csvContent,
        fileName,
      };
    });

    revalidatePath("/app/asistencia");
    return { ok: true, data: result };
  } catch (error) {
    if (
      error instanceof PayrollActionError ||
      error instanceof AttendanceError
    ) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "No pudimos generar la exportación de nómina" };
  }
}

export async function updateEmployeeHourlyRateAction(
  rawInput: UpdateEmployeeHourlyRateInput,
): Promise<HrActionResult<{ employeeId: string; hourlyRateCents: number }>> {
  const parsed = updateEmployeeHourlyRateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Tarifa inválida",
    };
  }

  const ctx = await requireTenantContext();
  const denied = assertCanManageHr(ctx);
  if (denied) return { ok: false, error: denied };

  const hourlyRateCents = Math.round(parsed.data.hourlyRatePesos * 100);

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const emp = await tx.employee.update({
        where: { id: parsed.data.employeeId },
        data: { hourlyRateCents },
        select: { id: true, locationId: true, hourlyRateCents: true },
      });

      await writeHrAuditLog(tx, ctx, {
        action: "hr.employee_hourly_rate_updated",
        entityType: "Employee",
        entityId: emp.id,
        locationId: emp.locationId,
        metadata: { hourlyRateCents: emp.hourlyRateCents },
      });

      return emp;
    });

    revalidatePath("/app/asistencia");
    return {
      ok: true,
      data: {
        employeeId: updated.id,
        hourlyRateCents: updated.hourlyRateCents,
      },
    };
  } catch {
    return { ok: false, error: "No pudimos actualizar la tarifa por hora" };
  }
}
