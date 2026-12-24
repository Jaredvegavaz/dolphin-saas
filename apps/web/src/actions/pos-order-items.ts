"use server";

import { revalidatePath } from "next/cache";
import {
  createId,
  PermissionDeniedError,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import {
  formatServiceHour,
  getLocalHourFloat,
  isWithinServiceHours,
  validateModifierSelections,
  type ModifierGroupRule,
} from "@dolphin/domain";
import type { PosActionResult, PosOrderDetailDto } from "@/components/pos/types";
import { lockOrder } from "@/lib/order-locks";
import { requireTenantContext } from "@/lib/session";
import {
  addOrderItemSchema,
  updateOrderLineSchema,
  type AddOrderItemInput,
  type UpdateOrderLineInput,
} from "@/schemas/pos";
import { insertComboOrderLines } from "./pos-combo-helper";
import { assertEffectivePosPermission } from "./pos-engine";
import { loadOrderDetailDto } from "./pos-order-serializer";
import {
  recalculateOrderTotals,
  resolveItemUnitPriceCents,
  resolvePricelistContext,
} from "./pos-pricing-engine";

function revalidateOrderPaths(tableId?: string | null): void {
  revalidatePath("/app/mesas");
  revalidatePath("/app/pedidos");
  revalidatePath("/pos");
  if (tableId) revalidatePath(`/app/mesas/${tableId}`);
}

export async function addOrderItemAction(
  rawInput: AddOrderItemInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = addOrderItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Artículo inválido" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
    if (parsed.data.discountBps > 0) {
      assertEffectivePosPermission(ctx, "canVoidOrDiscount");
    }
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error:
          parsed.data.discountBps > 0
            ? "Se requiere permiso de descuento/gerente para aplicar descuentos"
            : "No tienes permisos para agregar artículos",
      };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const now = new Date();
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        include: { courses: { orderBy: [{ index: "asc" }, { createdAt: "asc" }] } },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const menuItem = await tx.menuItem.findFirst({
        where: {
          id: parsed.data.menuItemId,
          isActive: true,
          availableInPos: true,
          OR: [{ locationId: null }, { locationId: ctx.location.id }],
        },
        include: {
          category: { include: { defaultCourseTemplate: true } },
          variants: { where: { isActive: true } },
          modifierGroups: {
            orderBy: { sequence: "asc" },
            include: {
              modifierGroup: {
                include: {
                  options: { where: { isActive: true }, orderBy: { sequence: "asc" } },
                },
              },
            },
          },
          comboGroups: {
            orderBy: { sequence: "asc" },
            include: {
              items: {
                include: {
                  item: {
                    include: {
                      modifierGroups: {
                        include: {
                          modifierGroup: {
                            include: { options: { where: { isActive: true } } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!menuItem) return { error: "Platillo no disponible en esta sucursal" as const };

      const activeSnoozes = await tx.itemSnooze.findMany({
        where: {
          locationId: ctx.location.id,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        select: { menuItemId: true },
      });
      const snoozedSet = new Set(activeSnoozes.map((s) => s.menuItemId));
      if (snoozedSet.has(menuItem.id)) {
        return { error: `"${menuItem.name}" está agotado temporalmente en esta sucursal` as const };
      }

      if (menuItem.category) {
        const hour = getLocalHourFloat(ctx.location.timezone, now);
        const { availableFromHour: from, availableUntilHour: until } = menuItem.category;
        if (!isWithinServiceHours(from, until, hour)) {
          return {
            error: `"${menuItem.category.name}" se vende de ${formatServiceHour(from)} a ${formatServiceHour(until)}; ahorita no está disponible` as const,
          };
        }
      }

      let targetCourseId = parsed.data.orderCourseId ?? null;
      if (!targetCourseId && order.courses.length > 0) {
        const defaultCourseName = menuItem.category?.defaultCourseTemplate?.name;
        const matchedCourse = defaultCourseName
          ? order.courses.find(
              (c) => c.name.toLowerCase() === defaultCourseName.toLowerCase(),
            )
          : undefined;
        targetCourseId = (matchedCourse ?? order.courses[0])?.id ?? null;
      }

      const plCtx = await resolvePricelistContext(tx, ctx, order.pricelistId);

      if (menuItem.itemType === "COMBO" && menuItem.comboGroups.length > 0) {
        const comboParentPrice = resolveItemUnitPriceCents({
          ...plCtx,
          menuItemId: menuItem.id,
          categoryId: menuItem.categoryId,
          basePriceCents: menuItem.basePriceCents,
          qty: parsed.data.qty,
        });
        const comboRes = await insertComboOrderLines(tx, ctx, {
          orderId: order.id,
          menuItem,
          comboParentPriceCents: comboParentPrice,
          targetCourseId,
          input: parsed.data,
          snoozedSet,
        });
        if (!comboRes.ok) return { error: comboRes.error };
      } else {
        const variant = parsed.data.variantId
          ? menuItem.variants.find((v) => v.id === parsed.data.variantId)
          : undefined;
        if (menuItem.variants.length > 0 && !variant) {
          return { error: `Selecciona una variante para "${menuItem.name}"` as const };
        }

        const modRules: ModifierGroupRule[] = menuItem.modifierGroups.map((l) => ({
          id: l.modifierGroup.id,
          name: l.modifierGroup.name,
          selectionType: l.modifierGroup.selectionType,
          minSelection: l.modifierGroup.minSelect,
          maxSelection: l.modifierGroup.maxSelect,
          isRequired: l.modifierGroup.isRequired,
          options: l.modifierGroup.options.map((o) => ({
            id: o.id,
            name: o.name,
            priceExtraCents: o.priceExtraCents,
            isAvailable: o.isActive,
            excludedOptionIds: o.excludedOptionIds,
          })),
        }));

        const modResult = validateModifierSelections(modRules, parsed.data.selectedModifiers);
        if (!modResult.isValid) {
          return { error: modResult.errors[0] ?? "Opciones inválidas" as const };
        }

        const basePrice = variant ? variant.priceCents : menuItem.basePriceCents;
        const resolvedUnitPrice = resolveItemUnitPriceCents({
          ...plCtx,
          menuItemId: menuItem.id,
          variantId: variant?.id ?? null,
          categoryId: menuItem.categoryId,
          basePriceCents: basePrice,
          qty: parsed.data.qty,
        });

        await tx.posOrderLine.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            orderId: order.id,
            uuid: parsed.data.clientUuid ?? createId(),
            menuItemId: menuItem.id,
            variantId: variant?.id ?? null,
            orderCourseId: targetCourseId,
            productNameSnapshot: variant ? `${menuItem.name} · ${variant.name}` : menuItem.name,
            qty: parsed.data.qty,
            unitPriceCents: resolvedUnitPrice,
            modifierExtraCents: modResult.totalExtraCents,
            discountBps: parsed.data.discountBps,
            subtotalExclCents: 0,
            taxCents: 0,
            subtotalInclCents: 0,
            taxSnapshotJson: [],
            modifiersSnapshotJson:
              modResult.validatedModifiers.length > 0
                ? (modResult.validatedModifiers as unknown as Prisma.InputJsonValue)
                : Prisma.JsonNull,
            kitchenNote: parsed.data.kitchenNote ?? null,
            customerNote: parsed.data.customerNote ?? null,
          },
        });
      }

      await recalculateOrderTotals(tx, ctx, order.id);
      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos recargar el pedido" as const };
      return { order: dto };
    });

    if (!res.order) return { ok: false, error: res.error ?? "No pudimos agregar el platillo" };

    revalidateOrderPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos agregar el platillo al pedido" };
  }
}

export async function updateOrderLineAction(
  rawInput: UpdateOrderLineInput,
): Promise<PosActionResult<{ order: PosOrderDetailDto }>> {
  const parsed = updateOrderLineSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Actualización inválida" };
  }

  const ctx = await requireTenantContext();
  try {
    assertEffectivePosPermission(ctx, "canTakeOrders");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permisos para modificar pedidos" };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await lockOrder(tx, parsed.data.orderId);
      const order = await tx.posOrder.findFirst({
        where: { id: parsed.data.orderId, locationId: ctx.location.id, state: "DRAFT" },
        select: { id: true, tableId: true },
      });
      if (!order) return { error: "Cuenta abierta no encontrada" as const };

      const line = await tx.posOrderLine.findFirst({
        where: { id: parsed.data.lineId, orderId: order.id },
        include: {
          prepLines: { select: { deltaQty: true } },
          comboChildLines: { select: { id: true } },
        },
      });
      if (!line) return { error: "Línea no encontrada en el pedido" as const };

      const sentQty = line.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0);

      if (parsed.data.qty !== undefined && parsed.data.qty < sentQty - 0.0001) {
        try {
          assertEffectivePosPermission(ctx, "canVoidOrDiscount");
        } catch {
          return {
            error: "Se requiere permiso de cajero/gerente para reducir o cancelar platillos ya enviados a cocina" as const,
          };
        }
      }

      if (parsed.data.discountBps !== undefined && parsed.data.discountBps !== line.discountBps) {
        try {
          assertEffectivePosPermission(ctx, "canVoidOrDiscount");
        } catch {
          return { error: "Se requiere permiso de cajero/gerente para modificar descuentos" as const };
        }
      }

      if (parsed.data.qty === 0 && Math.abs(sentQty) < 0.0001) {
        await tx.posOrderLine.delete({ where: { id: line.id } });
      } else {
        const nextQty = parsed.data.qty !== undefined ? parsed.data.qty : Number(line.qty);
        await tx.posOrderLine.update({
          where: { id: line.id },
          data: {
            ...(parsed.data.qty !== undefined ? { qty: nextQty } : {}),
            ...(parsed.data.qty === 0 ? { kdsItemStatus: "CANCELLED" } : {}),
            ...(parsed.data.kitchenNote !== undefined
              ? { kitchenNote: parsed.data.kitchenNote }
              : {}),
            ...(parsed.data.discountBps !== undefined
              ? { discountBps: parsed.data.discountBps }
              : {}),
            ...(parsed.data.orderCourseId !== undefined
              ? { orderCourseId: parsed.data.orderCourseId }
              : {}),
          },
        });

        if (line.comboChildLines.length > 0 && parsed.data.qty !== undefined) {
          await tx.posOrderLine.updateMany({
            where: { comboParentLineId: line.id },
            data: {
              qty: nextQty,
              ...(nextQty === 0 ? { kdsItemStatus: "CANCELLED" } : {}),
            },
          });
        }
      }

      await recalculateOrderTotals(tx, ctx, order.id);
      const dto = await loadOrderDetailDto(tx, ctx, order.id);
      if (!dto) return { error: "No pudimos cargar el pedido" as const };
      return { order: dto };
    });

    if ("error" in res && res.error) return { ok: false, error: res.error };

    revalidateOrderPaths(res.order.tableId);
    return { ok: true, data: { order: res.order } };
  } catch {
    return { ok: false, error: "No pudimos actualizar la línea del pedido" };
  }
}
