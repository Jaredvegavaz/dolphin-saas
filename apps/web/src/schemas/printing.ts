import { z } from "zod";
import type { PrinterPaperSize, Prisma } from "@dolphin/db";

export const PRINTER_STALE_CLAIM_MS = 60_000;

/** A ticket nobody printed by then is no longer useful: it is printed by hand from the list. */
export const PRINT_JOB_FRESH_MS = 2 * 60 * 60_000;

/** Normal printing takes seconds; after this somebody has to look at the printer. */
export const PRINT_JOB_LATE_MS = 45_000;

export const PrinterUseTypeInputSchema = z.enum(["PREPARATION", "RECEIPT"], {
  message: "Selecciona el uso de la impresora",
});

export const PrinterDriverTypeInputSchema = z.enum(
  ["BROWSER", "WEB_USB", "RAWBT"],
  {
    message: "Selecciona un controlador válido",
  },
);

export const PrinterPaperSizeInputSchema = z.enum(["MM_80", "MM_58"], {
  message: "Selecciona un ancho de papel válido",
});

export const PrintJobStatusInputSchema = z.enum([
  "PENDING",
  "CLAIMED",
  "PRINTED",
  "FAILED",
]);

export const upsertKitchenPrinterSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(60, "El nombre no debe exceder 60 caracteres"),
  useType: PrinterUseTypeInputSchema,
  driverType: PrinterDriverTypeInputSchema,
  paperSize: PrinterPaperSizeInputSchema.default("MM_80"),
  openCashDrawer: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export type UpsertKitchenPrinterInput = z.infer<
  typeof upsertKitchenPrinterSchema
>;

export const togglePrinterActiveSchema = z.object({
  printerId: z.string().trim().min(1, "Impresora requerida"),
  isActive: z.boolean(),
});

export type TogglePrinterActiveInput = z.infer<
  typeof togglePrinterActiveSchema
>;

export const deletePrinterSchema = z.object({
  printerId: z.string().trim().min(1, "Impresora requerida"),
});

export type DeletePrinterInput = z.infer<typeof deletePrinterSchema>;

export const enqueueTestPrintJobSchema = z.object({
  printerId: z.string().trim().min(1, "Impresora requerida"),
});

export type EnqueueTestPrintJobInput = z.infer<
  typeof enqueueTestPrintJobSchema
>;

export const retryPrintJobSchema = z.object({
  jobId: z.string().trim().min(1, "Trabajo de impresión requerido"),
});

export type RetryPrintJobInput = z.infer<typeof retryPrintJobSchema>;

export const claimPrintJobsSchema = z.object({
  deviceId: z
    .string()
    .trim()
    .min(2, "Identificador de dispositivo requerido")
    .max(80, "Identificador demasiado largo"),
  locationId: z.string().trim().min(1).optional(),
  limit: z.number().int().min(1).max(25).default(10),
  printerIds: z.array(z.string().trim().min(1)).optional(),
});

export type ClaimPrintJobsInput = z.infer<typeof claimPrintJobsSchema>;

export const ackPrintJobSchema = z
  .object({
    status: z.enum(["PRINTED", "FAILED"]),
    deviceId: z.string().trim().min(2).max(80).optional(),
    errorMessage: z
      .string()
      .trim()
      .max(500, "El mensaje de error no debe exceder 500 caracteres")
      .optional(),
  })
  .refine(
    (val) =>
      val.status === "PRINTED" ||
      (typeof val.errorMessage === "string" && val.errorMessage.trim().length > 0),
    {
      message: "Indica el detalle del error cuando el trabajo falle",
      path: ["errorMessage"],
    },
  );

export type AckPrintJobInput = z.infer<typeof ackPrintJobSchema>;

export function buildStaleClaimCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - PRINTER_STALE_CLAIM_MS);
}

/** Tickets that had a printer, nobody printed and still matter. */
export function unprintedJobsWhere(locationId: string, now: Date = new Date()) {
  return {
    locationId,
    printerId: { not: null },
    updatedAt: { gte: new Date(now.getTime() - PRINT_JOB_FRESH_MS) },
    OR: [
      { status: "FAILED" },
      {
        status: { in: ["PENDING", "CLAIMED"] },
        createdAt: { lt: new Date(now.getTime() - PRINT_JOB_LATE_MS) },
      },
    ],
  } satisfies Prisma.PrintJobWhereInput;
}

export function resolveThermalPaperSize(
  paperSize: PrinterPaperSize | "MM_80" | "MM_58" | null | undefined,
): "58mm" | "80mm" {
  return paperSize === "MM_58" ? "58mm" : "80mm";
}

export function formatRawBtIntentUrl(escposBase64: string): string {
  const clean = escposBase64.trim();
  return `intent:base64,${clean}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}
