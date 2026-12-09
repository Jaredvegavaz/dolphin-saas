import { ModifierSelectionType, type PrismaClient } from "@prisma/client";

export async function seedVariants(
  client: PrismaClient,
  organizationId: string,
  menuItemIds: Record<string, string>,
): Promise<Record<string, string>> {
  const variants = [
    {
      sku: "CM-HORCHATA-VASO",
      parentSku: "CM-HORCHATA",
      name: "Vaso 500 ml",
      priceCents: 6500,
    },
    {
      sku: "CM-HORCHATA-JARRA",
      parentSku: "CM-HORCHATA",
      name: "Jarra 1.5 L",
      priceCents: 17500,
    },
    {
      sku: "CM-AGUACHILE-MED",
      parentSku: "CM-AGUACHILE",
      name: "Media Orden",
      priceCents: 19500,
    },
    {
      sku: "CM-AGUACHILE-FULL",
      parentSku: "CM-AGUACHILE",
      name: "Orden Completa",
      priceCents: 29500,
    },
  ];

  const variantIds: Record<string, string> = {};
  for (const v of variants) {
    const menuItemId = menuItemIds[v.parentSku];
    if (!menuItemId) continue;
    const record = await client.menuItemVariant.upsert({
      where: { organizationId_sku: { organizationId, sku: v.sku } },
      update: { menuItemId, name: v.name, priceCents: v.priceCents, isActive: true },
      create: {
        organizationId,
        menuItemId,
        name: v.name,
        sku: v.sku,
        priceCents: v.priceCents,
        isActive: true,
      },
    });
    variantIds[v.sku] = record.id;
  }
  return variantIds;
}

export async function seedModifiers(
  client: PrismaClient,
  organizationId: string,
  menuItemIds: Record<string, string>,
): Promise<Record<string, string>> {
  const optionIds: Record<string, string> = {};

  const upsertGroup = async (
    name: string,
    selectionType: ModifierSelectionType,
    minSelect: number,
    maxSelect: number,
    isRequired: boolean,
    sequence: number,
  ) => {
    const existing = await client.modifierGroup.findFirst({
      where: { organizationId, name },
    });
    return existing
      ? client.modifierGroup.update({
          where: { id: existing.id },
          data: { selectionType, minSelect, maxSelect, isRequired, sequence },
        })
      : client.modifierGroup.create({
          data: {
            organizationId,
            name,
            selectionType,
            minSelect,
            maxSelect,
            isRequired,
            sequence,
          },
        });
  };

  const upsertOption = async (
    modifierGroupId: string,
    name: string,
    priceExtraCents: number,
    sequence: number,
    excludedOptionIds: string[] = [],
  ) => {
    const existing = await client.modifierOption.findFirst({
      where: { organizationId, modifierGroupId, name },
    });
    return existing
      ? client.modifierOption.update({
          where: { id: existing.id },
          data: { priceExtraCents, sequence, excludedOptionIds, isActive: true },
        })
      : client.modifierOption.create({
          data: {
            organizationId,
            modifierGroupId,
            name,
            priceExtraCents,
            sequence,
            excludedOptionIds,
            isActive: true,
          },
        });
  };

  const spiceGroup = await upsertGroup(
    "Nivel de Picante",
    ModifierSelectionType.SINGLE,
    1,
    1,
    true,
    10,
  );
  for (const [idx, opt] of [
    { name: "Sin picante", extra: 0 },
    { name: "Picante medio", extra: 0 },
    { name: "Extra habanero", extra: 1500 },
  ].entries()) {
    const created = await upsertOption(
      spiceGroup.id,
      opt.name,
      opt.extra,
      (idx + 1) * 10,
    );
    optionIds[opt.name] = created.id;
  }

  const extrasGroup = await upsertGroup(
    "Extras y Toppings",
    ModifierSelectionType.MULTI,
    0,
    3,
    false,
    20,
  );
  const aguacate = await upsertOption(extrasGroup.id, "Aguacate extra", 3500, 10);
  const tortillas = await upsertOption(
    extrasGroup.id,
    "Tortillas hechas a mano",
    2500,
    20,
  );
  const sinCebolla = await upsertOption(extrasGroup.id, "Sin cebolla", 0, 30);
  const conCebolla = await upsertOption(
    extrasGroup.id,
    "Con cebolla morada",
    0,
    40,
    [sinCebolla.id],
  );
  await upsertOption(extrasGroup.id, "Sin cebolla", 0, 30, [conCebolla.id]);

  optionIds["Aguacate extra"] = aguacate.id;
  optionIds["Tortillas hechas a mano"] = tortillas.id;
  optionIds["Sin cebolla"] = sinCebolla.id;
  optionIds["Con cebolla morada"] = conCebolla.id;

  const links: Array<{ sku: string; groupId: string; seq: number }> = [
    { sku: "CM-AGUACHILE", groupId: spiceGroup.id, seq: 10 },
    { sku: "CM-TACOS-BAJA", groupId: spiceGroup.id, seq: 10 },
    { sku: "CM-PULPO", groupId: spiceGroup.id, seq: 10 },
    { sku: "CM-GUAC", groupId: extrasGroup.id, seq: 20 },
    { sku: "CM-TACOS-GOB", groupId: extrasGroup.id, seq: 20 },
    { sku: "CM-AGUACHILE", groupId: extrasGroup.id, seq: 20 },
  ];

  for (const link of links) {
    const menuItemId = menuItemIds[link.sku];
    if (!menuItemId) continue;
    await client.menuItemModifierGroup.upsert({
      where: {
        menuItemId_modifierGroupId: { menuItemId, modifierGroupId: link.groupId },
      },
      update: { sequence: link.seq },
      create: {
        organizationId,
        menuItemId,
        modifierGroupId: link.groupId,
        sequence: link.seq,
      },
    });
  }

  return optionIds;
}

