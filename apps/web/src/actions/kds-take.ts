"use server";

import { withTenantTransaction } from "@dolphin/db";
import type { KdsActionResult } from "@/components/cocina/types";
import { dishEventAuthor, recordDishEvents } from "@/lib/dish-events";
import { assignFreeDishes } from "@/lib/kitchen-assignment";
import { loadKitchenRouting } from "@/lib/kitchen-routing";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import { kdsTakeDishesSchema, type KdsTakeDishesInput } from "@/schemas/kds";
import { checkKdsPermission, emitKdsRealtime, revalidateKdsPaths } from "./kds-helpers";
import { loadKdsTicketDto } from "./kds-serializer";
import { loadHeldDishes } from "./kds-taken-dishes";

/** "Yo lo hago": the cook whose PIN is open takes dishes, or gives them back. */
export async function kdsTakeDishesAction(rawInput: KdsTakeDishesInput): Promise<KdsActionResult> {
  const parsed = kdsTakeDishesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido" };
  }
  const ctx = await requireTenantContext();
  const permError = checkKdsPermission(ctx);
  if (permError) return { ok: false, error: permError };
  const cookId = ctx.operator?.employeeId;
  if (!cookId) return { ok: false, error: "Entra con tu PIN para tomar platillos" };
  const { orderId, lineIds, stationId, intent } = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: orderId, locationId: ctx.location.id, state: { not: "CANCELLED" } },
        select: { id: true, kdsStatus: true, prepStartedAt: true },
      });
      if (!order) return { error: "Pedido no encontrado" };

      const dishes = (await loadHeldDishes(tx, ctx.location.id, order.id, stationId)).filter(
        (dish) => lineIds.includes(dish.id) && dish.hasHolder && !dish.isDone,
      );
      const changing = dishes.filter((dish) => {
        if (intent === "RELEASE") return dish.takenById === cookId;
        if (intent === "TAKE_OVER") return dish.takenById !== cookId;
        return dish.takenById === null;
      });
      if (changing.length === 0 && intent === "TAKE") {
        const other = dishes.find((dish) => dish.takenById !== null && dish.takenById !== cookId);
        if (other) return { error: `${other.takenByName ?? "Alguien"} ya lo tomó` };
      }

      if (changing.length > 0) {
        await tx.posOrderLine.updateMany({
          where: { id: { in: changing.map((dish) => dish.id) } },
          data:
            intent === "RELEASE"
              ? { takenByEmployeeId: null }
              : { takenByEmployeeId: cookId, kdsItemStatus: "IN_PREP" },
        });
        await recordDishEvents(
          tx,
          dishEventAuthor(ctx),
          intent === "RELEASE" ? "RELEASED" : "TAKEN",
          changing.map((dish) => ({ orderLineId: dish.id, qty: dish.qty })),
          { stationId },
        );
        if (intent === "RELEASE") {
          await assignFreeDishes(
            tx,
            { organizationId: ctx.organization.id, locationId: ctx.location.id },
            {
              orderId: order.id,
              lineIds: changing.map((dish) => dish.id),
              routing: await loadKitchenRouting(tx, ctx.location.id),
              stationId,
              exceptEmployeeId: cookId,
            },
          );
        }
        if (intent !== "RELEASE" && order.kdsStatus === "PENDING") {
          await tx.posOrder.update({
            where: { id: order.id },
            data: { kdsStatus: "IN_PREP", prepStartedAt: order.prepStartedAt ?? new Date() },
          });
        }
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
    return { ok: false, error: "No pudimos guardar quién hace el platillo" };
  }
}
