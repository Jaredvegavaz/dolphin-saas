import { type PrismaClient } from "@prisma/client";
import { CATEGORIES, COURSE_TEMPLATES, MENU_ITEMS } from "./catalog-data";
import { seedCombo, seedModifiers, seedVariants } from "./catalog-extras";
import type { CatalogSeedOutput } from "./types";

export async function seedCatalogData(
  client: PrismaClient,
  organizationId: string,
  taxIds: Record<string, string>,
): Promise<CatalogSeedOutput> {
  const courseTemplateIds: Record<string, string> = {};
  for (const tpl of COURSE_TEMPLATES) {
    const existing = await client.courseTemplate.findFirst({
      where: { organizationId, name: tpl.name, locationId: null },
    });
    const record = existing
      ? await client.courseTemplate.update({
          where: { id: existing.id },
          data: { sequence: tpl.sequence },
        })
      : await client.courseTemplate.create({
          data: {
            organizationId,
            locationId: null,
            name: tpl.name,
            sequence: tpl.sequence,
          },
        });
    courseTemplateIds[tpl.key] = record.id;
  }

  const categoryIds: Record<string, string> = {};
  for (const cat of CATEGORIES) {
    const defaultCourseTemplateId = cat.courseKey
      ? (courseTemplateIds[cat.courseKey] ?? null)
      : null;
    const existing = await client.menuCategory.findFirst({
      where: { organizationId, name: cat.name, locationId: null },
    });
    const record = existing
      ? await client.menuCategory.update({
          where: { id: existing.id },
          data: {
            description: cat.description,
            sequence: cat.sequence,
            colorToken: cat.colorToken,
            defaultCourseTemplateId,
            isActive: true,
          },
        })
      : await client.menuCategory.create({
          data: {
            organizationId,
            locationId: null,
            name: cat.name,
            description: cat.description,
            sequence: cat.sequence,
            colorToken: cat.colorToken,
            defaultCourseTemplateId,
            isActive: true,
          },
        });
    categoryIds[cat.key] = record.id;
  }

  const menuItemIds: Record<string, string> = {};
  for (const item of MENU_ITEMS) {
    const categoryId = categoryIds[item.categoryKey] ?? null;
    const record = await client.menuItem.upsert({
      where: { organizationId_sku: { organizationId, sku: item.sku } },
      update: {
        categoryId,
        name: item.name,
        description: item.description,
        itemType: item.itemType,
        basePriceCents: item.basePriceCents,
        costCents: item.costCents,
        prepTimeMinutes: item.prepTimeMinutes,
        hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
        allergenTags: item.allergenTags,
        isFavorite: item.isFavorite,
        sequence: item.sequence,
        satClaveProdServ: item.satClaveProdServ ?? "90101501",
        isActive: true,
      },
      create: {
        organizationId,
        locationId: null,
        categoryId,
        name: item.name,
        description: item.description,
        sku: item.sku,
        itemType: item.itemType,
        basePriceCents: item.basePriceCents,
        costCents: item.costCents,
        prepTimeMinutes: item.prepTimeMinutes,
        hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
        allergenTags: item.allergenTags,
        isFavorite: item.isFavorite,
        sequence: item.sequence,
        satClaveProdServ: item.satClaveProdServ ?? "90101501",
        isActive: true,
      },
    });
    menuItemIds[item.sku] = record.id;

    for (const code of item.taxCodes) {
      const taxId = taxIds[code];
      if (!taxId) {
        throw new Error(`Missing tax "${code}" for item "${item.sku}"`);
      }
      await client.menuItemTax.upsert({
        where: { menuItemId_taxId: { menuItemId: record.id, taxId } },
        update: {},
        create: { organizationId, menuItemId: record.id, taxId },
      });
    }
  }

  const variantIds = await seedVariants(client, organizationId, menuItemIds);
  const modifierOptionIds = await seedModifiers(
    client,
    organizationId,
    menuItemIds,
  );
  await seedCombo(client, organizationId, menuItemIds);

  return {
    courseTemplateIds,
    categoryIds,
    menuItemIds,
    variantIds,
    modifierOptionIds,
  };
}
