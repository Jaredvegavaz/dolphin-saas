import { getTenantDb } from "@dolphin/db";
import { formatServiceHour, getLocalHourFloat, isWithinServiceHours } from "@dolphin/domain";
import type {
  PublicMenuCategoryDto,
  PublicMenuItemDto,
} from "@/components/storefront/types";
import type { DeliveryZoneRule } from "@/lib/storefront/delivery-zones";

export async function loadPublicCatalogForBranch(
  organizationId: string,
  locationId: string,
  timezone: string,
): Promise<{
  categories: PublicMenuCategoryDto[];
  items: PublicMenuItemDto[];
  deliveryZones: DeliveryZoneRule[];
}> {
  const db = getTenantDb({ organizationId, locationId });
  const now = new Date();

  const [categoriesRaw, itemsRaw, activeSnoozes, zonesRaw] = await Promise.all([
    db.menuCategory.findMany({
      where: {
        isActive: true,
        OR: [{ locationId: null }, { locationId }],
      },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        description: true,
        sequence: true,
        availableFromHour: true,
        availableUntilHour: true,
      },
    }),
    db.menuItem.findMany({
      where: {
        isActive: true,
        availableInSelfOrder: true,
        OR: [{ locationId: null }, { locationId }],
      },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      select: {
        id: true,
        categoryId: true,
        name: true,
        description: true,
        imageUrl: true,
        itemType: true,
        basePriceCents: true,
        prepTimeMinutes: true,
        isFavorite: true,
        sequence: true,
        hasMedicalAllergyWarning: true,
        allergenTags: true,
        variants: {
          where: { isActive: true },
          orderBy: { priceCents: "asc" },
          select: { id: true, name: true, priceCents: true },
        },
        modifierGroups: {
          orderBy: { sequence: "asc" },
          select: {
            modifierGroup: {
              select: {
                id: true,
                name: true,
                selectionType: true,
                minSelect: true,
                maxSelect: true,
                isRequired: true,
                sequence: true,
                options: {
                  where: { isActive: true },
                  orderBy: { sequence: "asc" },
                  select: {
                    id: true,
                    name: true,
                    priceExtraCents: true,
                    excludedOptionIds: true,
                    sequence: true,
                  },
                },
              },
            },
          },
        },
        comboGroups: {
          orderBy: { sequence: "asc" },
          select: {
            id: true,
            name: true,
            basePriceCents: true,
            qtyFree: true,
            qtyMax: true,
            isUpsell: true,
            sequence: true,
            items: {
              select: {
                id: true,
                itemId: true,
                extraPriceCents: true,
                item: {
                  select: {
                    name: true,
                    isActive: true,
                    modifierGroups: {
                      orderBy: { sequence: "asc" },
                      select: {
                        modifierGroup: {
                          select: {
                            id: true,
                            name: true,
                            selectionType: true,
                            minSelect: true,
                            maxSelect: true,
                            isRequired: true,
                            sequence: true,
                            options: {
                              where: { isActive: true },
                              orderBy: { sequence: "asc" },
                              select: {
                                id: true,
                                name: true,
                                priceExtraCents: true,
                                excludedOptionIds: true,
                                sequence: true,
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    db.itemSnooze.findMany({
      where: {
        locationId,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { menuItemId: true, reason: true },
    }),
    db.deliveryZone.findMany({
      where: { locationId, isActive: true },
      orderBy: [{ feeCents: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        postalCodes: true,
        feeCents: true,
        freeDeliveryOverCents: true,
        minOrderCents: true,
        estimatedMinutes: true,
        isActive: true,
      },
    }),
  ]);

  const snoozeMap = new Map<string, string | null>(
    activeSnoozes.map((s) => [s.menuItemId, s.reason]),
  );

  const localHour = getLocalHourFloat(timezone, now);
  const scheduleLabels = new Map(
    categoriesRaw
      .filter((c) => !isWithinServiceHours(c.availableFromHour, c.availableUntilHour, localHour))
      .map((c) => [
        c.id,
        `De ${formatServiceHour(c.availableFromHour)} a ${formatServiceHour(c.availableUntilHour)}`,
      ]),
  );
  const describeUnavailable = (itemId: string, categoryId: string | null): string | null => {
    if (snoozeMap.has(itemId)) {
      const reason = snoozeMap.get(itemId);
      return reason ? `Agotado · ${reason}` : "Agotado";
    }
    return (categoryId && scheduleLabels.get(categoryId)) || null;
  };

  const items: PublicMenuItemDto[] = itemsRaw.map((item) => ({
    id: item.id,
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    imageUrl: item.imageUrl,
    itemType: item.itemType,
    basePriceCents: item.basePriceCents,
    prepTimeMinutes: item.prepTimeMinutes,
    isFavorite: item.isFavorite,
    sequence: item.sequence,
    unavailableLabel: describeUnavailable(item.id, item.categoryId),
    hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
    allergenTags: item.allergenTags,
    variants: item.variants,
    modifierGroups: item.modifierGroups.map((link) => ({
      id: link.modifierGroup.id,
      name: link.modifierGroup.name,
      selectionType: link.modifierGroup.selectionType,
      minSelect: link.modifierGroup.minSelect,
      maxSelect: link.modifierGroup.maxSelect,
      isRequired: link.modifierGroup.isRequired,
      sequence: link.modifierGroup.sequence,
      options: link.modifierGroup.options,
    })),
    comboGroups: item.comboGroups.map((cg) => ({
      id: cg.id,
      name: cg.name,
      basePriceCents: cg.basePriceCents,
      qtyFree: cg.qtyFree,
      qtyMax: cg.qtyMax,
      isUpsell: cg.isUpsell,
      sequence: cg.sequence,
      items: cg.items
        .filter((ci) => ci.item.isActive)
        .map((ci) => ({
          id: ci.id,
          itemId: ci.itemId,
          name: ci.item.name,
          extraPriceCents: ci.extraPriceCents,
          snoozed: snoozeMap.has(ci.itemId),
          modifierGroups: ci.item.modifierGroups.map((link) => ({
            id: link.modifierGroup.id,
            name: link.modifierGroup.name,
            selectionType: link.modifierGroup.selectionType,
            minSelect: link.modifierGroup.minSelect,
            maxSelect: link.modifierGroup.maxSelect,
            isRequired: link.modifierGroup.isRequired,
            sequence: link.modifierGroup.sequence,
            options: link.modifierGroup.options,
          })),
        })),
    })),
  }));

  const categories: PublicMenuCategoryDto[] = categoriesRaw.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    sequence: c.sequence,
    availableFromHour: c.availableFromHour,
    availableUntilHour: c.availableUntilHour,
  }));

  return { categories, items, deliveryZones: zonesRaw };
}
