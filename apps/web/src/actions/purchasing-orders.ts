"use server";

import {
  createId,
  PurchaseOrderState,
  withTenantTransaction,
} from "@dolphin/db";
import {
  addCents,
  applyBasisPoints,
  getUomConversionRatio,
  multiplyCentsByQty,
  toDecimal,
  UomConversionError,
} from "@dolphin/domain";
import { resolveRequiredActorUserId } from "@/lib/session";
import {
  createPurchaseOrderSchema,
  generateReorderPosSchema,
  type CreatePurchaseOrderInput,
  type GenerateReorderPosInput,
} from "@/schemas/purchasing";
import {
  authorizePurchasingAction,
  generateNextOrderNumber,
  parseExpectedDateInput,
  type PurchasingActionResult,
  revalidatePurchasingPaths,
  toItemUomContext,
  toUomDefinition,
  writePurchasingAuditLog,
} from "./purchasing-shared";

export async function generateReorderPosAction(
  rawInput: GenerateReorderPosInput,
): Promise<
  PurchasingActionResult<{
    createdOrders: Array<{
      id: string;
      orderNumber: string;
      supplierName: string;
      totalCents: number;
      lineCount: number;
    }>;
  }>
> {
  const parsed = generateReorderPosSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Selecciona insumos válidos para generar órdenes",
    };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  const groupedBySupplier = new Map<
    string,
    Array<(typeof parsed.data.items)[number]>
  >();
  for (const item of parsed.data.items) {
    const list = groupedBySupplier.get(item.supplierId);
    if (list) list.push(item);
    else groupedBySupplier.set(item.supplierId, [item]);
  }

  try {
    const createdOrders = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const supplierIds = Array.from(groupedBySupplier.keys());
        const itemIds = Array.from(
          new Set(parsed.data.items.map((i) => i.itemId)),
        );
        const uomIds = Array.from(
          new Set(parsed.data.items.map((i) => i.purchaseUomId)),
        );

        const [suppliers, items, uoms] = await Promise.all([
          tx.supplier.findMany({
            where: { id: { in: supplierIds }, isActive: true },
          }),
          tx.inventoryItem.findMany({
            where: { id: { in: itemIds }, isActive: true, isPurchasable: true },
            include: { stockUom: true, uomAliases: { include: { uom: true } } },
          }),
          tx.unitOfMeasure.findMany({
            where: { id: { in: uomIds }, isActive: true },
          }),
        ]);

        const supplierMap = new Map(suppliers.map((s) => [s.id, s]));
        const itemMap = new Map(items.map((i) => [i.id, i]));
        const uomMap = new Map(uoms.map((u) => [u.id, u]));
        const now = new Date();
        const summaries: Array<{
          id: string;
          orderNumber: string;
          supplierName: string;
          totalCents: number;
          lineCount: number;
        }> = [];

        for (const [supplierId, rawLines] of groupedBySupplier.entries()) {
          const supplier = supplierMap.get(supplierId);
          if (!supplier) throw new Error("SUPPLIER_NOT_FOUND");

          const mergedLines = new Map<
            string,
            {
              itemId: string;
              purchaseUomId: string;
              qty: ReturnType<typeof toDecimal>;
              unitPriceCents: number;
            }
          >();

          for (const line of rawLines) {
            const item = itemMap.get(line.itemId);
            const uom = uomMap.get(line.purchaseUomId);
            if (!item || !uom) throw new Error("ITEM_OR_UOM_NOT_FOUND");
            getUomConversionRatio(
              toUomDefinition(uom),
              toUomDefinition(item.stockUom),
              toItemUomContext(item.stockUom, item.uomAliases),
            );

            const mergeKey = `${line.itemId}:${line.purchaseUomId}`;
            const existing = mergedLines.get(mergeKey);
            if (existing) {
              existing.qty = existing.qty.plus(toDecimal(line.qty));
              existing.unitPriceCents = line.unitPriceCents;
            } else {
              mergedLines.set(mergeKey, {
                itemId: line.itemId,
                purchaseUomId: line.purchaseUomId,
                qty: toDecimal(line.qty),
                unitPriceCents: line.unitPriceCents,
              });
            }
          }

          const lineCreates = Array.from(mergedLines.values()).map((line) => ({
            id: createId(),
            organizationId: auth.ctx.organization.id,
            itemId: line.itemId,
            purchaseUomId: line.purchaseUomId,
            orderedQty: line.qty.toFixed(4),
            receivedQty: "0.0000",
            unitPriceCents: line.unitPriceCents,
            taxRateBps: 0,
            lineSubtotalCents: multiplyCentsByQty(
              line.unitPriceCents,
              line.qty.toString(),
            ),
          }));

          const subtotalCents = lineCreates.reduce(
            (acc, l) => addCents(acc, l.lineSubtotalCents),
            0,
          );
          const orderNumber = await generateNextOrderNumber(
            tx,
            auth.ctx.organization.id,
            now,
          );
          const expectedAt =
            supplier.leadDays > 0
              ? new Date(now.getTime() + supplier.leadDays * 86_400_000)
              : null;

          const createdPo = await tx.purchaseOrder.create({
            data: {
              id: createId(),
              organizationId: auth.ctx.organization.id,
              locationId: auth.ctx.location.id,
              supplierId: supplier.id,
              orderNumber,
              state: PurchaseOrderState.DRAFT,
              expectedAt,
              subtotalCents,
              taxCents: 0,
              totalCents: subtotalCents,
              notes: "Generada desde sugerencias de reorden",
              createdByUserId: await resolveRequiredActorUserId(tx, auth.ctx),
              lines: { create: lineCreates },
            },
            select: { id: true, orderNumber: true, totalCents: true },
          });

          await writePurchasingAuditLog(tx, auth.ctx, {
            action: "purchasing.po.generated_from_reorder",
            entityType: "PurchaseOrder",
            entityId: createdPo.id,
            metadata: {
              orderNumber: createdPo.orderNumber,
              supplierId: supplier.id,
              lineCount: lineCreates.length,
              totalCents: createdPo.totalCents,
            },
          });

          summaries.push({
            id: createdPo.id,
            orderNumber: createdPo.orderNumber,
            supplierName: supplier.name,
            totalCents: createdPo.totalCents,
            lineCount: lineCreates.length,
          });
        }
        return summaries;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: { createdOrders } };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error: "Hay insumos con unidades de compra incompatibles con su unidad base",
      };
    }
    if (error instanceof Error && error.message === "SUPPLIER_NOT_FOUND") {
      return { ok: false, error: "Uno o más proveedores no están activos" };
    }
    if (error instanceof Error && error.message === "ITEM_OR_UOM_NOT_FOUND") {
      return { ok: false, error: "Uno o más insumos o unidades ya no existen" };
    }
    return { ok: false, error: "No fue posible generar las órdenes de compra" };
  }
}

