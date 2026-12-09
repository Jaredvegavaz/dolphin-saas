"use server";

import {
  createId,
  PrepBatchOrderState,
  withTenantTransaction,
} from "@dolphin/db";
import {
  CircularRecipeError,
  explodeRecipe,
  UomConversionError,
} from "@dolphin/domain";
import {
  cancelPrepBatchOrderSchema,
  toDomainUom,
  upsertRecipeSchema,
  type CancelPrepBatchOrderInput,
  type UpsertRecipeInput,
} from "@/schemas/inventory";
import {
  authorizeInventoryAction,
  loadTxDomainMaps,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function upsertRecipeAction(
  rawInput: UpsertRecipeInput,
): Promise<InventoryActionResult<{ recipeId: string; unitCostCents: number }>> {
  const parsed = upsertRecipeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del escandallo",
    };
  }

  const auth = await authorizeInventoryAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const [outputUom, menuItem, outputInvItem, uoms] = await Promise.all([
        tx.unitOfMeasure.findFirst({ where: { id: data.outputUomId, isActive: true } }),
        data.menuItemId
          ? tx.menuItem.findFirst({ where: { id: data.menuItemId }, select: { id: true } })
          : Promise.resolve(null),
        data.outputInventoryItemId
          ? tx.inventoryItem.findFirst({ where: { id: data.outputInventoryItemId }, select: { id: true } })
          : Promise.resolve(null),
        tx.unitOfMeasure.findMany({ where: { isActive: true } }),
      ]);

      if (!outputUom) throw new Error("INVALID_OUTPUT_UOM");
      if (data.menuItemId && !menuItem) throw new Error("MENU_ITEM_NOT_FOUND");
      if (data.outputInventoryItemId && !outputInvItem) throw new Error("OUTPUT_ITEM_NOT_FOUND");

      const uomById = new Map(uoms.map((u) => [u.id, u]));
      for (const line of data.lines) {
        if (!uomById.has(line.uomId)) throw new Error("INVALID_LINE_UOM");
      }

      const { itemsById, recipesByKey } = await loadTxDomainMaps(tx, ctx.location.id);
      for (const line of data.lines) {
        if (!itemsById.has(line.componentItemId)) throw new Error("COMPONENT_NOT_FOUND");
      }

      const candidateKey = data.outputInventoryItemId
        ? data.outputInventoryItemId
        : `menu:${data.menuItemId!}`;
      recipesByKey.set(candidateKey, {
        id: data.id,
        itemId: candidateKey,
        yieldQty: data.outputQty,
        yieldUom: toDomainUom(outputUom),
        batchYieldPct: data.batchYieldPct,
        isStockedPrep: Boolean(data.outputInventoryItemId),
        lines: data.lines.map((line) => ({
          id: line.id,
          itemId: line.componentItemId,
          netQty: line.netQty,
          yieldPct: line.yieldPct,
          uom: toDomainUom(uomById.get(line.uomId)!),
          includeInBackflush: true,
          includeInCosting: true,
        })),
      });

      const rollup = explodeRecipe({
        rootItemId: candidateKey,
        qty: data.mode === "BATCH_PREP" ? data.outputQty : "1",
        requestedUom: toDomainUom(outputUom),
        mode: "COSTING_ROLLUP",
        recipesByItemId: recipesByKey,
        itemsById,
      });

      const recipeFields = {
        name: data.name,
        mode: data.mode,
        menuItemId: data.menuItemId ?? null,
        outputInventoryItemId: data.outputInventoryItemId ?? null,
        outputQty: data.outputQty,
        outputUomId: data.outputUomId,
        batchYieldPct: data.batchYieldPct,
        prepMinutes: data.prepMinutes,
        notes: data.notes ?? null,
        isActive: data.isActive,
      };

      const recipeRecord = data.id
        ? await tx.recipe.update({ where: { id: data.id }, data: recipeFields, select: { id: true } })
        : await tx.recipe.create({
            data: { id: createId(), organizationId: ctx.organization.id, locationId: null, ...recipeFields },
            select: { id: true },
          });

      await tx.recipeLine.deleteMany({ where: { recipeId: recipeRecord.id } });
      await tx.recipeLine.createMany({
        data: data.lines.map((line, index) => ({
          id: createId(),
          organizationId: ctx.organization.id,
          recipeId: recipeRecord.id,
          componentItemId: line.componentItemId,
          netQty: line.netQty,
          yieldPct: line.yieldPct,
          uomId: line.uomId,
          isOptional: line.isOptional,
          sortOrder: line.sortOrder || (index + 1) * 10,
        })),
      });

      if (data.menuItemId && data.mode === "BACKFLUSH_ON_SALE") {
        await tx.menuItem.update({
          where: { id: data.menuItemId },
          data: { costCents: rollup.totalCostCents },
        });
      }

      await writeInventoryAuditLog(tx, ctx, {
        action: data.id ? "inventory.recipe_updated" : "inventory.recipe_created",
        entityType: "Recipe",
        entityId: recipeRecord.id,
        metadata: {
          name: data.name,
          mode: data.mode,
          lineCount: data.lines.length,
          totalCostCents: rollup.totalCostCents,
        },
      });

      return { recipeId: recipeRecord.id, unitCostCents: rollup.totalCostCents };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof CircularRecipeError) {
      return { ok: false, error: "Se detectó una referencia circular entre sub-recetas" };
    }
    if (error instanceof UomConversionError) {
      return { ok: false, error: "Algún ingrediente usa una unidad incompatible sin alias de conversión" };
    }
    if (error instanceof Error) {
      if (error.message === "COMPONENT_NOT_FOUND") return { ok: false, error: "Uno de los ingredientes no existe o está inactivo" };
      if (error.message === "MENU_ITEM_NOT_FOUND") return { ok: false, error: "El platillo seleccionado no existe" };
      if (error.message === "OUTPUT_ITEM_NOT_FOUND") return { ok: false, error: "La sub-receta de salida no existe" };
    }
    return { ok: false, error: "No pudimos guardar el escandallo" };
  }
}

export async function cancelPrepBatchOrderAction(
  rawInput: CancelPrepBatchOrderInput,
): Promise<InventoryActionResult<{ batchOrderId: string }>> {
  const parsed = cancelPrepBatchOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Orden inválida" };
  }

  const auth = await authorizeInventoryAction("operate");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const batch = await tx.prepBatchOrder.findFirst({
        where: { id: parsed.data.batchOrderId, locationId: ctx.location.id },
        select: { id: true, reference: true, state: true },
      });
      if (!batch) throw new Error("BATCH_NOT_FOUND");
      if (batch.state === PrepBatchOrderState.DONE) throw new Error("ALREADY_DONE");

      await tx.prepBatchOrder.update({
        where: { id: batch.id },
        data: { state: PrepBatchOrderState.CANCELLED },
      });
      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.prep_batch_cancelled",
        entityType: "PrepBatchOrder",
        entityId: batch.id,
        metadata: { reference: batch.reference },
      });
      return { batchOrderId: batch.id };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "BATCH_NOT_FOUND") return { ok: false, error: "Lote no encontrado" };
      if (error.message === "ALREADY_DONE") return { ok: false, error: "No se puede cancelar un lote ya completado" };
    }
    return { ok: false, error: "No pudimos cancelar el lote" };
  }
}
