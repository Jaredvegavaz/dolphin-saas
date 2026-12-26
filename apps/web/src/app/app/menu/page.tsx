import type { Metadata } from "next";
import { getTenantDb } from "@dolphin/db";
import {
  canManageCatalogContext,
  canToggleSnoozeContext,
} from "@/actions/catalog-shared";
import { CatalogWorkspaceClient } from "@/components/catalog/CatalogWorkspaceClient";
import type {
  CatalogCategoryDto,
  CatalogMenuItemDto,
  CatalogModifierGroupDto,
  CatalogPricelistDto,
  CatalogTaxDto,
} from "@/components/catalog/types";
import { loadKitchenRouting } from "@/lib/kitchen-routing";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Menú",
};

export const dynamic = "force-dynamic";

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[] }>;
}) {
  const [{ seccion }, ctx] = await Promise.all([searchParams, requireTenantContext()]);
  const db = getTenantDb(ctx.tenantCtx);
  const now = new Date();

  const [
    rawItems,
    rawCategories,
    rawCourseTemplates,
    rawModifierGroups,
    rawTaxes,
    rawPricelists,
    kitchenRouting,
  ] = await Promise.all([
    db.menuItem.findMany({
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      include: {
        taxes: { select: { taxId: true } },
        modifierGroups: {
          orderBy: { sequence: "asc" },
          select: { modifierGroupId: true },
        },
        variants: {
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            sku: true,
            barcode: true,
            priceCents: true,
            isActive: true,
          },
        },
        comboGroups: {
          orderBy: [{ sequence: "asc" }, { name: "asc" }],
          include: {
            items: {
              select: { id: true, itemId: true, extraPriceCents: true },
            },
          },
        },
        snoozes: {
          where: {
            locationId: ctx.location.id,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          },
          orderBy: { startsAt: "desc" },
          take: 1,
          select: { id: true, reason: true, startsAt: true, endsAt: true },
        },
      },
    }),
    db.menuCategory.findMany({
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      include: { _count: { select: { items: true } } },
    }),
    db.courseTemplate.findMany({
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      select: { id: true, name: true, sequence: true },
    }),
    db.modifierGroup.findMany({
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { menuItems: true } },
        options: {
          orderBy: [{ sequence: "asc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            priceExtraCents: true,
            excludedOptionIds: true,
            sequence: true,
            isActive: true,
          },
        },
      },
    }),
    db.tax.findMany({
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
      include: { _count: { select: { menuItemTaxes: true } } },
    }),
    db.pricelist.findMany({
      orderBy: { name: "asc" },
      include: {
        location: { select: { name: true } },
        rules: { orderBy: { createdAt: "asc" } },
      },
    }),
    loadKitchenRouting(db, ctx.location.id),
  ]);

  const items: CatalogMenuItemDto[] = rawItems.map((item) => {
    const snooze = item.snoozes[0];
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      categoryId: item.categoryId,
      sku: item.sku,
      barcode: item.barcode,
      imageUrl: item.imageUrl,
      itemType: item.itemType,
      basePriceCents: item.basePriceCents,
      costCents: item.costCents,
      prepTimeMinutes: item.prepTimeMinutes,
      hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
      allergenTags: item.allergenTags,
      availableInPos: item.availableInPos,
      availableInSelfOrder: item.availableInSelfOrder,
      isFavorite: item.isFavorite,
      isActive: item.isActive,
      sequence: item.sequence,
      satClaveProdServ: item.satClaveProdServ,
      satClaveUnidad: item.satClaveUnidad,
      taxIds: item.taxes.map((t) => t.taxId),
      modifierGroupIds: item.modifierGroups.map((mg) => mg.modifierGroupId),
      variants: item.variants,
      kitchenStationId: kitchenRouting.stationIdByItem.get(item.id) ?? null,
      comboGroups: item.comboGroups.map((grp) => ({
        id: grp.id,
        name: grp.name,
        basePriceCents: grp.basePriceCents,
        qtyFree: grp.qtyFree,
        qtyMax: grp.qtyMax,
        isUpsell: grp.isUpsell,
        sequence: grp.sequence,
        items: grp.items,
      })),
      activeSnooze: snooze
        ? {
            id: snooze.id,
            reason: snooze.reason,
            startsAt: snooze.startsAt.toISOString(),
            endsAt: snooze.endsAt ? snooze.endsAt.toISOString() : null,
          }
        : null,
    };
  });

  const categories: CatalogCategoryDto[] = rawCategories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    description: cat.description,
    parentId: cat.parentId,
    sequence: cat.sequence,
    colorToken: cat.colorToken,
    availableFromHour: cat.availableFromHour,
    availableUntilHour: cat.availableUntilHour,
    defaultCourseTemplateId: cat.defaultCourseTemplateId,
    isActive: cat.isActive,
    itemCount: cat._count.items,
    kitchenStationId: kitchenRouting.stationIdByCategory.get(cat.id) ?? null,
  }));

  const modifierGroups: CatalogModifierGroupDto[] = rawModifierGroups.map((mg) => ({
    id: mg.id,
    name: mg.name,
    selectionType: mg.selectionType,
    minSelect: mg.minSelect,
    maxSelect: mg.maxSelect,
    isRequired: mg.isRequired,
    sequence: mg.sequence,
    linkedItemCount: mg._count.menuItems,
    options: mg.options,
  }));

  const taxes: CatalogTaxDto[] = rawTaxes.map((tax) => ({
    id: tax.id,
    code: tax.code,
    name: tax.name,
    receiptLabel: tax.receiptLabel,
    taxCategory: tax.taxCategory,
    rateBps: tax.rateBps,
    priceInclude: tax.priceInclude,
    includeBaseAmount: tax.includeBaseAmount,
    isBaseAffected: tax.isBaseAffected,
    sequence: tax.sequence,
    satTaxCode: tax.satTaxCode,
    satFactorType: tax.satFactorType,
    isActive: tax.isActive,
    linkedItemCount: tax._count.menuItemTaxes,
  }));

  const pricelists: CatalogPricelistDto[] = rawPricelists.map((pl) => ({
    id: pl.id,
    name: pl.name,
    locationId: pl.locationId,
    locationName: pl.location?.name ?? null,
    isActive: pl.isActive,
    rules: pl.rules.map((r) => ({
      id: r.id,
      scope: r.scope,
      targetId: r.targetId,
      minQty: Number(r.minQty.toString()),
      startsAt: r.startsAt ? r.startsAt.toISOString() : null,
      endsAt: r.endsAt ? r.endsAt.toISOString() : null,
      computeType: r.computeType,
      fixedPriceCents: r.fixedPriceCents,
      discountBps: r.discountBps,
      isActive: r.isActive,
    })),
  }));

  return (
    <CatalogWorkspaceClient
      initialTab={seccion === "impuestos" ? "pricing" : "items"}
      data={{
        items,
        categories,
        courseTemplates: rawCourseTemplates,
        modifierGroups,
        taxes,
        pricelists,
        kitchens: kitchenRouting.stations.map(({ id, name }) => ({ id, name })),
        locations: ctx.locations,
        activeLocation: ctx.location,
        canManageCatalog: canManageCatalogContext(ctx),
        canToggleSnooze: canToggleSnoozeContext(ctx),
      }}
    />
  );
}
