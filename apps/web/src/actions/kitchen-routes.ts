import { createId, type TenantTxClient } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";

/** Sends a category or a dish to a kitchen of the current branch; null leaves it without one. */
export async function assignKitchenStation(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  target: { categoryId: string } | { menuItemId: string },
  stationId: string | null,
): Promise<void> {
  const locationId = ctx.location.id;
  if (stationId) {
    const station = await tx.kitchenStation.findFirst({
      where: { id: stationId, locationId },
      select: { id: true },
    });
    if (!station) throw new Error("KITCHEN_NOT_FOUND");
  }
  await tx.kitchenStationRoute.deleteMany({ where: { locationId, ...target } });
  if (!stationId) return;
  await tx.kitchenStationRoute.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId,
      stationId,
      ...target,
    },
  });
}

export function isKitchenNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.message === "KITCHEN_NOT_FOUND";
}

export const KITCHEN_NOT_FOUND_MESSAGE = "Esa cocina ya no existe en esta sucursal";