export async function createPurchaseOrderAction(
  rawInput: CreatePurchaseOrderInput,
): Promise<PurchasingActionResult<{ id: string; orderNumber: string }>> {
  const parsed = createPurchaseOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos de la orden inválidos",
    };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    const created = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const itemIds = Array.from(
          new Set(parsed.data.lines.map((l) => l.itemId)),
        );
        const uomIds = Array.from(
          new Set(parsed.data.lines.map((l) => l.purchaseUomId)),
        );

        const [supplier, items, uoms] = await Promise.all([
          tx.supplier.findFirst({
            where: { id: parsed.data.supplierId, isActive: true },
          }),
          tx.inventoryItem.findMany({
            where: { id: { in: itemIds }, isActive: true, isPurchasable: true },
            include: { stockUom: true, uomAliases: { include: { uom: true } } },
          }),
          tx.unitOfMeasure.findMany({
            where: { id: { in: uomIds }, isActive: true },
          }),
        ]);

        if (!supplier) throw new Error("SUPPLIER_NOT_FOUND");
        const itemMap = new Map(items.map((i) => [i.id, i]));
        const uomMap = new Map(uoms.map((u) => [u.id, u]));

        let subtotalCents = 0;
        let taxCents = 0;

        const lineCreates = parsed.data.lines.map((line) => {
          const item = itemMap.get(line.itemId);
          const uom = uomMap.get(line.purchaseUomId);
          if (!item || !uom) throw new Error("ITEM_OR_UOM_NOT_FOUND");

          getUomConversionRatio(
            toUomDefinition(uom),
            toUomDefinition(item.stockUom),
            toItemUomContext(item.stockUom, item.uomAliases),
          );

          const lineSubtotalCents = multiplyCentsByQty(
            line.unitPriceCents,
            line.orderedQty,
          );
          const lineTaxCents = applyBasisPoints(
            lineSubtotalCents,
            line.taxRateBps,
          );
          subtotalCents = addCents(subtotalCents, lineSubtotalCents);
          taxCents = addCents(taxCents, lineTaxCents);

          return {
            id: createId(),
            organizationId: auth.ctx.organization.id,
            itemId: line.itemId,
            purchaseUomId: line.purchaseUomId,
            orderedQty: line.orderedQty,
            receivedQty: "0.0000",
            unitPriceCents: line.unitPriceCents,
            taxRateBps: line.taxRateBps,
            lineSubtotalCents,
          };
        });

        const totalCents = addCents(subtotalCents, taxCents);
        const orderNumber = await generateNextOrderNumber(
          tx,
          auth.ctx.organization.id,
          new Date(),
        );

        const po = await tx.purchaseOrder.create({
          data: {
            id: createId(),
            organizationId: auth.ctx.organization.id,
            locationId: auth.ctx.location.id,
            supplierId: supplier.id,
            orderNumber,
            vendorRef: parsed.data.vendorRef,
            state: PurchaseOrderState.DRAFT,
            expectedAt: parseExpectedDateInput(parsed.data.expectedAt),
            subtotalCents,
            taxCents,
            totalCents,
            notes: parsed.data.notes,
            createdByUserId: await resolveRequiredActorUserId(tx, auth.ctx),
            lines: { create: lineCreates },
          },
          select: { id: true, orderNumber: true },
        });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.po.created",
          entityType: "PurchaseOrder",
          entityId: po.id,
          metadata: {
            orderNumber: po.orderNumber,
            supplierId: supplier.id,
            totalCents,
          },
        });

        return po;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: created };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error: "Unidad de compra incompatible con la unidad base del insumo",
      };
    }
    if (error instanceof Error && error.message === "SUPPLIER_NOT_FOUND") {
      return { ok: false, error: "Proveedor no encontrado o inactivo" };
    }
    if (error instanceof Error && error.message === "ITEM_OR_UOM_NOT_FOUND") {
      return { ok: false, error: "Insumo o unidad de compra inválidos" };
    }
    return { ok: false, error: "No fue posible crear la orden de compra" };
  }
}
