import {
  PaymentMethodBucket,
  PosTerminalMode,
  PrinterDriverType,
  PrinterPaperSize,
  PrinterUseType,
  type PrismaClient,
} from "@prisma/client";
import type { PosSetupSeedOutput } from "./types";

interface TableSeed {
  floorKey: string;
  name: string;
  tableNumber: number;
  seats: number;
  qrIdentifier: string;
  posX: number;
  posY: number;
  width: number;
  height: number;
  shape: string;
}

const TABLES_ROMA_NORTE: readonly TableSeed[] = [
  { floorKey: "salon", name: "Mesa 1", tableNumber: 1, seats: 2, qrIdentifier: "cm-rn-m1", posX: 60, posY: 60, width: 100, height: 100, shape: "circle" },
  { floorKey: "salon", name: "Mesa 2", tableNumber: 2, seats: 4, qrIdentifier: "cm-rn-m2", posX: 220, posY: 60, width: 120, height: 110, shape: "rect" },
  { floorKey: "salon", name: "Mesa 3", tableNumber: 3, seats: 4, qrIdentifier: "cm-rn-m3", posX: 400, posY: 60, width: 120, height: 110, shape: "rect" },
  { floorKey: "salon", name: "Mesa 4", tableNumber: 4, seats: 6, qrIdentifier: "cm-rn-m4", posX: 60, posY: 240, width: 160, height: 110, shape: "rect" },
  { floorKey: "salon", name: "Mesa 5", tableNumber: 5, seats: 4, qrIdentifier: "cm-rn-m5", posX: 280, posY: 240, width: 120, height: 110, shape: "rect" },
  { floorKey: "salon", name: "Mesa 6", tableNumber: 6, seats: 2, qrIdentifier: "cm-rn-m6", posX: 460, posY: 240, width: 100, height: 100, shape: "circle" },
  { floorKey: "terraza", name: "Mesa 7", tableNumber: 7, seats: 4, qrIdentifier: "cm-rn-m7", posX: 70, posY: 70, width: 120, height: 110, shape: "rect" },
  { floorKey: "terraza", name: "Mesa 8", tableNumber: 8, seats: 4, qrIdentifier: "cm-rn-m8", posX: 250, posY: 70, width: 120, height: 110, shape: "rect" },
  { floorKey: "terraza", name: "Mesa 9", tableNumber: 9, seats: 6, qrIdentifier: "cm-rn-m9", posX: 70, posY: 240, width: 160, height: 110, shape: "rect" },
  { floorKey: "terraza", name: "Mesa 10", tableNumber: 10, seats: 2, qrIdentifier: "cm-rn-m10", posX: 290, posY: 240, width: 100, height: 100, shape: "circle" },
];

