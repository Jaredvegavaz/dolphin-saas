"use server";

import {
  createId,
  PrepBatchOrderState,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import {
  applyAvcoIncoming,
  computeAvcoLineCost,
  convertQuantity,
  explodeRecipe,
  toDecimal,
  UomConversionError,
} from "@dolphin/domain";
import { resolveRequiredActorUserId } from "@/lib/session";
import {
  completePrepBatchOrderSchema,
  createPrepBatchOrderSchema,
  toDomainItemSpec,
  toDomainUom,
  type CompletePrepBatchOrderInput,
  type CreatePrepBatchOrderInput,
} from "@/schemas/inventory";
import {
  applyStockDelta,
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  loadTxDomainMaps,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function createPrepBatchOrderAction(
  rawInput: CreatePrepBatchOrderInput,
): Promise<InventoryActionResult<{ batchOrderId: string; reference: string }>> {
  const parsed = createPrepBatchOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos del lote" };
  }

  const auth = await authorizeInventoryAction("operate", "No tienes permisos para iniciar lotes de producción");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await ensureBranchInventoryBootstrap(tx, ctx);

      const [recipe, srcZone, destZone] = await Promise.all([
        tx.recipe.findFirst({
          where: { id: data.recipeId, isActive: true },
          select: { id: true, name: true, outputInventoryItemId: true, outputUomId: true },
        }),
        tx.storageZone.findFirst({
          where: { id: data.srcZoneId, locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL },
          select: { id: true },
        }),
        tx.storageZone.findFirst({
          where: { id: data.destZoneId, locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL },
          select: { id: true },
        }),
      ]);

      if (!recipe || !recipe.outputInventoryItemId) throw new Error("INVALID_PREP_RECIPE");
      if (!srcZone || !destZone) throw new Error("INVALID_ZONE");

      const batchOrderId = createId();
      const shortSuffix = batchOrderId.slice(-5).toUpperCase();
      const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const reference = `LOTE-${dateStamp}-${shortSuffix}`;

      await tx.prepBatchOrder.create({
        data: {
          id: batchOrderId,
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          recipeId: recipe.id,
          outputItemId: recipe.outputInventoryItemId,
          reference,
          state: PrepBatchOrderState.IN_PROGRESS,
          plannedQty: data.plannedQty,
          producedQty: "0.0000",
          uomId: recipe.outputUomId,
          srcZoneId: srcZone.id,
          destZoneId: destZone.id,
          totalInputCents: 0,
          unitOutputCents: 0,
          createdByUserId: await resolveRequiredActorUserId(tx, ctx),
        },
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.prep_batch_started",
        entityType: "PrepBatchOrder",
        entityId: batchOrderId,
        metadata: { reference, recipeName: recipe.name, plannedQty: data.plannedQty },
      });

      return { batchOrderId, reference };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "INVALID_PREP_RECIPE") {
        return { ok: false, error: "La receta debe estar vinculada a una sub-receta de inventario" };
      }
      if (error.message === "INVALID_ZONE") {
        return { ok: false, error: "Las zonas seleccionadas no pertenecen a esta sucursal" };
      }
    }
    return { ok: false, error: "No pudimos iniciar el lote de producción" };
  }
}

