import {
  CashMovementType,
  PosSessionState,
  type PrismaClient,
} from "@prisma/client";
import { seedDraftOrder, seedPaidOrder } from "./orders-samples";

export interface OrdersSeedOutput {
  sessionIds: Record<string, string>;
  orderIds: Record<string, string>;
}

export async function seedSampleOrders(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
  userIds: Record<string, string>,
  employeeIds: Record<string, string>,
  terminalIds: Record<string, string>,
  tableIds: Record<string, string>,
  menuItemIds: Record<string, string>,
  paymentMethodIds: Record<string, string>,
  printerIds: Record<string, string>,
): Promise<OrdersSeedOutput> {
  const romaId = locationIds["roma-norte"];
  const romaTerminalId = terminalIds["roma-norte"];
  const openerUserId = userIds["carlos@casamarea.mx"];
  const cashierEmployeeId = employeeIds["CM-CSH-01"];
  const waiterEmployeeId = employeeIds["CM-WTR-01"];
  const cashMethodId = paymentMethodIds["roma-norte:cash"];

  if (
    !romaId ||
    !romaTerminalId ||
    !openerUserId ||
    !cashierEmployeeId ||
    !waiterEmployeeId ||
    !cashMethodId
  ) {
    throw new Error("Missing core references for sample POS session/orders");
  }

  const session = await client.posSession.upsert({
    where: {
      organizationId_code: { organizationId, code: "POS/2026/001" },
    },
    update: {
      locationId: romaId,
      terminalConfigId: romaTerminalId,
      openedByUserId: openerUserId,
      currentOperatorEmployeeId: cashierEmployeeId,
      state: PosSessionState.OPENED,
      openingCashCents: 250000,
      expectedCashCents: 304000,
      openingNotes: "Fondo inicial verificado por gerente",
    },
    create: {
      organizationId,
      locationId: romaId,
      terminalConfigId: romaTerminalId,
      code: "POS/2026/001",
      openedByUserId: openerUserId,
      currentOperatorEmployeeId: cashierEmployeeId,
      state: PosSessionState.OPENED,
      openingCashCents: 250000,
      expectedCashCents: 304000,
      openingNotes: "Fondo inicial verificado por gerente",
    },
  });

  const existingMovement = await client.cashMovement.findFirst({
    where: {
      organizationId,
      sessionId: session.id,
      reason: "Compra de hielo en bolsa",
    },
  });
  if (!existingMovement) {
    await client.cashMovement.create({
      data: {
        organizationId,
        locationId: romaId,
        sessionId: session.id,
        employeeId: cashierEmployeeId,
        createdByUserId: openerUserId,
        type: CashMovementType.CASH_OUT,
        amountCents: -15000,
        reason: "Compra de hielo en bolsa",
      },
    });
  }

  const sampleInput = {
    organizationId,
    romaId,
    romaTerminalId,
    sessionId: session.id,
    openerUserId,
    cashierEmployeeId,
    waiterEmployeeId,
    cashMethodId,
    tableIds,
    menuItemIds,
    printerIds,
    now: new Date(),
  };

  const paidOrderId = await seedPaidOrder(client, sampleInput);
  const draftOrderId = await seedDraftOrder(client, sampleInput);

  return {
    sessionIds: { "POS/2026/001": session.id },
    orderIds: {
      "RN-2026-0001": paidOrderId,
      "RN-2026-0002": draftOrderId,
    },
  };
}
