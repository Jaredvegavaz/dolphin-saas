"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import { getUomConversionRatio, UomConversionError } from "@dolphin/domain";
import {
  deleteSupplierPriceSchema,
  supplierPriceUpsertSchema,
  supplierUpsertSchema,
  toggleSupplierActiveSchema,
  type DeleteSupplierPriceInput,
  type SupplierPriceUpsertInput,
  type SupplierUpsertInput,
  type ToggleSupplierActiveInput,
} from "@/schemas/purchasing";
import {
  authorizePurchasingAction,
  isPrismaUniqueError,
  type PurchasingActionResult,
  revalidatePurchasingPaths,
  toItemUomContext,
  toUomDefinition,
  writePurchasingAuditLog,
} from "./purchasing-shared";

export async function upsertSupplierAction(
  rawInput: SupplierUpsertInput,
): Promise<PurchasingActionResult<{ id: string }>> {
  const parsed = supplierUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos de proveedor inválidos",
    };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  const { id, ...fields } = parsed.data;
  try {
    const saved = await withTenantTransaction(auth.ctx.tenantCtx, async (tx) => {
      if (id) {
        const existing = await tx.supplier.findFirst({
          where: { id },
          select: { id: true },
        });
        if (!existing) {
          throw new Error("SUPPLIER_NOT_FOUND");
        }
        const updated = await tx.supplier.update({
          where: { id },
          data: {
            name: fields.name,
            taxId: fields.taxId,
            email: fields.email,
            phone: fields.phone,
            paymentDays: fields.paymentDays,
            leadDays: fields.leadDays,
            notes: fields.notes,
            isActive: fields.isActive,
          },
          select: { id: true },
        });
        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.supplier.updated",
          entityType: "Supplier",
          entityId: updated.id,
          locationId: null,
          metadata: { name: fields.name },
        });
        return updated;
      }

      const created = await tx.supplier.create({
        data: {
          id: createId(),
          organizationId: auth.ctx.organization.id,
          name: fields.name,
          taxId: fields.taxId,
          email: fields.email,
          phone: fields.phone,
          paymentDays: fields.paymentDays,
          leadDays: fields.leadDays,
          notes: fields.notes,
          isActive: fields.isActive,
        },
        select: { id: true },
      });
      await writePurchasingAuditLog(tx, auth.ctx, {
        action: "purchasing.supplier.created",
        entityType: "Supplier",
        entityId: created.id,
        locationId: null,
        metadata: { name: fields.name },
      });
      return created;
    });

    revalidatePurchasingPaths();
    return { ok: true, data: { id: saved.id } };
  } catch (error) {
    if (error instanceof Error && error.message === "SUPPLIER_NOT_FOUND") {
      return { ok: false, error: "Proveedor no encontrado" };
    }
    if (isPrismaUniqueError(error)) {
      return {
        ok: false,
        error: "Ya existe un proveedor registrado con ese nombre",
      };
    }
    return {
      ok: false,
      error: "No fue posible guardar el proveedor",
    };
  }
}

export async function toggleSupplierActiveAction(
  rawInput: ToggleSupplierActiveInput,
): Promise<PurchasingActionResult<{ id: string; isActive: boolean }>> {
  const parsed = toggleSupplierActiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Solicitud inválida" };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    const updated = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const record = await tx.supplier.update({
          where: { id: parsed.data.id },
          data: { isActive: parsed.data.isActive },
          select: { id: true, isActive: true, name: true },
        });
        await writePurchasingAuditLog(tx, auth.ctx, {
          action: parsed.data.isActive
            ? "purchasing.supplier.reactivated"
            : "purchasing.supplier.deactivated",
          entityType: "Supplier",
          entityId: record.id,
          locationId: null,
          metadata: { name: record.name },
        });
        return record;
      },
    );
    revalidatePurchasingPaths();
    return { ok: true, data: { id: updated.id, isActive: updated.isActive } };
  } catch {
    return { ok: false, error: "Proveedor no encontrado" };
  }
}

