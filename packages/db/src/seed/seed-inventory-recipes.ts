import {
  PurchaseOrderState,
  RecipeMode,
  type PrismaClient,
} from "@prisma/client";
import { RECIPE_SEEDS } from "./seed-inventory-data";

function requireId(map: Record<string, string>, key: string, label: string): string {
  const id = map[key];
  if (!id) {
    throw new Error(`Missing seeded ${label} "${key}"`);
  }
  return id;
}

export async function seedRecipesAndPurchaseOrder(
  client: PrismaClient,
  organizationId: string,
  romaId: string,
  ownerUserId: string,
  uomIds: Record<string, string>,
  menuItemIds: Record<string, string>,
  inventoryItemIds: Record<string, string>,
  supplierIds: Record<string, string>,
): Promise<{
  recipeIds: Record<string, string>;
  purchaseOrderIds: Record<string, string>;
}> {
  const recipeIds: Record<string, string> = {};
  for (const rec of RECIPE_SEEDS) {
    const menuItemId = requireId(menuItemIds, rec.menuItemSku, "menu item");
    const outputUomId = requireId(uomIds, rec.outputUomKey, "recipe output UoM");
    const existingRecipe = await client.recipe.findFirst({
      where: { organizationId, name: rec.name, menuItemId },
    });
    const recipeRecord = existingRecipe
      ? await client.recipe.update({
          where: { id: existingRecipe.id },
          data: {
            mode: RecipeMode.BACKFLUSH_ON_SALE,
            outputQty: "1.0000",
            outputUomId,
            batchYieldPct: "100.0000",
            prepMinutes: rec.prepMinutes,
            notes: rec.notes,
            isActive: true,
          },
        })
      : await client.recipe.create({
          data: {
            organizationId,
            locationId: null,
            menuItemId,
            name: rec.name,
            mode: RecipeMode.BACKFLUSH_ON_SALE,
            outputQty: "1.0000",
            outputUomId,
            batchYieldPct: "100.0000",
            prepMinutes: rec.prepMinutes,
            notes: rec.notes,
            isActive: true,
          },
        });
    recipeIds[rec.key] = recipeRecord.id;

    for (const line of rec.lines) {
      const componentItemId = requireId(inventoryItemIds, line.itemSku, "ingredient");
      const uomId = requireId(uomIds, line.uomKey, "recipe line UoM");
      const existingLine = await client.recipeLine.findFirst({
        where: { organizationId, recipeId: recipeRecord.id, componentItemId },
      });
      if (existingLine) {
        await client.recipeLine.update({
          where: { id: existingLine.id },
          data: {
            netQty: line.netQty,
            yieldPct: line.yieldPct,
            uomId,
            sortOrder: line.sortOrder,
          },
        });
      } else {
        await client.recipeLine.create({
          data: {
            organizationId,
            recipeId: recipeRecord.id,
            componentItemId,
            netQty: line.netQty,
            yieldPct: line.yieldPct,
            uomId,
            sortOrder: line.sortOrder,
          },
        });
      }
    }
  }

  const mariscosSupplierId = requireId(supplierIds, "mariscos-pacifico", "supplier");
  const kgId = requireId(uomIds, "kg", "UoM");
  const camaronId = requireId(inventoryItemIds, "ING-CAMARON", "ingredient");
  const atunId = requireId(inventoryItemIds, "ING-ATUN", "ingredient");
  const now = new Date();
  const expectedAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const po = await client.purchaseOrder.upsert({
    where: { organizationId_orderNumber: { organizationId, orderNumber: "OC-2026-0001" } },
    update: {
      locationId: romaId,
      supplierId: mariscosSupplierId,
      state: PurchaseOrderState.CONFIRMED,
      subtotalCents: 346000,
      taxCents: 0,
      totalCents: 346000,
    },
    create: {
      organizationId,
      locationId: romaId,
      supplierId: mariscosSupplierId,
      orderNumber: "OC-2026-0001",
      vendorRef: "MP-COT-8841",
      state: PurchaseOrderState.CONFIRMED,
      expectedAt,
      sentAt: now,
      confirmedAt: now,
      subtotalCents: 346000,
      taxCents: 0,
      totalCents: 346000,
      notes: "Reposición semanal mariscos frescos Roma Norte",
      createdByUserId: ownerUserId,
    },
  });

  const poLines = [
    { itemId: camaronId, orderedQty: "5.0000", unitPriceCents: 38000, lineSubtotalCents: 190000 },
    { itemId: atunId, orderedQty: "3.0000", unitPriceCents: 52000, lineSubtotalCents: 156000 },
  ] as const;

  for (const pol of poLines) {
    const existingLine = await client.purchaseOrderLine.findFirst({
      where: { organizationId, purchaseOrderId: po.id, itemId: pol.itemId },
    });
    if (existingLine) {
      await client.purchaseOrderLine.update({
        where: { id: existingLine.id },
        data: {
          purchaseUomId: kgId,
          orderedQty: pol.orderedQty,
          unitPriceCents: pol.unitPriceCents,
          lineSubtotalCents: pol.lineSubtotalCents,
        },
      });
    } else {
      await client.purchaseOrderLine.create({
        data: {
          organizationId,
          purchaseOrderId: po.id,
          itemId: pol.itemId,
          purchaseUomId: kgId,
          orderedQty: pol.orderedQty,
          receivedQty: "0.0000",
          unitPriceCents: pol.unitPriceCents,
          taxRateBps: 0,
          lineSubtotalCents: pol.lineSubtotalCents,
        },
      });
    }
  }

  return {
    recipeIds,
    purchaseOrderIds: { "OC-2026-0001": po.id },
  };
}
