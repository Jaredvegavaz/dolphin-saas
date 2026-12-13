"use server";

import {
  createId,
  StockCountState,
  withTenantTransaction,
} from "@dolphin/db";
import {
  computeAvcoLineCost,
  convertQuantity,
  toDecimal,
  UomConversionError,
} from "@dolphin/domain";
import {
  stockCountSessionActionSchema,
  toDomainItemSpec,
  toDomainUom,
  type StockCountSessionActionInput,
} from "@/schemas/inventory";
import {
  applyStockDelta,
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function postStockCountAction(
  rawInput: StockCountSessionActionInput,
): Promise<InventoryActionResult<{ sessionId: string; adjustMoveCount: number }>> {
  const parsed = stockCountSessionActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sesión inválida" };
  }

  const auth = await authorizeInventoryAction(
    "manage",
    "Solo gerentes o propietarios pueden aprobar y aplicar ajustes de conteo",
  );
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const zones = await ensureBranchInventoryBootstrap(tx, ctx);
      const session = await tx.stockCountSession.findFirst({
        where: { id: parsed.data.sessionId, locationId: ctx.location.id },
        include: {
          lines: {
            include: {
              countUom: true,
              item: {
                include: {
                  stockUom: true,
                  uomAliases: { include: { uom: true } },
                  branchStates: { where: { locationId: ctx.location.id } },
                },
              },
            },
          },
        },
      });

      if (!session) throw new Error("SESSION_NOT_FOUND");
      if (session.state !== StockCountState.REVIEW) throw new Error("NOT_IN_REVIEW");

      const now = new Date();
      let adjustMoveCount = 0;
      let netVarianceCents = 0;

      for (const line of session.lines) {
        if (line.countedQty === null) throw new Error("INCOMPLETE_LINES");

        const branchState = line.item.branchStates[0];
        const domainSpec = toDomainItemSpec({
          id: line.item.id,
          name: line.item.name,
          trackInventory: line.item.trackInventory,
          stockUom: line.item.stockUom,
          aliases: line.item.uomAliases,
          avgUnitCostCents: branchState?.avgUnitCostCents ?? 0,
          avgCostSubCents: branchState?.avgCostSubCents ?? 0,
        });

        const countedInStock = convertQuantity({
          qty: line.countedQty.toString(),
          fromUom: toDomainUom(line.countUom),
          toUom: toDomainUom(line.item.stockUom),
          item: domainSpec,
        }).toDecimalPlaces(4);

        const diff = countedInStock.minus(toDecimal(line.theoreticalQty.toString())).toDecimalPlaces(4);
        const avgUnitCostCents = branchState?.avgUnitCostCents ?? 0;
        const absVarianceCents = computeAvcoLineCost(
          diff.abs(),
          avgUnitCostCents,
          branchState?.avgCostSubCents ?? 0,
        ).totalCostCents;
        const signedVarianceCents = diff.lt(0) ? -absVarianceCents : absVarianceCents;
        netVarianceCents += signedVarianceCents;

        await tx.stockCountLine.update({
          where: { id: line.id },
          data: {
            diffStockQty: diff.toFixed(4),
            varianceCents: signedVarianceCents === 0 ? 0 : signedVarianceCents,
          },
        });

        if (!diff.isZero()) {
          const absQtyStr = diff.abs().toFixed(4);
          const isSurplus = diff.gt(0);

          await tx.stockMove.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              kind: "COUNT_ADJUST",
              state: "DONE",
              itemId: line.itemId,
              srcZoneId: isSurplus ? zones.lossZoneId : line.zoneId,
              destZoneId: isSurplus ? line.zoneId : zones.lossZoneId,
              uomId: line.item.stockUomId,
              requestedQty: absQtyStr,
              doneQty: absQtyStr,
              stockUomDoneQty: absQtyStr,
              unitCostCents: avgUnitCostCents,
              totalValueCents: absVarianceCents,
              originType: "StockCountSession",
              originId: session.id,
              notes: `Ajuste conteo "${session.name}"`,
              doneAt: now,
              createdByUserId: ctx.actorUserId,
            },
          });
          adjustMoveCount += 1;
        }

        await applyStockDelta(tx, {
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          zoneId: line.zoneId,
          itemId: line.itemId,
          deltaStockQty: diff.toFixed(4),
          lastCountedAt: now,
        });
      }

      await tx.stockCountSession.update({
        where: { id: session.id },
        data: {
          state: StockCountState.POSTED,
          postedAt: now,
          approvedByUserId: ctx.actorUserId,
        },
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.stock_count_posted",
        entityType: "StockCountSession",
        entityId: session.id,
        metadata: { name: session.name, adjustMoveCount, netVarianceCents },
      });

      return { sessionId: session.id, adjustMoveCount };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return { ok: false, error: "Hay una línea con unidad de conteo incompatible" };
    }
    if (error instanceof Error) {
      if (error.message === "SESSION_NOT_FOUND") return { ok: false, error: "Conteo no encontrado" };
      if (error.message === "NOT_IN_REVIEW") return { ok: false, error: "Envía el conteo a revisión antes de aplicar ajustes" };
      if (error.message === "INCOMPLETE_LINES") return { ok: false, error: "Todas las líneas deben tener cantidad capturada" };
    }
    return { ok: false, error: "No pudimos aplicar el conteo físico" };
  }
}

export async function cancelStockCountAction(
  rawInput: StockCountSessionActionInput,
): Promise<InventoryActionResult<{ sessionId: string }>> {
  const parsed = stockCountSessionActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sesión inválida" };
  }

  const auth = await authorizeInventoryAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const session = await tx.stockCountSession.findFirst({
        where: { id: parsed.data.sessionId, locationId: ctx.location.id },
        select: { id: true, name: true, state: true },
      });
      if (!session) throw new Error("SESSION_NOT_FOUND");
      if (session.state === StockCountState.POSTED) throw new Error("ALREADY_POSTED");

      await tx.stockCountSession.update({
        where: { id: session.id },
        data: { state: StockCountState.CANCELLED },
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.stock_count_cancelled",
        entityType: "StockCountSession",
        entityId: session.id,
        metadata: { name: session.name },
      });

      return { sessionId: session.id };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "SESSION_NOT_FOUND") return { ok: false, error: "Conteo no encontrado" };
      if (error.message === "ALREADY_POSTED") return { ok: false, error: "No se puede cancelar un conteo ya aplicado" };
    }
    return { ok: false, error: "No pudimos cancelar el conteo" };
  }
}
