"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  hasMemberPermission,
  hasPosPermission,
  PrinterDriverType,
  PrinterPaperSize,
  PrinterUseType,
  PrintJobStatus,
  PrintJobType,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import {
  bufferToBase64,
  createTicketWriter,
  formatTicketDateTime,
  generateEscPosBuffer,
  resolveColumnWidth,
} from "@dolphin/printing";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import {
  deletePrinterSchema,
  enqueueTestPrintJobSchema,
  resolveThermalPaperSize,
  retryPrintJobSchema,
  togglePrinterActiveSchema,
  upsertKitchenPrinterSchema,
  type DeletePrinterInput,
  type EnqueueTestPrintJobInput,
  type RetryPrintJobInput,
  type TogglePrinterActiveInput,
  type UpsertKitchenPrinterInput,
} from "@/schemas/printing";

export type PrintingActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function canManagePrinters(ctx: TenantSessionContext): boolean {
  if (ctx.operator) {
    return (
      hasPosPermission(ctx.operator.posRole, "canManageCatalog") ||
      hasMemberPermission(ctx.memberRole, "canManageCatalog")
    );
  }
  return hasMemberPermission(ctx.memberRole, "canManageCatalog");
}

function mapDriver(driver: "BROWSER" | "WEB_USB" | "RAWBT"): PrinterDriverType {
  if (driver === "WEB_USB") return PrinterDriverType.WEB_USB;
  if (driver === "RAWBT") return PrinterDriverType.RAWBT;
  return PrinterDriverType.BROWSER;
}

export async function upsertKitchenPrinterAction(
  rawInput: UpsertKitchenPrinterInput,
): Promise<PrintingActionResult<{ printerId: string }>> {
  const parsed = upsertKitchenPrinterSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de impresora inválidos" };
  }

  const ctx = await requireTenantContext();
  if (!canManagePrinters(ctx)) {
    return { ok: false, error: "Solo gerentes o administradores pueden configurar impresoras" };
  }

  const { id, name, useType, driverType, paperSize, openCashDrawer, routedCategoryIds, isActive } =
    parsed.data;

  try {
    const printer = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const uniqueCategoryIds = Array.from(new Set(routedCategoryIds));
      if (uniqueCategoryIds.length > 0) {
        const foundCategories = await tx.menuCategory.findMany({
          where: { id: { in: uniqueCategoryIds } },
          select: { id: true },
        });
        if (foundCategories.length !== uniqueCategoryIds.length) {
          throw new Error("INVALID_CATEGORIES");
        }
      }

      const data = {
        name,
        useType: useType === "PREPARATION" ? PrinterUseType.PREPARATION : PrinterUseType.RECEIPT,
        driverType: mapDriver(driverType),
        paperSize: paperSize === "MM_58" ? PrinterPaperSize.MM_58 : PrinterPaperSize.MM_80,
        openCashDrawer: useType === "RECEIPT" ? openCashDrawer : false,
        routedCategoryIds: useType === "PREPARATION" ? uniqueCategoryIds : ([] as string[]),
        isActive,
      };

      const record = id
        ? await tx.kitchenPrinter.update({
            where: { id },
            data,
            select: { id: true, locationId: true },
          })
        : await tx.kitchenPrinter.create({
            data: { id: createId(), organizationId: ctx.organization.id, locationId: ctx.location.id, ...data },
            select: { id: true, locationId: true },
          });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: record.locationId,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: id ? "kitchen_printer.updated" : "kitchen_printer.created",
          entityType: "KitchenPrinter",
          entityId: record.id,
          metadata: {
            name,
            useType,
            driverType,
            paperSize,
            openCashDrawer: data.openCashDrawer,
            routedCategoryIds: data.routedCategoryIds,
          } satisfies Prisma.InputJsonValue,
        },
      });

      return record;
    });

    revalidatePath("/app/impresoras");
    return { ok: true, data: { printerId: printer.id } };
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_CATEGORIES") {
      return { ok: false, error: "Algunas categorías seleccionadas no pertenecen al menú activo" };
    }
    return { ok: false, error: "No pudimos guardar la estación de impresión" };
  }
}

export async function toggleKitchenPrinterActiveAction(
  rawInput: TogglePrinterActiveInput,
): Promise<PrintingActionResult<{ printerId: string; isActive: boolean }>> {
  const parsed = togglePrinterActiveSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida" };

  const ctx = await requireTenantContext();
  if (!canManagePrinters(ctx)) {
    return { ok: false, error: "Sin permisos para activar o desactivar impresoras" };
  }

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.kitchenPrinter.findFirst({
        where: { id: parsed.data.printerId, locationId: ctx.location.id },
        select: { id: true },
      });
      if (!existing) return null;

      const printer = await tx.kitchenPrinter.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.isActive },
        select: { id: true, isActive: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: printer.isActive ? "kitchen_printer.activated" : "kitchen_printer.deactivated",
          entityType: "KitchenPrinter",
          entityId: printer.id,
          metadata: { isActive: printer.isActive },
        },
      });
      return printer;
    });

    if (!updated) return { ok: false, error: "Impresora no encontrada en esta sucursal" };
    revalidatePath("/app/impresoras");
    return { ok: true, data: { printerId: updated.id, isActive: updated.isActive } };
  } catch {
    return { ok: false, error: "No pudimos actualizar la impresora" };
  }
}

