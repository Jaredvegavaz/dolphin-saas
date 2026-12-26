import { NextResponse, type NextRequest } from "next/server";
import { PrintJobStatus, Prisma, withTenantTransaction } from "@dolphin/db";
import {
  buildStaleClaimCutoff,
  claimPrintJobsSchema,
  PRINT_JOB_FRESH_MS,
} from "@/schemas/printing";
import { getPrintApiContext } from "../../_auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  const parsed = claimPrintJobsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Parámetros de reclamo inválidos",
      },
      { status: 400 },
    );
  }

  const authResult = await getPrintApiContext(parsed.data.locationId);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;
  const { deviceId, limit, printerIds } = parsed.data;
  const now = new Date();
  const staleCutoff = buildStaleClaimCutoff(now);
  // Turning a printer on at night must not print the whole morning.
  const freshCutoff = new Date(now.getTime() - PRINT_JOB_FRESH_MS);

  const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    const recovered = await tx.printJob.updateMany({
      where: {
        locationId: ctx.locationId,
        status: PrintJobStatus.CLAIMED,
        claimedAt: { lt: staleCutoff },
        ...(printerIds && printerIds.length > 0 ? { printerId: { in: printerIds } } : {}),
      },
      data: {
        status: PrintJobStatus.PENDING,
        claimedByDevice: null,
        claimedAt: null,
      },
    });

    const printerFilter =
      printerIds && printerIds.length > 0
        ? Prisma.sql`AND "printerId" IN (${Prisma.join(printerIds)})`
        : Prisma.empty;

    const claimedIds = await tx.$queryRaw<Array<{ id: string }>>`
      WITH next_jobs AS (
        SELECT "id"
        FROM "PrintJob"
        WHERE "organizationId" = ${ctx.organizationId}
          AND "locationId" = ${ctx.locationId}
          AND "status" = 'PENDING'::"PrintJobStatus"
          AND "updatedAt" >= ${freshCutoff}
          ${printerFilter}
        ORDER BY "createdAt" ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "PrintJob" AS pj
      SET "status" = 'CLAIMED'::"PrintJobStatus",
          "claimedByDevice" = ${deviceId},
          "claimedAt" = ${now},
          "updatedAt" = ${now}
      FROM next_jobs
      WHERE pj."id" = next_jobs."id"
      RETURNING pj."id"
    `;

    if (claimedIds.length === 0) {
      return { recoveredCount: recovered.count, jobs: [] };
    }

    const jobs = await tx.printJob.findMany({
      where: { id: { in: claimedIds.map((r) => r.id) } },
      include: {
        printer: {
          select: {
            id: true,
            name: true,
            useType: true,
            driverType: true,
            paperSize: true,
            openCashDrawer: true,
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            ticketCode: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return { recoveredCount: recovered.count, jobs };
  });

  return NextResponse.json({
    recoveredCount: result.recoveredCount,
    claimedAt: now.toISOString(),
    jobs: result.jobs.map((job) => ({
      id: job.id,
      printerId: job.printerId,
      printerName: job.printer?.name ?? "Impresora de sucursal",
      printerUseType: job.printer?.useType ?? "RECEIPT",
      printerDriverType: job.printer?.driverType ?? "BROWSER",
      printerPaperSize: job.printer?.paperSize ?? "MM_80",
      openCashDrawer: job.printer?.openCashDrawer ?? false,
      orderId: job.orderId,
      orderNumber: job.order?.orderNumber ?? null,
      ticketCode: job.order?.ticketCode ?? null,
      jobType: job.jobType,
      status: job.status,
      payloadText: job.payloadText,
      escposBase64: job.escposBase64,
      claimedByDevice: job.claimedByDevice,
      claimedAt: job.claimedAt ? job.claimedAt.toISOString() : null,
      createdAt: job.createdAt.toISOString(),
    })),
  });
}
