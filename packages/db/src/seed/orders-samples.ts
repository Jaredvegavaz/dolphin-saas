import {
  KdsItemStatus,
  KdsStatus,
  OrderPaymentStatus,
  PosOrderSource,
  PosOrderState,
  PosServiceType,
  PrintJobStatus,
  PrintJobType,
  type PrismaClient,
} from "@prisma/client";

export interface SampleOrderInput {
  organizationId: string;
  romaId: string;
  romaTerminalId: string;
  sessionId: string;
  openerUserId: string;
  cashierEmployeeId: string;
  waiterEmployeeId: string;
  cashMethodId: string;
  tableIds: Record<string, string>;
  menuItemIds: Record<string, string>;
  printerIds: Record<string, string>;
  now: Date;
}

export async function seedPaidOrder(
  client: PrismaClient,
  input: SampleOrderInput,
): Promise<string> {
  const tacosGobId = input.menuItemIds["CM-TACOS-GOB"];
  const horchataId = input.menuItemIds["CM-HORCHATA"];
  if (!tacosGobId || !horchataId) {
    throw new Error("Missing menu items for paid sample order");
  }

  const order = await client.posOrder.upsert({
    where: { uuid: "seed-order-rn-001" },
    update: {
      sessionId: input.sessionId,
      terminalConfigId: input.romaTerminalId,
      tableId: input.tableIds["cm-rn-m1"] ?? null,
      state: PosOrderState.PAID,
      kdsStatus: KdsStatus.DELIVERED,
    },
    create: {
      organizationId: input.organizationId,
      locationId: input.romaId,
      uuid: "seed-order-rn-001",
      sessionId: input.sessionId,
      terminalConfigId: input.romaTerminalId,
      orderNumber: "RN-2026-0001",
      dailyFolio: 1,
      ticketCode: "CM001",
      state: PosOrderState.PAID,
      serviceType: PosServiceType.DINE_IN,
      source: PosOrderSource.POS,
      tableId: input.tableIds["cm-rn-m1"] ?? null,
      guestCount: 2,
      operatorEmployeeId: input.cashierEmployeeId,
      createdByUserId: input.openerUserId,
      subtotalExclCents: 51724,
      taxCents: 8276,
      tipCents: 9000,
      totalCents: 69000,
      paidCents: 69000,
      kdsStatus: KdsStatus.DELIVERED,
      paidAt: input.now,
    },
  });

  const course = await client.orderCourse.upsert({
    where: { uuid: "seed-course-rn-001-1" },
    update: { fired: true },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-course-rn-001-1",
      name: "Fuertes",
      index: 1,
      fired: true,
      firedAt: input.now,
    },
  });

  const line1 = await client.posOrderLine.upsert({
    where: { uuid: "seed-line-rn-001-1" },
    update: { orderCourseId: course.id },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-line-rn-001-1",
      menuItemId: tacosGobId,
      orderCourseId: course.id,
      productNameSnapshot: "Tacos Gobernador (3 pzas)",
      qty: 2,
      completedQty: 2,
      unitPriceCents: 23500,
      subtotalExclCents: 40517,
      taxCents: 6483,
      subtotalInclCents: 47000,
      taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 6483 }],
      kdsItemStatus: KdsItemStatus.DELIVERED,
    },
  });

  await client.posOrderLine.upsert({
    where: { uuid: "seed-line-rn-001-2" },
    update: {},
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-line-rn-001-2",
      menuItemId: horchataId,
      productNameSnapshot: "Agua de Horchata Artesanal",
      qty: 2,
      completedQty: 2,
      unitPriceCents: 6500,
      subtotalExclCents: 11207,
      taxCents: 1793,
      subtotalInclCents: 13000,
      taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 1793 }],
      kdsItemStatus: KdsItemStatus.DELIVERED,
    },
  });

  await client.orderPayment.upsert({
    where: { uuid: "seed-pay-rn-001-1" },
    update: {},
    create: {
      organizationId: input.organizationId,
      locationId: input.romaId,
      orderId: order.id,
      sessionId: input.sessionId,
      paymentMethodId: input.cashMethodId,
      uuid: "seed-pay-rn-001-1",
      amountCents: 69000,
      tipCents: 9000,
      isChange: false,
      status: OrderPaymentStatus.DONE,
      createdByEmployeeId: input.cashierEmployeeId,
      paidAt: input.now,
    },
  });

  const prep = await client.prepOrder.upsert({
    where: { uuid: "seed-prep-rn-001-1" },
    update: {},
    create: {
      organizationId: input.organizationId,
      locationId: input.romaId,
      orderId: order.id,
      uuid: "seed-prep-rn-001-1",
      stationName: "Cocina Caliente",
      sentByEmployeeId: input.cashierEmployeeId,
    },
  });

  await client.prepLine.upsert({
    where: { uuid: "seed-prepline-rn-001-1" },
    update: {},
    create: {
      organizationId: input.organizationId,
      prepOrderId: prep.id,
      orderLineId: line1.id,
      uuid: "seed-prepline-rn-001-1",
      productNameSnapshot: "Tacos Gobernador (3 pzas)",
      deltaQty: 2,
    },
  });

  const existingPrint = await client.printJob.findFirst({
    where: {
      organizationId: input.organizationId,
      orderId: order.id,
      jobType: PrintJobType.CUSTOMER_RECEIPT,
    },
  });
  if (!existingPrint) {
    await client.printJob.create({
      data: {
        organizationId: input.organizationId,
        locationId: input.romaId,
        printerId: input.printerIds["caja"] ?? null,
        orderId: order.id,
        jobType: PrintJobType.CUSTOMER_RECEIPT,
        status: PrintJobStatus.PRINTED,
        payloadText:
          "Casa Marea Demo — Ticket RN-2026-0001 — Total $690.00 MXN",
        printedAt: input.now,
      },
    });
  }

  return order.id;
}

