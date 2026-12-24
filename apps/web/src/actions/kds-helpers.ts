import { revalidatePath } from "next/cache";
import {
  createId,
  KdsEventType,
  PermissionDeniedError,
  type Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import { hasMedicalAllergy } from "@dolphin/domain";
import type { TenantSessionContext } from "@/lib/session";
import { assertCanOperateKds } from "./kds-queries";

export async function emitKdsRealtime(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  channels: readonly string[],
  eventType: string,
  entityId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const sanitized = JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonValue;
  for (const channel of channels) {
    await tx.realtimeEvent.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        channel,
        eventType,
        entityId,
        payloadJson: sanitized,
      },
    });
  }
}

export async function appendKdsEvent(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  input: {
    orderId: string;
    orderLineId?: string | null;
    eventType: KdsEventType;
    stationId?: string;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  const payloadJson = input.payload
    ? (JSON.parse(JSON.stringify(input.payload)) as Prisma.InputJsonValue)
    : undefined;
  const station = input.stationId
    ? await tx.kitchenStation.findFirst({
        where: { id: input.stationId, locationId: ctx.location.id },
        select: { name: true },
      })
    : null;
  await tx.orderKdsEvent.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      orderId: input.orderId,
      orderLineId: input.orderLineId ?? null,
      eventType: input.eventType,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      actorUserId: ctx.actorUserId,
      stationName: station?.name ?? null,
      ...(payloadJson !== undefined ? { payloadJson } : {}),
    },
  });
}

export function checkKdsPermission(ctx: TenantSessionContext): string | null {
  try {
    assertCanOperateKds(ctx);
    return null;
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return "No tienes permisos de cocina para realizar esta acción";
    }
    throw err;
  }
}

export function revalidateKdsPaths(): void {
  revalidatePath("/cocina");
  revalidatePath("/meseros");
  revalidatePath("/app/pedidos");
}

export function hasEffectiveMedicalAllergy(order: {
  hasAllergy: boolean;
  kitchenNote: string | null;
  customerNote: string | null;
  lines: ReadonlyArray<{
    qty: Prisma.Decimal | number;
    kitchenNote: string | null;
    customerNote: string | null;
    modifiersSnapshotJson: Prisma.JsonValue;
  }>;
}): boolean {
  if (order.hasAllergy) return true;
  if (
    hasMedicalAllergy(order.kitchenNote) ||
    hasMedicalAllergy(order.customerNote)
  ) {
    return true;
  }
  return order.lines.some((line) => {
    if (Number(line.qty) <= 0) return false;
    if (
      hasMedicalAllergy(line.kitchenNote) ||
      hasMedicalAllergy(line.customerNote)
    ) {
      return true;
    }
    if (Array.isArray(line.modifiersSnapshotJson)) {
      return line.modifiersSnapshotJson.some((mod) => {
        if (!mod || typeof mod !== "object" || Array.isArray(mod)) return false;
        const name = (mod as Record<string, unknown>).name;
        return typeof name === "string" && hasMedicalAllergy(name);
      });
    }
    return false;
  });
}
