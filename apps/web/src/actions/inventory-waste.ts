"use server";

import {
  createId,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import {
  computeAvcoLineCost,
  convertQuantity,
  UomConversionError,
} from "@dolphin/domain";
import {
  recordWasteSchema,
  toDomainItemSpec,
  toDomainUom,
  type RecordWasteInput,
} from "@/schemas/inventory";
import {
  applyStockDelta,
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function recordWasteAction(
  rawInput: RecordWasteInput,
): Promise<InventoryActionResult<{ moveId: string; stockQty: string; totalValueCents: number }>> {
  const parsed = recordWasteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de la merma",
    };
  }

  const auth = await authorizeInventoryAction(
    "operate",
    "No tienes permisos para registrar mermas",
  );
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const zones = await ensureBranchInventoryBootstrap(tx, ctx);

      const [item, zone, moveUom, reason] = await Promise.all([
        tx.inventoryItem.findFirst({
          where: { id: data.itemId, isActive: true },
          include: {
            stockUom: true,
            uomAliases: { include: { uom: true } },
            branchStates: { where: { locationId: ctx.location.id } },
          },
        }),
        tx.storageZone.findFirst({
          where: {
            id: data.zoneId,
            locationId: ctx.location.id,
            usage: StorageZoneUsage.INTERNAL,
          },
          select: { id: true, name: true },
        }),
        tx.unitOfMeasure.findFirst({ where: { id: data.uomId, isActive: true } }),
        tx.wasteReasonTag.findFirst({
          where: { id: data.wasteReasonId },
          select: { id: true, name: true },
        }),
      ]);

      if (!item) throw new Error("ITEM_NOT_FOUND");
      if (!zone) throw new Error("ZONE_NOT_FOUND");
      if (!moveUom) throw new Error("UOM_NOT_FOUND");
      if (!reason) throw new Error("REASON_NOT_FOUND");

      const branchState = item.branchStates[0];
      const domainSpec = toDomainItemSpec({
        id: item.id,
        name: item.name,
        trackInventory: item.trackInventory,
        stockUom: item.stockUom,
        aliases: item.uomAliases,
        avgUnitCostCents: branchState?.avgUnitCostCents ?? 0,
        avgCostSubCents: branchState?.avgCostSubCents ?? 0,
      });

      const stockQtyDecimal = convertQuantity({
        qty: data.qty,
        fromUom: toDomainUom(moveUom),
        toUom: toDomainUom(item.stockUom),
        item: domainSpec,
      }).toDecimalPlaces(4);

      if (stockQtyDecimal.lte(0)) throw new Error("ZERO_QTY");

      const avgUnitCostCents = branchState?.avgUnitCostCents ?? 0;
      const totalValueCents = computeAvcoLineCost(
        stockQtyDecimal,
        avgUnitCostCents,
        branchState?.avgCostSubCents ?? 0,
      ).totalCostCents;
      const stockQtyStr = stockQtyDecimal.toFixed(4);
      const moveId = createId();

      await tx.stockMove.create({
        data: {
          id: moveId,
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          kind: "WASTE",
          state: "DONE",
          itemId: item.id,
          srcZoneId: zone.id,
          destZoneId: zones.wasteZoneId,
          uomId: moveUom.id,
          requestedQty: data.qty,
          doneQty: data.qty,
          stockUomDoneQty: stockQtyStr,
          unitCostCents: avgUnitCostCents,
          totalValueCents,
          originType: "WasteLogger",
          originId: moveId,
          wasteReasonId: reason.id,
          notes: data.notes ?? null,
          doneAt: new Date(),
          createdByUserId: ctx.actorUserId,
        },
      });

      await applyStockDelta(tx, {
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        zoneId: zone.id,
        itemId: item.id,
        deltaStockQty: stockQtyDecimal.neg().toFixed(4),
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.waste_recorded",
        entityType: "StockMove",
        entityId: moveId,
        metadata: {
          itemId: item.id,
          itemName: item.name,
          zoneId: zone.id,
          zoneName: zone.name,
          qty: data.qty,
          uomSymbol: moveUom.symbol,
          stockUomDoneQty: stockQtyStr,
          wasteReason: reason.name,
          totalValueCents,
        },
      });

      return { moveId, stockQty: stockQtyStr, totalValueCents };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error: "La unidad seleccionada requiere un alias de conversión para este insumo",
      };
    }
    if (error instanceof Error) {
      if (error.message === "ITEM_NOT_FOUND") return { ok: false, error: "Insumo no encontrado" };
      if (error.message === "ZONE_NOT_FOUND") return { ok: false, error: "Zona de almacén inválida" };
      if (error.message === "UOM_NOT_FOUND") return { ok: false, error: "Unidad de medida inválida" };
      if (error.message === "REASON_NOT_FOUND") return { ok: false, error: "Motivo de merma inválido" };
    }
    return { ok: false, error: "No pudimos registrar la merma" };
  }
}
