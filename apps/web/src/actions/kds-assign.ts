"use server";

import { withTenantTransaction } from "@dolphin/db";
import type { KdsActionResult } from "@/components/cocina/types";
import { dishEventAuthor, recordDishEvents, resolveCookId } from "@/lib/dish-events";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import { kdsAssignDishSchema, type KdsAssignDishInput } from "@/schemas/kds";
import { emitKdsRealtime, revalidateKdsPaths } from "./kds-helpers";
import { canAssignDishes } from "./kds-queries";
import { loadKdsTicketDto } from "./kds-serializer";
import { loadHeldDishes } from "./kds-taken-dishes";

/** A manager gives a dish to the cook they choose. */
export async function kdsAssignDishAction(rawInput: KdsAssignDishInput): Promise<KdsActionResult> {
  const parsed = kdsAssignDishSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }
  const ctx = await requireTenantContext();
  if (!canAssignDishes(ctx)) {
    return { ok: false, error: "Solo un gerente puede pasar platillos a otra persona" };
  }
  const { orderId, lineId, employeeId, stationId } = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: orderId, locationId: ctx.location.id, state: { not: "CANCELLED" } },
        select: { id: true },
      });
      if (!order) return { error: "Pedido no encontrado" };
      const cookId = await resolveCookId(tx, ctx.location.id, employeeId);
      if (!cookId) return { error: "Esa persona ya no trabaja aquí" };
      const dishes = await loadHeldDishes(tx, ctx.location.id, order.id, stationId);
      const dish = dishes.find((candidate) => candidate.id === lineId && candidate.hasHolder);
      if (!dish) return { error: "Platillo no encontrado en el pedido" };
      if (dish.isDone) return { error: "Ese platillo ya está listo" };

      if (dish.takenById !== cookId) {
        await tx.posOrderLine.update({
          where: { id: dish.id },
          data: { takenByEmployeeId: cookId },
        });
        await recordDishEvents(
          tx,
          dishEventAuthor(ctx),
          "ASSIGNED",
          [{ orderLineId: dish.id, qty: dish.qty }],
          { stationId },
        );
        await emitKdsRealtime(tx, ctx, ["kds"], "kds.item_progress", order.id, {
          orderId: order.id,
        });
      }
      const ticket = await loadKdsTicketDto(tx, ctx, order.id);
      return ticket ? { ticket } : { error: "No pudimos cargar el pedido" };
    });

    if (!res.ticket) return { ok: false, error: res.error ?? "Pedido no encontrado" };
    revalidateKdsPaths();
    return { ok: true, data: { ticket: res.ticket } };
  } catch {
    return { ok: false, error: "No pudimos pasar el platillo" };
  }
}
