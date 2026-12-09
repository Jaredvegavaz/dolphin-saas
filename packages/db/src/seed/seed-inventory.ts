import { type PrismaClient } from "@prisma/client";
import {
  INGREDIENT_SEEDS,
  STORAGE_ZONE_SEEDS,
  SUPPLIER_SEEDS,
  UOM_SEEDS,
  WASTE_REASON_SEEDS,
} from "./seed-inventory-data";
import { seedRecipesAndPurchaseOrder } from "./seed-inventory-recipes";
import type { InventorySeedOutput } from "./types";

function requireId(map: Record<string, string>, key: string, label: string): string {
  const id = map[key];
  if (!id) {
    throw new Error(`Missing seeded ${label} "${key}"`);
  }
  return id;
}

export async function seedInventoryData(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
  userIds: Record<string, string>,
  menuItemIds: Record<string, string>,
): Promise<InventorySeedOutput> {
  const romaId = requireId(locationIds, "roma-norte", "location");
  const ownerUserId = requireId(userIds, "sofia@casamarea.mx", "user");

  const uomIds: Record<string, string> = {};
  for (const uom of UOM_SEEDS) {
    const referenceUomId = uom.referenceKey
      ? requireId(uomIds, uom.referenceKey, "reference UoM")
      : null;
    const parentPath = referenceUomId ? `/${referenceUomId}/` : "/";
    const record = await client.unitOfMeasure.upsert({
      where: { organizationId_symbol: { organizationId, symbol: uom.symbol } },
      update: {
        name: uom.name,
        dimension: uom.dimension,
        referenceUomId,
        relativeFactor: uom.relativeFactor,
        absoluteFactor: uom.absoluteFactor,
        parentPath,
        roundingScale: uom.roundingScale,
        isActive: true,
      },
      create: {
        organizationId,
        name: uom.name,
        symbol: uom.symbol,
        dimension: uom.dimension,
        referenceUomId,
        relativeFactor: uom.relativeFactor,
        absoluteFactor: uom.absoluteFactor,
        parentPath,
        roundingScale: uom.roundingScale,
        isActive: true,
      },
    });
    uomIds[uom.key] = record.id;
  }

  const storageZoneIds: Record<string, string> = {};
  for (const zone of STORAGE_ZONE_SEEDS) {
    const record = await client.storageZone.upsert({
      where: {
        organizationId_locationId_name: {
          organizationId,
          locationId: romaId,
          name: zone.name,
        },
      },
      update: {
        usage: zone.usage,
        isDefaultStock: zone.isDefaultStock,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: romaId,
        name: zone.name,
        usage: zone.usage,
        isDefaultStock: zone.isDefaultStock,
        isActive: true,
      },
    });
    storageZoneIds[zone.key] = record.id;
  }

  const wasteReasonIds: Record<string, string> = {};
  for (const tag of WASTE_REASON_SEEDS) {
    const record = await client.wasteReasonTag.upsert({
      where: { organizationId_name: { organizationId, name: tag.name } },
      update: { sortOrder: tag.sortOrder },
      create: { organizationId, name: tag.name, sortOrder: tag.sortOrder },
    });
    wasteReasonIds[tag.name] = record.id;
  }

  const supplierIds: Record<string, string> = {};
  for (const sup of SUPPLIER_SEEDS) {
    const record = await client.supplier.upsert({
      where: { organizationId_name: { organizationId, name: sup.name } },
      update: {
        taxId: sup.taxId,
        email: sup.email,
        phone: sup.phone,
        paymentDays: sup.paymentDays,
        leadDays: sup.leadDays,
        notes: sup.notes,
        isActive: true,
      },
      create: {
        organizationId,
        name: sup.name,
        taxId: sup.taxId,
        email: sup.email,
        phone: sup.phone,
        paymentDays: sup.paymentDays,
        leadDays: sup.leadDays,
        notes: sup.notes,
        isActive: true,
      },
    });
    supplierIds[sup.key] = record.id;
  }

  const inventoryItemIds: Record<string, string> = {};
  for (const ing of INGREDIENT_SEEDS) {
    const stockUomId = requireId(uomIds, ing.stockUomKey, "stock UoM");
    const purchaseUomId = requireId(uomIds, ing.purchaseUomKey, "purchase UoM");
    const zoneId = requireId(storageZoneIds, ing.zoneKey, "storage zone");
    const supplierId = requireId(supplierIds, ing.supplierKey, "supplier");
    const menuItemId = ing.menuItemSku
      ? (menuItemIds[ing.menuItemSku] ?? null)
      : null;

    const item = await client.inventoryItem.upsert({
      where: { organizationId_sku: { organizationId, sku: ing.sku } },
      update: {
        menuItemId,
        name: ing.name,
        categoryName: ing.categoryName,
        isIngredient: ing.isIngredient,
        isPrepBatch: false,
        isPurchasable: true,
        trackInventory: true,
        stockUomId,
        purchaseUomId,
        isActive: true,
      },
      create: {
        organizationId,
        menuItemId,
        name: ing.name,
        sku: ing.sku,
        categoryName: ing.categoryName,
        isIngredient: ing.isIngredient,
        isPrepBatch: false,
        isPurchasable: true,
        trackInventory: true,
        stockUomId,
        purchaseUomId,
        isActive: true,
      },
    });
    inventoryItemIds[ing.sku] = item.id;

    await client.stockBalance.upsert({
      where: {
        organizationId_zoneId_itemId: {
          organizationId,
          zoneId,
          itemId: item.id,
        },
      },
      update: { locationId: romaId, quantity: ing.initialQty, reservedQty: "0.0000" },
      create: {
        organizationId,
        locationId: romaId,
        zoneId,
        itemId: item.id,
        quantity: ing.initialQty,
        reservedQty: "0.0000",
      },
    });

    await client.branchItemState.upsert({
      where: {
        organizationId_locationId_itemId: {
          organizationId,
          locationId: romaId,
          itemId: item.id,
        },
      },
      update: {
        avgUnitCostCents: ing.avgUnitCostCents,
        avgCostSubCents: 0,
        lastCostCents: ing.avgUnitCostCents,
        onHandQty: ing.initialQty,
        reservedQty: "0.0000",
        incomingQty: ing.incomingQty,
      },
      create: {
        organizationId,
        locationId: romaId,
        itemId: item.id,
        avgUnitCostCents: ing.avgUnitCostCents,
        avgCostSubCents: 0,
        lastCostCents: ing.avgUnitCostCents,
        onHandQty: ing.initialQty,
        reservedQty: "0.0000",
        incomingQty: ing.incomingQty,
      },
    });

    const existingPrice = await client.supplierPriceEntry.findFirst({
      where: { organizationId, supplierId, itemId: item.id, purchaseUomId },
    });
    if (existingPrice) {
      await client.supplierPriceEntry.update({
        where: { id: existingPrice.id },
        data: {
          locationId: romaId,
          vendorSku: ing.vendorSku,
          unitPriceCents: ing.vendorPriceCents,
          leadDays: 1,
          priority: 1,
        },
      });
    } else {
      await client.supplierPriceEntry.create({
        data: {
          organizationId,
          locationId: romaId,
          supplierId,
          itemId: item.id,
          vendorSku: ing.vendorSku,
          purchaseUomId,
          minQty: "1.0000",
          unitPriceCents: ing.vendorPriceCents,
          leadDays: 1,
          priority: 1,
        },
      });
    }

    await client.reorderRule.upsert({
      where: {
        organizationId_locationId_itemId_zoneId: {
          organizationId,
          locationId: romaId,
          itemId: item.id,
          zoneId,
        },
      },
      update: {
        preferredSupplierId: supplierId,
        orderUomId: purchaseUomId,
        minQty: ing.minQty,
        maxQty: ing.maxQty,
        safetyDays: 2,
        lookbackDays: 14,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: romaId,
        itemId: item.id,
        zoneId,
        preferredSupplierId: supplierId,
        orderUomId: purchaseUomId,
        minQty: ing.minQty,
        maxQty: ing.maxQty,
        safetyDays: 2,
        lookbackDays: 14,
        isActive: true,
      },
    });
  }

  const { recipeIds, purchaseOrderIds } = await seedRecipesAndPurchaseOrder(
    client,
    organizationId,
    romaId,
    ownerUserId,
    uomIds,
    menuItemIds,
    inventoryItemIds,
    supplierIds,
  );

  return {
    uomIds,
    storageZoneIds,
    wasteReasonIds,
    inventoryItemIds,
    recipeIds,
    supplierIds,
    purchaseOrderIds,
  };
}