export async function completePrepBatchOrderAction(
  rawInput: CompletePrepBatchOrderInput,
): Promise<InventoryActionResult<{ batchOrderId: string; totalInputCents: number; unitOutputCents: number }>> {
  const parsed = completePrepBatchOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la cantidad producida" };
  }

  const auth = await authorizeInventoryAction("operate", "No tienes permisos para completar lotes de producción");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const zones = await ensureBranchInventoryBootstrap(tx, ctx);
      const batch = await tx.prepBatchOrder.findFirst({
        where: { id: data.batchOrderId, locationId: ctx.location.id },
        include: {
          uom: true,
          outputItem: {
            include: {
              stockUom: true,
              uomAliases: { include: { uom: true } },
              branchStates: { where: { locationId: ctx.location.id } },
            },
          },
        },
      });
      if (!batch) throw new Error("BATCH_NOT_FOUND");
      if (batch.state === PrepBatchOrderState.DONE || batch.state === PrepBatchOrderState.CANCELLED) {
        throw new Error("BATCH_LOCKED");
      }

      const srcZoneId = data.srcZoneId ?? batch.srcZoneId;
      const destZoneId = data.destZoneId ?? batch.destZoneId;
      const { itemsById, recipesByKey, itemRowsById } = await loadTxDomainMaps(tx, ctx.location.id);
      if (!recipesByKey.has(batch.outputItemId)) throw new Error("RECIPE_NOT_ACTIVE");

      const explosion = explodeRecipe({
        rootItemId: batch.outputItemId,
        qty: batch.plannedQty.toString(),
        requestedUom: toDomainUom(batch.uom),
        mode: "POS_BACKFLUSH",
        recipesByItemId: recipesByKey,
        itemsById,
      });

      const now = new Date();
      let totalInputCents = 0;

      for (const ing of explosion.ingredients) {
        const compItem = itemRowsById.get(ing.itemId);
        if (!compItem) continue;
        const grossQty = ing.grossQty.toDecimalPlaces(4);
        if (grossQty.lte(0)) continue;

        const lineCost = computeAvcoLineCost(grossQty, compItem.avgUnitCostCents, compItem.avgCostSubCents);
        totalInputCents += lineCost.totalCostCents;
        const qtyStr = grossQty.toFixed(4);

        await tx.stockMove.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            kind: "PREP_CONSUME",
            state: "DONE",
            itemId: compItem.id,
            srcZoneId,
            destZoneId: zones.productionZoneId,
            uomId: compItem.stockUomId,
            requestedQty: qtyStr,
            doneQty: qtyStr,
            stockUomDoneQty: qtyStr,
            unitCostCents: compItem.avgUnitCostCents,
            totalValueCents: lineCost.totalCostCents,
            originType: "PrepBatchOrder",
            originId: batch.id,
            notes: `Consumo lote ${batch.reference}`,
            doneAt: now,
            createdByUserId: ctx.actorUserId,
          },
        });

        await applyStockDelta(tx, {
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          zoneId: srcZoneId,
          itemId: compItem.id,
          deltaStockQty: grossQty.neg().toFixed(4),
        });
      }

      const outputSpec = toDomainItemSpec({
        id: batch.outputItem.id,
        name: batch.outputItem.name,
        trackInventory: batch.outputItem.trackInventory,
        stockUom: batch.outputItem.stockUom,
        aliases: batch.outputItem.uomAliases,
      });
      const producedStockQty = convertQuantity({
        qty: data.producedQty,
        fromUom: toDomainUom(batch.uom),
        toUom: toDomainUom(batch.outputItem.stockUom),
        item: outputSpec,
      }).toDecimalPlaces(4);
      if (producedStockQty.lte(0)) throw new Error("ZERO_PRODUCED");

      const outputBranchState = batch.outputItem.branchStates[0];
      const avco = applyAvcoIncoming({
        priorQty: outputBranchState?.onHandQty.toString() ?? "0",
        priorAvgUnitCostCents: outputBranchState?.avgUnitCostCents ?? 0,
        priorAvgCostSubCents: outputBranchState?.avgCostSubCents ?? 0,
        incomingQty: producedStockQty,
        incomingTotalCostCents: totalInputCents,
      });

      const producedStockStr = producedStockQty.toFixed(4);
      await tx.stockMove.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          kind: "PREP_PRODUCE",
          state: "DONE",
          itemId: batch.outputItemId,
          srcZoneId: zones.productionZoneId,
          destZoneId,
          uomId: batch.uomId,
          requestedQty: data.producedQty,
          doneQty: data.producedQty,
          stockUomDoneQty: producedStockStr,
          unitCostCents: avco.avgUnitCostCents,
          totalValueCents: totalInputCents,
          originType: "PrepBatchOrder",
          originId: batch.id,
          notes: `Producción lote ${batch.reference}`,
          doneAt: now,
          createdByUserId: ctx.actorUserId,
        },
      });

      const existingBal = await tx.stockBalance.findFirst({
        where: { zoneId: destZoneId, itemId: batch.outputItemId },
        select: { id: true, quantity: true },
      });
      if (existingBal) {
        await tx.stockBalance.update({
          where: { id: existingBal.id },
          data: { quantity: toDecimal(existingBal.quantity.toString()).plus(producedStockQty).toFixed(4) },
        });
      } else {
        await tx.stockBalance.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            zoneId: destZoneId,
            itemId: batch.outputItemId,
            quantity: producedStockStr,
            reservedQty: "0.0000",
          },
        });
      }

      const newQtyStr = avco.newQty.toDecimalPlaces(4).toFixed(4);
      if (outputBranchState) {
        await tx.branchItemState.update({
          where: { id: outputBranchState.id },
          data: {
            avgUnitCostCents: avco.avgUnitCostCents,
            avgCostSubCents: avco.avgCostSubCents,
            lastCostCents: avco.avgUnitCostCents,
            onHandQty: newQtyStr,
          },
        });
      } else {
        await tx.branchItemState.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            itemId: batch.outputItemId,
            avgUnitCostCents: avco.avgUnitCostCents,
            avgCostSubCents: avco.avgCostSubCents,
            lastCostCents: avco.avgUnitCostCents,
            onHandQty: newQtyStr,
            reservedQty: "0.0000",
            incomingQty: "0.0000",
          },
        });
      }

      await tx.prepBatchOrder.update({
        where: { id: batch.id },
        data: {
          state: PrepBatchOrderState.DONE,
          producedQty: data.producedQty,
          srcZoneId,
          destZoneId,
          totalInputCents,
          unitOutputCents: avco.avgUnitCostCents,
          finishedAt: now,
        },
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.prep_batch_completed",
        entityType: "PrepBatchOrder",
        entityId: batch.id,
        metadata: {
          reference: batch.reference,
          plannedQty: batch.plannedQty.toString(),
          producedQty: data.producedQty,
          totalInputCents,
          unitOutputCents: avco.avgUnitCostCents,
        },
      });

      return { batchOrderId: batch.id, totalInputCents, unitOutputCents: avco.avgUnitCostCents };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return { ok: false, error: "Hay unidades incompatibles en la sub-receta sin alias de conversión" };
    }
    if (error instanceof Error) {
      if (error.message === "BATCH_NOT_FOUND") return { ok: false, error: "Lote no encontrado" };
      if (error.message === "BATCH_LOCKED") return { ok: false, error: "Este lote ya fue cerrado" };
      if (error.message === "RECIPE_NOT_ACTIVE") return { ok: false, error: "La sub-receta no está activa" };
    }
    return { ok: false, error: "No pudimos completar el lote de producción" };
  }
}
