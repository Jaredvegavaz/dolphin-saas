"use server";

import {
  createId,
  StockCountState,
  StorageZoneUsage,
  withTenantTransaction,
} from "@dolphin/db";
import {
  computeAvcoLineCost,
  convertQuantity,
  toDecimal,
  UomConversionError,
} from "@dolphin/domain";
import { resolveRequiredActorUserId } from "@/lib/session";
import {
  openStockCountSchema,
  saveStockCountLinesSchema,
  stockCountSessionActionSchema,
  toDomainItemSpec,
  toDomainUom,
  type OpenStockCountInput,
  type SaveStockCountLinesInput,
  type StockCountSessionActionInput,
} from "@/schemas/inventory";
import {
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export async function openStockCountAction(
  rawInput: OpenStockCountInput,
): Promise<InventoryActionResult<{ sessionId: string; lineCount: number }>> {
  const parsed = openStockCountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos del conteo" };
  }

  const auth = await authorizeInventoryAction("operate", "No tienes permisos para abrir conteos físicos");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const zones = await ensureBranchInventoryBootstrap(tx, ctx);
      if (data.zoneId) {
        const targetZone = await tx.storageZone.findFirst({
          where: { id: data.zoneId, locationId: ctx.location.id, usage: StorageZoneUsage.INTERNAL, isActive: true },
          select: { id: true },
        });
        if (!targetZone) throw new Error("ZONE_NOT_FOUND");
      }

      const [items, balances] = await Promise.all([
        tx.inventoryItem.findMany({
          where: { isActive: true, trackInventory: true },
          orderBy: { name: "asc" },
          select: { id: true, stockUomId: true },
        }),
        tx.stockBalance.findMany({
          where: {
            locationId: ctx.location.id,
            ...(data.zoneId ? { zoneId: data.zoneId } : {}),
            zone: { usage: StorageZoneUsage.INTERNAL, isActive: true },
          },
          select: { itemId: true, zoneId: true, quantity: true },
        }),
      ]);
      if (items.length === 0) throw new Error("NO_ITEMS");

      const balanceMap = new Map<string, Array<{ zoneId: string; qty: string }>>();
      for (const bal of balances) {
        const list = balanceMap.get(bal.itemId) ?? [];
        list.push({ zoneId: bal.zoneId, qty: bal.quantity.toString() });
        balanceMap.set(bal.itemId, list);
      }

      const linesToCreate: Array<{ itemId: string; zoneId: string; theoreticalQty: string; countUomId: string }> = [];
      for (const item of items) {
        const itemBalances = balanceMap.get(item.id) ?? [];
        if (data.zoneId) {
          const matched = itemBalances.find((b) => b.zoneId === data.zoneId);
          linesToCreate.push({
            itemId: item.id,
            zoneId: data.zoneId,
            theoreticalQty: matched ? toDecimal(matched.qty).toFixed(4) : "0.0000",
            countUomId: item.stockUomId,
          });
        } else if (itemBalances.length > 0) {
          for (const bal of itemBalances) {
            linesToCreate.push({
              itemId: item.id,
              zoneId: bal.zoneId,
              theoreticalQty: toDecimal(bal.qty).toFixed(4),
              countUomId: item.stockUomId,
            });
          }
        } else {
          linesToCreate.push({
            itemId: item.id,
            zoneId: zones.defaultInternalZoneId,
            theoreticalQty: "0.0000",
            countUomId: item.stockUomId,
          });
        }
      }

      const sessionId = createId();
      await tx.stockCountSession.create({
        data: {
          id: sessionId,
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          zoneId: data.zoneId,
          name: data.name,
          state: StockCountState.COUNTING,
          blindMode: data.blindMode,
          snapshotAt: new Date(),
          createdByUserId: await resolveRequiredActorUserId(tx, ctx),
        },
      });
      await tx.stockCountLine.createMany({
        data: linesToCreate.map((line) => ({
          id: createId(),
          organizationId: ctx.organization.id,
          sessionId,
          itemId: line.itemId,
          zoneId: line.zoneId,
          theoreticalQty: line.theoreticalQty,
          countedQty: null,
          countUomId: line.countUomId,
          diffStockQty: "0.0000",
          varianceCents: 0,
        })),
      });

      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.stock_count_opened",
        entityType: "StockCountSession",
        entityId: sessionId,
        metadata: { name: data.name, zoneId: data.zoneId, blindMode: data.blindMode, lineCount: linesToCreate.length },
      });

      return { sessionId, lineCount: linesToCreate.length };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ZONE_NOT_FOUND") return { ok: false, error: "La zona seleccionada no existe en esta sucursal" };
      if (error.message === "NO_ITEMS") return { ok: false, error: "Registra al menos un insumo antes de abrir un conteo físico" };
    }
    return { ok: false, error: "No pudimos iniciar el conteo físico" };
  }
}

