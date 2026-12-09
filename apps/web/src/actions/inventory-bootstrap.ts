import {
  createId,
  StorageZoneUsage,
  UomDimension,
  type TenantTxClient,
} from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";

export interface BranchZoneSet {
  defaultInternalZoneId: string;
  wasteZoneId: string;
  lossZoneId: string;
  productionZoneId: string;
  customerZoneId: string;
}

const DEFAULT_INTERNAL_ZONES = [
  { name: "Cámara Fría", isDefaultStock: true },
  { name: "Almacén Seco", isDefaultStock: false },
  { name: "Barra", isDefaultStock: false },
  { name: "Cocina", isDefaultStock: false },
] as const;

const SYSTEM_VIRTUAL_ZONES: ReadonlyArray<{
  name: string;
  usage: StorageZoneUsage;
}> = [
  { name: "Proveedor", usage: StorageZoneUsage.VENDOR },
  { name: "Clientes", usage: StorageZoneUsage.CUSTOMER },
  { name: "Merma", usage: StorageZoneUsage.WASTE_MERMA },
  { name: "Ajuste Inventario", usage: StorageZoneUsage.INVENTORY_LOSS },
  { name: "Producción", usage: StorageZoneUsage.PRODUCTION },
];

const DEFAULT_UOMS: ReadonlyArray<{
  name: string;
  symbol: string;
  dimension: UomDimension;
  refSymbol?: string;
  relFactor: string;
  absFactor: string;
  roundingScale: number;
}> = [
  { name: "Gramo", symbol: "g", dimension: UomDimension.WEIGHT, relFactor: "1", absFactor: "1", roundingScale: 2 },
  { name: "Kilogramo", symbol: "kg", dimension: UomDimension.WEIGHT, refSymbol: "g", relFactor: "1000", absFactor: "1000", roundingScale: 4 },
  { name: "Mililitro", symbol: "ml", dimension: UomDimension.VOLUME, relFactor: "1", absFactor: "1", roundingScale: 2 },
  { name: "Litro", symbol: "L", dimension: UomDimension.VOLUME, refSymbol: "ml", relFactor: "1000", absFactor: "1000", roundingScale: 4 },
  { name: "Pieza", symbol: "pieza", dimension: UomDimension.UNIT, relFactor: "1", absFactor: "1", roundingScale: 2 },
  { name: "Caja 12 piezas", symbol: "Caja 12pz", dimension: UomDimension.UNIT, refSymbol: "pieza", relFactor: "12", absFactor: "12", roundingScale: 2 },
];

const DEFAULT_WASTE_REASONS = [
  { name: "Caducidad", sortOrder: 10 },
  { name: "Error de preparación", sortOrder: 20 },
  { name: "Daño / derrame", sortOrder: 30 },
  { name: "Cortesía / degustación", sortOrder: 40 },
] as const;

export async function ensureBranchInventoryBootstrap(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
): Promise<BranchZoneSet> {
  if ((await tx.unitOfMeasure.count()) === 0) {
    const idBySymbol = new Map<string, string>();
    for (const uom of DEFAULT_UOMS) {
      const refId = uom.refSymbol ? (idBySymbol.get(uom.refSymbol) ?? null) : null;
      const created = await tx.unitOfMeasure.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          name: uom.name,
          symbol: uom.symbol,
          dimension: uom.dimension,
          referenceUomId: refId,
          relativeFactor: uom.relFactor,
          absoluteFactor: uom.absFactor,
          parentPath: refId ? `/${refId}/` : "/",
          roundingScale: uom.roundingScale,
          isActive: true,
        },
        select: { id: true },
      });
      idBySymbol.set(uom.symbol, created.id);
    }
  }

  if ((await tx.wasteReasonTag.count()) === 0) {
    await tx.wasteReasonTag.createMany({
      data: DEFAULT_WASTE_REASONS.map((tag) => ({
        id: createId(),
        organizationId: ctx.organization.id,
        name: tag.name,
        sortOrder: tag.sortOrder,
      })),
    });
  }

  const existingZones = await tx.storageZone.findMany({
    where: { locationId: ctx.location.id },
    orderBy: [{ isDefaultStock: "desc" }, { createdAt: "asc" }],
    select: { id: true, usage: true, isDefaultStock: true },
  });

  let defaultInternalZoneId =
    existingZones.find((z) => z.usage === StorageZoneUsage.INTERNAL && z.isDefaultStock)?.id ??
    existingZones.find((z) => z.usage === StorageZoneUsage.INTERNAL)?.id ??
    null;

  if (!defaultInternalZoneId) {
    for (const zone of DEFAULT_INTERNAL_ZONES) {
      const created = await tx.storageZone.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          name: zone.name,
          usage: StorageZoneUsage.INTERNAL,
          isDefaultStock: zone.isDefaultStock,
          isActive: true,
        },
        select: { id: true, isDefaultStock: true },
      });
      if (created.isDefaultStock) defaultInternalZoneId = created.id;
    }
  }

  const zoneByUsage = new Map<StorageZoneUsage, string>();
  for (const zone of existingZones) {
    if (!zoneByUsage.has(zone.usage)) zoneByUsage.set(zone.usage, zone.id);
  }

  for (const sysZone of SYSTEM_VIRTUAL_ZONES) {
    if (!zoneByUsage.has(sysZone.usage)) {
      const created = await tx.storageZone.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          name: sysZone.name,
          usage: sysZone.usage,
          isDefaultStock: false,
          isActive: true,
        },
        select: { id: true },
      });
      zoneByUsage.set(sysZone.usage, created.id);
    }
  }

  return {
    defaultInternalZoneId: defaultInternalZoneId!,
    wasteZoneId: zoneByUsage.get(StorageZoneUsage.WASTE_MERMA)!,
    lossZoneId: zoneByUsage.get(StorageZoneUsage.INVENTORY_LOSS)!,
    productionZoneId: zoneByUsage.get(StorageZoneUsage.PRODUCTION)!,
    customerZoneId: zoneByUsage.get(StorageZoneUsage.CUSTOMER)!,
  };
}
