"use server";

import {
  createId,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import { computeAvcoLineCost, toDecimal } from "@dolphin/domain";
import {
  upsertInventoryItemSchema,
  type UpsertInventoryItemInput,
} from "@/schemas/inventory";
import {
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  isPrismaUniqueError,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function upsertInventoryItemAction(
  rawInput: UpsertInventoryItemInput,
): Promise<InventoryActionResult<{ itemId: string }>> {
  const parsed = upsertInventoryItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del insumo",
    };
  }

  const auth = await authorizeInventoryAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const zones = await ensureBranchInventoryBootstrap(tx, ctx);

      const [stockUom, purchaseUom] = await Promise.all([
        tx.unitOfMeasure.findFirst({ where: { id: data.stockUomId, isActive: true }, select: { id: true } }),
        tx.unitOfMeasure.findFirst({ where: { id: data.purchaseUomId, isActive: true }, select: { id: true } }),
      ]);
      if (!stockUom || !purchaseUom) throw new Error("INVALID_UOM");

      if (data.menuItemId) {
        const menuItem = await tx.menuItem.findFirst({ where: { id: data.menuItemId }, select: { id: true } });
        if (!menuItem) throw new Error("MENU_ITEM_NOT_FOUND");
      }

      if (data.alias) {
        if (data.alias.uomId === data.stockUomId) throw new Error("ALIAS_SAME_AS_STOCK");
        const aliasUom = await tx.unitOfMeasure.findFirst({ where: { id: data.alias.uomId, isActive: true }, select: { id: true } });
        if (!aliasUom) throw new Error("INVALID_UOM");
      }

      if (data.reorderRule) {
        const ruleZone = await tx.storageZone.findFirst({
          where: { id: data.reorderRule.zoneId, locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL },
          select: { id: true },
        });
        if (!ruleZone) throw new Error("INVALID_ZONE");
      }

      const itemPayload = {
        name: data.name,
        sku: data.sku,
        barcode: data.barcode,
        categoryName: data.categoryName,
        menuItemId: data.menuItemId,
        isIngredient: data.isIngredient,
        isPrepBatch: data.isPrepBatch,
        isPurchasable: data.isPurchasable,
        trackInventory: data.trackInventory,
        stockUomId: data.stockUomId,
        purchaseUomId: data.purchaseUomId,
        isActive: data.isActive,
      };

      const itemRecord = data.id
        ? await tx.inventoryItem.update({ where: { id: data.id }, data: itemPayload, select: { id: true } })
        : await tx.inventoryItem.create({
            data: { id: createId(), organizationId: ctx.organization.id, ...itemPayload },
            select: { id: true },
          });

      const itemId = itemRecord.id;
      await tx.itemUomAlias.deleteMany({
        where: { itemId, ...(data.alias ? { uomId: { not: data.alias.uomId } } : {}) },
      });

      if (data.alias) {
        const existingAlias = await tx.itemUomAlias.findFirst({
          where: { itemId, uomId: data.alias.uomId },
          select: { id: true },
        });
        if (existingAlias) {
          await tx.itemUomAlias.update({
            where: { id: existingAlias.id },
            data: { customToStock: data.alias.customToStock, barcode: data.alias.barcode },
          });
        } else {
          await tx.itemUomAlias.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              itemId,
              uomId: data.alias.uomId,
              customToStock: data.alias.customToStock,
              barcode: data.alias.barcode,
            },
          });
        }
      }

      if (data.reorderRule) {
        const existingRule = await tx.reorderRule.findFirst({
          where: { locationId: ctx.location.id, itemId, zoneId: data.reorderRule.zoneId },
          select: { id: true },
        });
        if (existingRule) {
          await tx.reorderRule.update({
            where: { id: existingRule.id },
            data: {
              orderUomId: data.purchaseUomId,
              minQty: data.reorderRule.minQty,
              maxQty: data.reorderRule.maxQty,
              safetyDays: data.reorderRule.safetyDays,
              isActive: true,
            },
          });
        } else {
          await tx.reorderRule.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              itemId,
              zoneId: data.reorderRule.zoneId,
              orderUomId: data.purchaseUomId,
              minQty: data.reorderRule.minQty,
              maxQty: data.reorderRule.maxQty,
              safetyDays: data.reorderRule.safetyDays,
              lookbackDays: 14,
              isActive: true,
            },
          });
        }
      }

      if (!data.id && data.initialStock) {
        const initialQty = toDecimal(data.initialStock.quantity);
        if (initialQty.gt(0)) {
          const zoneCheck = await tx.storageZone.findFirst({
            where: { id: data.initialStock.zoneId, locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL },
            select: { id: true },
          });
          if (!zoneCheck) throw new Error("INVALID_ZONE");

          const unitCost = data.initialStock.unitCostCents;
          const valuation = computeAvcoLineCost(initialQty, unitCost, 0).totalCostCents;
          await tx.branchItemState.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              itemId,
              avgUnitCostCents: unitCost,
              avgCostSubCents: 0,
              lastCostCents: unitCost,
              onHandQty: initialQty.toFixed(4),
              reservedQty: "0.0000",
              incomingQty: "0.0000",
            },
          });
          await tx.stockBalance.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              zoneId: zoneCheck.id,
              itemId,
              quantity: initialQty.toFixed(4),
              reservedQty: "0.0000",
            },
          });
          await tx.stockMove.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              kind: "COUNT_ADJUST",
              state: "DONE",
              itemId,
              srcZoneId: zones.lossZoneId,
              destZoneId: zoneCheck.id,
              uomId: data.stockUomId,
              requestedQty: initialQty.toFixed(4),
              doneQty: initialQty.toFixed(4),
              stockUomDoneQty: initialQty.toFixed(4),
              unitCostCents: unitCost,
              totalValueCents: valuation,
              originType: "InitialStock",
              originId: itemId,
              notes: "Existencia inicial de insumo",
              doneAt: new Date(),
              createdByUserId: ctx.actorUserId,
            },
          });
        }
      }

      await writeInventoryAuditLog(tx, ctx, {
        action: data.id ? "inventory.item_updated" : "inventory.item_created",
        entityType: "InventoryItem",
        entityId: itemId,
        metadata: { name: data.name, sku: data.sku, categoryName: data.categoryName, isPrepBatch: data.isPrepBatch },
      });

      return { itemId };
    });

    revalidateInventoryPaths();
    return { ok: true, data: result };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return { ok: false, error: "El SKU o código de barras ya está registrado en otro insumo" };
    }
    if (error instanceof Error) {
      if (error.message === "INVALID_UOM") return { ok: false, error: "Unidad de medida inválida" };
      if (error.message === "ALIAS_SAME_AS_STOCK") {
        return { ok: false, error: "La equivalencia debe usar una unidad distinta a la unidad de almacén" };
      }
      if (error.message === "INVALID_ZONE") {
        return { ok: false, error: "La zona seleccionada no pertenece a esta sucursal" };
      }
      if (error.message === "MENU_ITEM_NOT_FOUND") {
        return { ok: false, error: "El platillo vinculado no existe" };
      }
    }
    return { ok: false, error: "No pudimos guardar el insumo" };
  }
}