export async function saveStockCountLinesAction(
  rawInput: SaveStockCountLinesInput,
): Promise<InventoryActionResult<{ updatedCount: number }>> {
  const parsed = saveStockCountLinesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos del conteo inválidos" };
  }

  const auth = await authorizeInventoryAction("operate");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const session = await tx.stockCountSession.findFirst({
        where: { id: data.sessionId, locationId: ctx.location.id },
        select: { id: true, state: true },
      });
      if (!session) throw new Error("SESSION_NOT_FOUND");
      if (session.state === StockCountState.POSTED || session.state === StockCountState.CANCELLED) {
        throw new Error("SESSION_LOCKED");
      }

      const [lines, uoms] = await Promise.all([
        tx.stockCountLine.findMany({
          where: { sessionId: session.id, id: { in: data.lines.map((l) => l.lineId) } },
          include: {
            item: {
              include: {
                stockUom: true,
                uomAliases: { include: { uom: true } },
                branchStates: { where: { locationId: ctx.location.id } },
              },
            },
          },
        }),
        tx.unitOfMeasure.findMany({ where: { isActive: true } }),
      ]);

      const lineById = new Map(lines.map((l) => [l.id, l]));
      const uomById = new Map(uoms.map((u) => [u.id, u]));
      let updatedCount = 0;

      for (const entry of data.lines) {
        const line = lineById.get(entry.lineId);
        if (!line) continue;
        const countUom = uomById.get(entry.countUomId);
        if (!countUom) throw new Error("INVALID_UOM");

        if (entry.countedQty === null) {
          await tx.stockCountLine.update({
            where: { id: line.id },
            data: { countedQty: null, countUomId: countUom.id, diffStockQty: "0.0000", varianceCents: 0 },
          });
          updatedCount += 1;
          continue;
        }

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
          qty: entry.countedQty,
          fromUom: toDomainUom(countUom),
          toUom: toDomainUom(line.item.stockUom),
          item: domainSpec,
        }).toDecimalPlaces(4);

        const diff = countedInStock.minus(toDecimal(line.theoreticalQty.toString())).toDecimalPlaces(4);
        const absCost = computeAvcoLineCost(
          diff.abs(),
          branchState?.avgUnitCostCents ?? 0,
          branchState?.avgCostSubCents ?? 0,
        ).totalCostCents;
        const signedVarianceCents = diff.lt(0) ? -absCost : absCost;

        await tx.stockCountLine.update({
          where: { id: line.id },
          data: {
            countedQty: entry.countedQty,
            countUomId: countUom.id,
            diffStockQty: diff.toFixed(4),
            varianceCents: signedVarianceCents === 0 ? 0 : signedVarianceCents,
          },
        });
        updatedCount += 1;
      }

      return { updatedCount };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return { ok: false, error: "Una unidad de conteo requiere alias de conversión para ese insumo" };
    }
    if (error instanceof Error) {
      if (error.message === "SESSION_NOT_FOUND") return { ok: false, error: "Conteo no encontrado" };
      if (error.message === "SESSION_LOCKED") return { ok: false, error: "Este conteo ya fue cerrado" };
      if (error.message === "INVALID_UOM") return { ok: false, error: "Unidad de medida inválida" };
    }
    return { ok: false, error: "No pudimos guardar las cantidades contadas" };
  }
}

export async function submitStockCountReviewAction(
  rawInput: StockCountSessionActionInput,
): Promise<InventoryActionResult<{ sessionId: string }>> {
  const parsed = stockCountSessionActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sesión inválida" };
  }

  const auth = await authorizeInventoryAction("operate");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const session = await tx.stockCountSession.findFirst({
        where: { id: parsed.data.sessionId, locationId: ctx.location.id },
        include: { lines: { select: { id: true, countedQty: true } } },
      });
      if (!session) throw new Error("SESSION_NOT_FOUND");
      if (session.state !== StockCountState.DRAFT && session.state !== StockCountState.COUNTING) {
        throw new Error("INVALID_STATE");
      }
      const missing = session.lines.filter((l) => l.countedQty === null);
      if (missing.length > 0) throw new Error(`MISSING_LINES:${missing.length}`);

      await tx.stockCountSession.update({
        where: { id: session.id },
        data: { state: StockCountState.REVIEW },
      });
      await writeInventoryAuditLog(tx, ctx, {
        action: "inventory.stock_count_submitted_review",
        entityType: "StockCountSession",
        entityId: session.id,
        metadata: { name: session.name, lineCount: session.lines.length },
      });
      return { sessionId: session.id };
    });

    revalidateInventoryPaths();
    return { ok: true, data: res };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "SESSION_NOT_FOUND") return { ok: false, error: "Conteo no encontrado" };
      if (error.message === "INVALID_STATE") return { ok: false, error: "El conteo no está en captura" };
      if (error.message.startsWith("MISSING_LINES:")) {
        return {
          ok: false,
          error: `Faltan ${error.message.split(":")[1]} insumos por capturar antes de enviar a revisión`,
        };
      }
    }
    return { ok: false, error: "No pudimos enviar el conteo a revisión" };
  }
}