export async function seedCombo(
  client: PrismaClient,
  organizationId: string,
  menuItemIds: Record<string, string>,
): Promise<void> {
  const comboItemId = menuItemIds["CM-COMBO-MAREA"];
  if (!comboItemId) return;

  const groups: Array<{
    name: string;
    basePriceCents: number;
    sequence: number;
    choices: Array<{ sku: string; extraPriceCents: number }>;
  }> = [
    {
      name: "Elige tu Entrada",
      basePriceCents: 18500,
      sequence: 10,
      choices: [
        { sku: "CM-GUAC", extraPriceCents: 0 },
        { sku: "CM-TOST-ATUN", extraPriceCents: 4500 },
      ],
    },
    {
      name: "Elige tu Plato Principal",
      basePriceCents: 23500,
      sequence: 20,
      choices: [
        { sku: "CM-TACOS-GOB", extraPriceCents: 0 },
        { sku: "CM-TACOS-BAJA", extraPriceCents: 0 },
        { sku: "CM-PESCADO", extraPriceCents: 12000 },
      ],
    },
    {
      name: "Elige tu Bebida",
      basePriceCents: 7500,
      sequence: 30,
      choices: [
        { sku: "CM-HORCHATA", extraPriceCents: 0 },
        { sku: "CM-CERVEZA", extraPriceCents: 2000 },
      ],
    },
  ];

  for (const grp of groups) {
    const existing = await client.comboGroup.findFirst({
      where: { organizationId, menuItemId: comboItemId, name: grp.name },
    });
    const groupRecord = existing
      ? await client.comboGroup.update({
          where: { id: existing.id },
          data: {
            basePriceCents: grp.basePriceCents,
            qtyFree: 1,
            qtyMax: 1,
            isUpsell: false,
            sequence: grp.sequence,
          },
        })
      : await client.comboGroup.create({
          data: {
            organizationId,
            menuItemId: comboItemId,
            name: grp.name,
            basePriceCents: grp.basePriceCents,
            qtyFree: 1,
            qtyMax: 1,
            isUpsell: false,
            sequence: grp.sequence,
          },
        });

    for (const choice of grp.choices) {
      const choiceItemId = menuItemIds[choice.sku];
      if (!choiceItemId) continue;
      await client.comboItem.upsert({
        where: {
          comboGroupId_itemId: {
            comboGroupId: groupRecord.id,
            itemId: choiceItemId,
          },
        },
        update: { extraPriceCents: choice.extraPriceCents },
        create: {
          organizationId,
          comboGroupId: groupRecord.id,
          itemId: choiceItemId,
          extraPriceCents: choice.extraPriceCents,
        },
      });
    }
  }
}