export async function upsertSupplierPriceEntryAction(
  rawInput: SupplierPriceUpsertInput,
): Promise<PurchasingActionResult<{ id: string }>> {
  const parsed = supplierPriceUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos de precio inválidos",
    };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  const data = parsed.data;
  try {
    const saved = await withTenantTransaction(
      auth.ctx.tenantCtx,
      async (tx) => {
        const [supplier, item, purchaseUom] = await Promise.all([
          tx.supplier.findFirst({
            where: { id: data.supplierId },
            select: { id: true },
          }),
          tx.inventoryItem.findFirst({
            where: { id: data.itemId },
            include: { stockUom: true, uomAliases: { include: { uom: true } } },
          }),
          tx.unitOfMeasure.findFirst({
            where: { id: data.purchaseUomId, isActive: true },
          }),
        ]);

        if (!supplier) throw new Error("SUPPLIER_NOT_FOUND");
        if (!item) throw new Error("ITEM_NOT_FOUND");
        if (!purchaseUom) throw new Error("UOM_NOT_FOUND");

        if (data.locationId) {
          const location = await tx.location.findFirst({
            where: { id: data.locationId },
            select: { id: true },
          });
          if (!location) throw new Error("LOCATION_NOT_FOUND");
        }

        getUomConversionRatio(
          toUomDefinition(purchaseUom),
          toUomDefinition(item.stockUom),
          toItemUomContext(item.stockUom, item.uomAliases),
        );

        const targetId =
          data.id ??
          (
            await tx.supplierPriceEntry.findFirst({
              where: {
                supplierId: data.supplierId,
                itemId: data.itemId,
                purchaseUomId: data.purchaseUomId,
                locationId: data.locationId ?? null,
              },
              select: { id: true },
            })
          )?.id;

        const record = targetId
          ? await tx.supplierPriceEntry.update({
              where: { id: targetId },
              data: {
                locationId: data.locationId ?? null,
                itemId: data.itemId,
                purchaseUomId: data.purchaseUomId,
                vendorSku: data.vendorSku,
                minQty: data.minQty,
                unitPriceCents: data.unitPriceCents,
                leadDays: data.leadDays,
                priority: data.priority,
              },
              select: { id: true },
            })
          : await tx.supplierPriceEntry.create({
              data: {
                id: createId(),
                organizationId: auth.ctx.organization.id,
                locationId: data.locationId ?? null,
                supplierId: data.supplierId,
                itemId: data.itemId,
                purchaseUomId: data.purchaseUomId,
                vendorSku: data.vendorSku,
                minQty: data.minQty,
                unitPriceCents: data.unitPriceCents,
                leadDays: data.leadDays,
                priority: data.priority,
              },
              select: { id: true },
            });

        await writePurchasingAuditLog(tx, auth.ctx, {
          action: "purchasing.supplier_price.upserted",
          entityType: "SupplierPriceEntry",
          entityId: record.id,
          locationId: data.locationId ?? null,
          metadata: {
            supplierId: data.supplierId,
            itemId: data.itemId,
            unitPriceCents: data.unitPriceCents,
          },
        });
        return record;
      },
    );

    revalidatePurchasingPaths();
    return { ok: true, data: { id: saved.id } };
  } catch (error) {
    if (error instanceof UomConversionError) {
      return {
        ok: false,
        error:
          "La unidad de compra no es convertible a la unidad base del insumo; registra primero la equivalencia entre unidades.",
      };
    }
    if (error instanceof Error) {
      if (error.message === "SUPPLIER_NOT_FOUND") {
        return { ok: false, error: "Proveedor no encontrado" };
      }
      if (error.message === "ITEM_NOT_FOUND") {
        return { ok: false, error: "Insumo no encontrado" };
      }
      if (error.message === "UOM_NOT_FOUND") {
        return { ok: false, error: "Unidad de medida no encontrada" };
      }
      if (error.message === "LOCATION_NOT_FOUND") {
        return { ok: false, error: "Sucursal inválida" };
      }
    }
    return { ok: false, error: "No fue posible guardar el precio de lista" };
  }
}

export async function deleteSupplierPriceEntryAction(
  rawInput: DeleteSupplierPriceInput,
): Promise<PurchasingActionResult<{ id: string }>> {
  const parsed = deleteSupplierPriceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Identificador de precio inválido" };
  }

  const auth = await authorizePurchasingAction("manage");
  if (!auth.ok) return auth;

  try {
    await withTenantTransaction(auth.ctx.tenantCtx, async (tx) => {
      const deleted = await tx.supplierPriceEntry.delete({
        where: { id: parsed.data.id },
        select: { id: true, supplierId: true, itemId: true },
      });
      await writePurchasingAuditLog(tx, auth.ctx, {
        action: "purchasing.supplier_price.deleted",
        entityType: "SupplierPriceEntry",
        entityId: deleted.id,
        locationId: null,
        metadata: { supplierId: deleted.supplierId, itemId: deleted.itemId },
      });
    });

    revalidatePurchasingPaths();
    return { ok: true, data: { id: parsed.data.id } };
  } catch {
    return { ok: false, error: "Registro de precio no encontrado" };
  }
}