export async function deleteKitchenPrinterAction(
  rawInput: DeletePrinterInput,
): Promise<PrintingActionResult<{ printerId: string }>> {
  const parsed = deletePrinterSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Impresora inválida" };

  const ctx = await requireTenantContext();
  if (!canManagePrinters(ctx)) {
    return { ok: false, error: "Sin permisos para eliminar impresoras" };
  }

  try {
    const deleted = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.kitchenPrinter.findFirst({
        where: { id: parsed.data.printerId, locationId: ctx.location.id },
        select: { id: true, name: true },
      });
      if (!existing) return null;

      await tx.kitchenPrinter.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "kitchen_printer.deleted",
          entityType: "KitchenPrinter",
          entityId: existing.id,
          metadata: { name: existing.name },
        },
      });
      return existing.id;
    });

    if (!deleted) return { ok: false, error: "Impresora no encontrada en esta sucursal" };
    revalidatePath("/app/impresoras");
    return { ok: true, data: { printerId: deleted } };
  } catch {
    return { ok: false, error: "No pudimos eliminar la impresora" };
  }
}

export async function enqueueTestPrintJobAction(
  rawInput: EnqueueTestPrintJobInput,
): Promise<PrintingActionResult<{ jobId: string }>> {
  const parsed = enqueueTestPrintJobSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Selecciona una impresora válida" };

  const ctx = await requireTenantContext();
  try {
    const job = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const printer = await tx.kitchenPrinter.findFirst({
        where: { id: parsed.data.printerId, locationId: ctx.location.id },
      });
      if (!printer) return null;

      const paper = resolveThermalPaperSize(printer.paperSize);
      const w = createTicketWriter(resolveColumnWidth(paper));
      const now = formatTicketDateTime(new Date(), ctx.location.timezone);

      w.addWrappedCenter(ctx.organization.name);
      w.addWrappedCenter(ctx.location.name);
      w.addCenter("*** TICKET DE PRUEBA ***");
      w.addDivider("=");
      w.addKeyValue("Estacion:", printer.name);
      w.addKeyValue("Uso:", printer.useType);
      w.addKeyValue("Driver:", printer.driverType);
      w.addKeyValue("Papel:", paper);
      w.addKeyValue("Fecha:", `${now.date} ${now.time}`);
      w.addDivider("-");
      w.addCenter("12345678901234567890123456789012");
      w.addWrappedCenter("Cola cloud-safe 2 fases activa");
      w.addDivider("=");

      const payloadText = w.lines.join("\n");
      const escposBase64 = bufferToBase64(
        generateEscPosBuffer({ text: payloadText, cut: true, openCashDrawer: printer.openCashDrawer }),
      );

      const createdJob = await tx.printJob.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          printerId: printer.id,
          jobType:
            printer.useType === PrinterUseType.PREPARATION
              ? PrintJobType.KITCHEN_DELTA
              : PrintJobType.CUSTOMER_RECEIPT,
          status: PrintJobStatus.PENDING,
          payloadText,
          escposBase64,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "print_job.test_enqueued",
          entityType: "PrintJob",
          entityId: createdJob.id,
          metadata: { printerId: printer.id, printerName: printer.name },
        },
      });
      return createdJob;
    });

    if (!job) return { ok: false, error: "Impresora no encontrada en esta sucursal" };
    revalidatePath("/app/impresoras");
    return { ok: true, data: { jobId: job.id } };
  } catch {
    return { ok: false, error: "No pudimos encolar el ticket de prueba" };
  }
}

export async function retryPrintJobAction(
  rawInput: RetryPrintJobInput,
): Promise<PrintingActionResult<{ jobId: string }>> {
  const parsed = retryPrintJobSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Trabajo de impresión inválido" };

  const ctx = await requireTenantContext();
  try {
    const retried = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const job = await tx.printJob.findFirst({
        where: { id: parsed.data.jobId, locationId: ctx.location.id },
        select: { id: true, status: true },
      });
      if (!job) return null;

      await tx.printJob.update({
        where: { id: job.id },
        data: {
          status: PrintJobStatus.PENDING,
          claimedByDevice: null,
          claimedAt: null,
          errorMessage: null,
        },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "print_job.retried",
          entityType: "PrintJob",
          entityId: job.id,
          metadata: { previousStatus: job.status },
        },
      });
      return job.id;
    });

    if (!retried) return { ok: false, error: "Trabajo no encontrado en esta sucursal" };
    revalidatePath("/app/impresoras");
    return { ok: true, data: { jobId: retried } };
  } catch {
    return { ok: false, error: "No pudimos reencolar el trabajo de impresión" };
  }
}