export async function seedPosSetup(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
  fiscalPositionIds: Record<string, string>,
  pricelistIds: Record<string, string>,
  categoryIds: Record<string, string>,
): Promise<PosSetupSeedOutput> {
  const romaId = locationIds["roma-norte"];
  const tijuanaId = locationIds["tijuana-frontera"];
  if (!romaId || !tijuanaId) {
    throw new Error("Missing roma-norte or tijuana-frontera location IDs");
  }

  const floorDefs = [
    { key: "salon", name: "Salón Principal", sequence: 10, width: 960, height: 640 },
    { key: "terraza", name: "Terraza", sequence: 20, width: 800, height: 500 },
  ] as const;

  const floorIds: Record<string, string> = {};
  for (const fl of floorDefs) {
    const existing = await client.restaurantFloor.findFirst({
      where: { organizationId, locationId: romaId, name: fl.name },
    });
    const record = existing
      ? await client.restaurantFloor.update({
          where: { id: existing.id },
          data: {
            sequence: fl.sequence,
            layoutConfig: { width: fl.width, height: fl.height },
            isActive: true,
          },
        })
      : await client.restaurantFloor.create({
          data: {
            organizationId,
            locationId: romaId,
            name: fl.name,
            sequence: fl.sequence,
            layoutConfig: { width: fl.width, height: fl.height },
            isActive: true,
          },
        });
    floorIds[fl.key] = record.id;
  }

  const tableIds: Record<string, string> = {};
  for (const tbl of TABLES_ROMA_NORTE) {
    const floorId = floorIds[tbl.floorKey];
    if (!floorId) continue;
    const record = await client.restaurantTable.upsert({
      where: { qrIdentifier: tbl.qrIdentifier },
      update: {
        floorId,
        locationId: romaId,
        name: tbl.name,
        tableNumber: tbl.tableNumber,
        seats: tbl.seats,
        posX: tbl.posX,
        posY: tbl.posY,
        width: tbl.width,
        height: tbl.height,
        shape: tbl.shape,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: romaId,
        floorId,
        name: tbl.name,
        tableNumber: tbl.tableNumber,
        seats: tbl.seats,
        qrIdentifier: tbl.qrIdentifier,
        posX: tbl.posX,
        posY: tbl.posY,
        width: tbl.width,
        height: tbl.height,
        shape: tbl.shape,
        isActive: true,
      },
    });
    tableIds[tbl.qrIdentifier] = record.id;
  }

  const upsertTerminal = async (
    locationId: string,
    name: string,
    defaultFiscalPositionId: string | null,
    defaultPricelistId: string | null,
  ) => {
    const existing = await client.posTerminalConfig.findFirst({
      where: { organizationId, locationId, name },
    });
    return existing
      ? client.posTerminalConfig.update({
          where: { id: existing.id },
          data: {
            mode: PosTerminalMode.RESTAURANT,
            cashControlEnabled: true,
            maxClosingDiffCents: 10000,
            tipPresetBps: [1000, 1500, 2000],
            defaultFiscalPositionId,
            defaultPricelistId,
            isActive: true,
          },
        })
      : client.posTerminalConfig.create({
          data: {
            organizationId,
            locationId,
            name,
            mode: PosTerminalMode.RESTAURANT,
            cashControlEnabled: true,
            maxClosingDiffCents: 10000,
            tipPresetBps: [1000, 1500, 2000],
            defaultFiscalPositionId,
            defaultPricelistId,
            isActive: true,
          },
        });
  };

  const generalPricelistId = pricelistIds["Tarifa General"] ?? null;
  const frontera8Id = fiscalPositionIds["Frontera 8%"] ?? null;

  const romaTerminal = await upsertTerminal(
    romaId,
    "Caja Principal Roma Norte",
    null,
    generalPricelistId,
  );
  const tjTerminal = await upsertTerminal(
    tijuanaId,
    "Caja Principal Tijuana",
    frontera8Id,
    generalPricelistId,
  );

  const paymentMethodDefs = [
    { key: "cash", name: "Efectivo MXN", bucket: PaymentMethodBucket.CASH, sat: "01", drawer: true, seq: 10 },
    { key: "card", name: "Tarjeta Crédito/Débito", bucket: PaymentMethodBucket.CARD, sat: "04", drawer: false, seq: 20 },
    { key: "transfer", name: "Transferencia SPEI", bucket: PaymentMethodBucket.TRANSFER, sat: "03", drawer: false, seq: 30 },
    { key: "mp", name: "Mercado Pago QR", bucket: PaymentMethodBucket.WALLET_MP, sat: "04", drawer: false, seq: 40 },
  ] as const;

  const paymentMethodIds: Record<string, string> = {};
  for (const locSlug of ["roma-norte", "tijuana-frontera"] as const) {
    const locId = locSlug === "roma-norte" ? romaId : tijuanaId;
    for (const pm of paymentMethodDefs) {
      const existing = await client.paymentMethodConfig.findFirst({
        where: { organizationId, locationId: locId, name: pm.name },
      });
      const record = existing
        ? await client.paymentMethodConfig.update({
            where: { id: existing.id },
            data: {
              bucket: pm.bucket,
              satFormaPagoCode: pm.sat,
              opensCashDrawer: pm.drawer,
              sequence: pm.seq,
              isActive: true,
            },
          })
        : await client.paymentMethodConfig.create({
            data: {
              organizationId,
              locationId: locId,
              name: pm.name,
              bucket: pm.bucket,
              satFormaPagoCode: pm.sat,
              opensCashDrawer: pm.drawer,
              sequence: pm.seq,
              isActive: true,
            },
          });
      paymentMethodIds[`${locSlug}:${pm.key}`] = record.id;
    }
  }

  const kitchenCats = [
    categoryIds["entradas"],
    categoryIds["tacos"],
    categoryIds["fuertes"],
    categoryIds["postres"],
  ].filter((id): id is string => Boolean(id));
  const barCats = categoryIds["bebidas"] ? [categoryIds["bebidas"]] : [];

  const printerDefs = [
    {
      key: "cocina",
      name: "Cocina Caliente",
      useType: PrinterUseType.PREPARATION,
      driverType: PrinterDriverType.BROWSER,
      openCashDrawer: false,
      categoryIds: kitchenCats,
    },
    {
      key: "barra",
      name: "Barra Bebidas",
      useType: PrinterUseType.PREPARATION,
      driverType: PrinterDriverType.BROWSER,
      openCashDrawer: false,
      categoryIds: barCats,
    },
    {
      key: "caja",
      name: "Caja Tickets",
      useType: PrinterUseType.RECEIPT,
      driverType: PrinterDriverType.BROWSER,
      openCashDrawer: true,
      categoryIds: [] as string[],
    },
  ] as const;

  const printerIds: Record<string, string> = {};
  for (const pr of printerDefs) {
    const existing = await client.kitchenPrinter.findFirst({
      where: { organizationId, locationId: romaId, name: pr.name },
    });
      const record = existing
      ? await client.kitchenPrinter.update({
          where: { id: existing.id },
          data: {
            useType: pr.useType,
            driverType: pr.driverType,
            paperSize: PrinterPaperSize.MM_80,
            openCashDrawer: pr.openCashDrawer,
            isActive: true,
          },
        })
      : await client.kitchenPrinter.create({
          data: {
            organizationId,
            locationId: romaId,
            name: pr.name,
            useType: pr.useType,
            driverType: pr.driverType,
            paperSize: PrinterPaperSize.MM_80,
            openCashDrawer: pr.openCashDrawer,
            isActive: true,
          },
        });
    printerIds[pr.key] = record.id;

    if (pr.useType !== PrinterUseType.PREPARATION) continue;
    const station = await client.kitchenStation.upsert({
      where: { locationId_name: { locationId: romaId, name: pr.name } },
      update: { printerId: record.id, isActive: true },
      create: { organizationId, locationId: romaId, name: pr.name, printerId: record.id },
    });
    for (const categoryId of pr.categoryIds) {
      await client.kitchenStationRoute.upsert({
        where: { locationId_categoryId: { locationId: romaId, categoryId } },
        update: { stationId: station.id },
        create: { organizationId, locationId: romaId, stationId: station.id, categoryId },
      });
    }
  }

  return {
    floorIds,
    tableIds,
    terminalIds: {
      "roma-norte": romaTerminal.id,
      "tijuana-frontera": tjTerminal.id,
    },
    paymentMethodIds,
    printerIds,
  };
}
