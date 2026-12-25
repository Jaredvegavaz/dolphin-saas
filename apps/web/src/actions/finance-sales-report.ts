"use server";

import {
  OrderPaymentStatus,
  PosOrderState,
  PosServiceType,
  getTenantDb,
  withTenantTransaction,
  type Prisma,
} from "@dolphin/db";
import {
  buildSalesReportCsv,
  getTodayDateString,
  getZonedDateRange,
  summarizeSalesReport,
  type SalesReportSummary,
  type SalesReportTax,
} from "@dolphin/domain";
import { requireTenantContext } from "@/lib/session";
import { salesReportSchema, type SalesReportInput } from "@/schemas/sales-report";
import {
  canManageFinanceContext,
  writeFinanceAuditLog,
  type FinanceActionResult,
} from "./finance-shared";

const MAX_TICKETS = 20_000;

const SERVICE_LABELS: Record<PosServiceType, string> = {
  DINE_IN: "Mesa",
  TAKEOUT: "Para llevar",
  DELIVERY: "Domicilio",
};

function readTaxSnapshot(raw: Prisma.JsonValue): SalesReportTax[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const code = typeof entry.code === "string" ? entry.code.toUpperCase() : "";
    // Older snapshots have no category, only a label such as "IVA_16".
    const category =
      typeof entry.taxCategory === "string"
        ? entry.taxCategory
        : code.includes("IEPS")
          ? "IEPS"
          : code.includes("IVA")
            ? "IVA"
            : "OTHER";
    return [
      {
        taxCategory: category,
        rateBps: typeof entry.rateBps === "number" ? Math.max(0, entry.rateBps) : 0,
        includeBaseAmount: entry.includeBaseAmount === true,
        isBaseAffected: entry.isBaseAffected === true,
        sequence: typeof entry.sequence === "number" ? entry.sequence : 10,
      },
    ];
  });
}

export async function exportSalesReportAction(
  rawInput: SalesReportInput,
): Promise<
  FinanceActionResult<{
    csvContent: string;
    fileName: string;
    summary: SalesReportSummary;
  }>
> {
  const parsed = salesReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa el periodo" };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return { ok: false, error: "No cuentas con permiso para descargar el reporte de ventas" };
  }

  const { from, to } = parsed.data;
  const timeZone = ctx.location.timezone;
  const start = getZonedDateRange(from, timeZone).start;
  const end = getZonedDateRange(to, timeZone).end;

  try {
    const orders = await getTenantDb(ctx.tenantCtx).posOrder.findMany({
      where: {
        locationId: ctx.location.id,
        state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
        OR: [
          { paidAt: { gte: start, lte: end } },
          { paidAt: null, createdAt: { gte: start, lte: end } },
        ],
      },
      select: {
        orderNumber: true,
        serviceType: true,
        isRefund: true,
        refundedOrder: { select: { orderNumber: true } },
        subtotalExclCents: true,
        taxCents: true,
        roundingDiffCents: true,
        tipCents: true,
        totalCents: true,
        paidAt: true,
        createdAt: true,
        lines: {
          select: { subtotalExclCents: true, taxCents: true, taxSnapshotJson: true },
        },
        payments: {
          where: { status: OrderPaymentStatus.DONE, isChange: false },
          select: {
            amountCents: true,
            paymentMethod: { select: { name: true, satFormaPagoCode: true } },
          },
          orderBy: { paidAt: "asc" },
        },
      },
      orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
      take: MAX_TICKETS + 1,
    });

    if (orders.length === 0) {
      return { ok: false, error: "No hay ventas cobradas en ese periodo" };
    }
    if (orders.length > MAX_TICKETS) {
      return { ok: false, error: "El periodo tiene demasiados tickets. Elige uno más corto." };
    }

    const timeFormat = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    });
    const rows = orders.map((order) => {
      const soldAt = order.paidAt ?? order.createdAt;
      return {
        ...order,
        localDate: getTodayDateString(timeZone, soldAt),
        localTime: timeFormat.format(soldAt),
        refundedOrderNumber: order.refundedOrder?.orderNumber ?? null,
        serviceLabel: SERVICE_LABELS[order.serviceType],
        lines: order.lines.map((line) => ({
          subtotalExclCents: line.subtotalExclCents,
          taxCents: line.taxCents,
          taxes: readTaxSnapshot(line.taxSnapshotJson),
        })),
        payments: order.payments.map((payment) => ({
          methodName: payment.paymentMethod.name,
          satFormaPagoCode: payment.paymentMethod.satFormaPagoCode,
          amountCents: payment.amountCents,
        })),
      };
    });

    await withTenantTransaction(ctx.tenantCtx, (tx) =>
      writeFinanceAuditLog(tx, ctx, {
        action: "finance.sales_report_exported",
        entityType: "Location",
        entityId: ctx.location.id,
        metadata: { from, to, ticketCount: rows.length },
      }),
    );

    return {
      ok: true,
      data: {
        csvContent: buildSalesReportCsv(rows),
        fileName: `dolphin-ventas-${from}-a-${to}.csv`,
        summary: summarizeSalesReport(rows),
      },
    };
  } catch {
    return { ok: false, error: "No pudimos generar el reporte de ventas" };
  }
}