export async function seedDraftOrder(
  client: PrismaClient,
  input: SampleOrderInput,
): Promise<string> {
  const tostadasId = input.menuItemIds["CM-TOST-ATUN"];
  const aguachileId = input.menuItemIds["CM-AGUACHILE"];
  if (!tostadasId || !aguachileId) {
    throw new Error("Missing menu items for draft sample order");
  }

  const order = await client.posOrder.upsert({
    where: { uuid: "seed-order-rn-002" },
    update: {
      sessionId: input.sessionId,
      terminalConfigId: input.romaTerminalId,
      tableId: input.tableIds["cm-rn-m3"] ?? null,
    },
    create: {
      organizationId: input.organizationId,
      locationId: input.romaId,
      uuid: "seed-order-rn-002",
      sessionId: input.sessionId,
      terminalConfigId: input.romaTerminalId,
      orderNumber: "RN-2026-0002",
      dailyFolio: 2,
      ticketCode: "CM002",
      state: PosOrderState.DRAFT,
      serviceType: PosServiceType.DINE_IN,
      source: PosOrderSource.WAITER,
      tableId: input.tableIds["cm-rn-m3"] ?? null,
      guestCount: 3,
      operatorEmployeeId: input.waiterEmployeeId,
      createdByUserId: input.openerUserId,
      subtotalExclCents: 46552,
      taxCents: 7448,
      totalCents: 54000,
      hasAllergy: true,
      kitchenNote: "Alergia a ajonjolí en mesa 3",
      kdsStatus: KdsStatus.IN_PREP,
    },
  });

  const course1 = await client.orderCourse.upsert({
    where: { uuid: "seed-course-rn-002-1" },
    update: { fired: true },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-course-rn-002-1",
      name: "Entradas",
      index: 1,
      fired: true,
      firedAt: input.now,
    },
  });

  const course2 = await client.orderCourse.upsert({
    where: { uuid: "seed-course-rn-002-2" },
    update: { fired: false },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-course-rn-002-2",
      name: "Fuertes",
      index: 2,
      fired: false,
    },
  });

  const line1 = await client.posOrderLine.upsert({
    where: { uuid: "seed-line-rn-002-1" },
    update: { orderCourseId: course1.id },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-line-rn-002-1",
      menuItemId: tostadasId,
      orderCourseId: course1.id,
      productNameSnapshot: "Tostadas de Atún Sellado",
      qty: 1,
      completedQty: 0,
      unitPriceCents: 24500,
      subtotalExclCents: 21121,
      taxCents: 3379,
      subtotalInclCents: 24500,
      taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 3379 }],
      kitchenNote: "Sin ajonjolí por alergia",
      kdsItemStatus: KdsItemStatus.IN_PREP,
    },
  });

  await client.posOrderLine.upsert({
    where: { uuid: "seed-line-rn-002-2" },
    update: { orderCourseId: course2.id },
    create: {
      organizationId: input.organizationId,
      orderId: order.id,
      uuid: "seed-line-rn-002-2",
      menuItemId: aguachileId,
      orderCourseId: course2.id,
      productNameSnapshot: "Aguachile Verde de Camarón",
      qty: 1,
      completedQty: 0,
      unitPriceCents: 29500,
      subtotalExclCents: 25431,
      taxCents: 4069,
      subtotalInclCents: 29500,
      taxSnapshotJson: [{ code: "IVA_16", rateBps: 1600, amountCents: 4069 }],
      modifiersSnapshotJson: [{ name: "Picante medio" }, { name: "Sin cebolla" }],
      kdsItemStatus: KdsItemStatus.PENDING,
    },
  });

  const prep = await client.prepOrder.upsert({
    where: { uuid: "seed-prep-rn-002-1" },
    update: {},
    create: {
      organizationId: input.organizationId,
      locationId: input.romaId,
      orderId: order.id,
      uuid: "seed-prep-rn-002-1",
      stationName: "Cocina Caliente",
      sentByEmployeeId: input.waiterEmployeeId,
    },
  });

  await client.prepLine.upsert({
    where: { uuid: "seed-prepline-rn-002-1" },
    update: {},
    create: {
      organizationId: input.organizationId,
      prepOrderId: prep.id,
      orderLineId: line1.id,
      uuid: "seed-prepline-rn-002-1",
      productNameSnapshot: "Tostadas de Atún Sellado",
      deltaQty: 1,
      note: "Sin ajonjolí por alergia",
    },
  });

  const existingPrint = await client.printJob.findFirst({
    where: {
      organizationId: input.organizationId,
      orderId: order.id,
      jobType: PrintJobType.KITCHEN_DELTA,
    },
  });
  if (!existingPrint) {
    await client.printJob.create({
      data: {
        organizationId: input.organizationId,
        locationId: input.romaId,
        printerId: input.printerIds["cocina"] ?? null,
        orderId: order.id,
        jobType: PrintJobType.KITCHEN_DELTA,
        status: PrintJobStatus.PENDING,
        payloadText:
          "COMANDA MESA 3 — Entradas: 1x Tostadas de Atún Sellado (SIN AJONJOLÍ)",
      },
    });
  }

  return order.id;
}
