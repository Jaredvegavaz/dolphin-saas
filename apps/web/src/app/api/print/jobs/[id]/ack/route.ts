import { NextResponse, type NextRequest } from "next/server";
import { createId, PrintJobStatus, withTenantTransaction } from "@dolphin/db";
import { ackPrintJobSchema } from "@/schemas/printing";
import { getPrintApiContext } from "../../../_auth";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: jobId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  const parsed = ackPrintJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Datos de confirmación inválidos",
      },
      { status: 400 },
    );
  }

  const authResult = await getPrintApiContext();
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;
  const { status, deviceId, errorMessage } = parsed.data;
  const now = new Date();

  const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
    const job = await tx.printJob.findFirst({
      where: { id: jobId, locationId: ctx.locationId },
      select: {
        id: true,
        status: true,
        claimedByDevice: true,
        printedAt: true,
      },
    });

    if (!job) {
      return { kind: "NOT_FOUND" as const };
    }

    if (
      job.status === PrintJobStatus.PRINTED &&
      status === "PRINTED"
    ) {
      return {
        kind: "OK" as const,
        job: {
          id: job.id,
          status: job.status,
          printedAt: job.printedAt ? job.printedAt.toISOString() : null,
          errorMessage: null,
        },
      };
    }

    if (job.status !== PrintJobStatus.CLAIMED) {
      return {
        kind: "CONFLICT" as const,
        currentStatus: job.status,
      };
    }

    if (
      deviceId &&
      job.claimedByDevice &&
      job.claimedByDevice !== deviceId
    ) {
      return {
        kind: "DEVICE_MISMATCH" as const,
        claimedByDevice: job.claimedByDevice,
      };
    }

    const updated = await tx.printJob.update({
      where: { id: job.id },
      data:
        status === "PRINTED"
          ? {
              status: PrintJobStatus.PRINTED,
              printedAt: now,
              errorMessage: null,
            }
          : {
              status: PrintJobStatus.FAILED,
              errorMessage: errorMessage ?? "Error de impresión local",
            },
      select: {
        id: true,
        status: true,
        printedAt: true,
        errorMessage: true,
      },
    });

    await tx.auditLog.create({
      data: {
        id: createId(),
        organizationId: ctx.organizationId,
        locationId: ctx.locationId,
        actorUserId: ctx.actorUserId,
        actorEmployeeId: ctx.operator?.employeeId ?? null,
        action:
          status === "PRINTED" ? "print_job.printed" : "print_job.failed",
        entityType: "PrintJob",
        entityId: updated.id,
        metadata: {
          deviceId: deviceId ?? job.claimedByDevice ?? null,
          errorMessage: updated.errorMessage,
        },
      },
    });

    return {
      kind: "OK" as const,
      job: {
        id: updated.id,
        status: updated.status,
        printedAt: updated.printedAt ? updated.printedAt.toISOString() : null,
        errorMessage: updated.errorMessage,
      },
    };
  });

  if (result.kind === "NOT_FOUND") {
    return NextResponse.json(
      { error: "Trabajo de impresión no encontrado" },
      { status: 404 },
    );
  }

  if (result.kind === "CONFLICT") {
    return NextResponse.json(
      {
        error: `El trabajo está en estado ${result.currentStatus} y no puede confirmarse`,
      },
      { status: 409 },
    );
  }

  if (result.kind === "DEVICE_MISMATCH") {
    return NextResponse.json(
      {
        error: `El trabajo fue reclamado por otro dispositivo (${result.claimedByDevice})`,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({ job: result.job });
}
