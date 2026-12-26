"use server";

import { revalidatePath } from "next/cache";
import {
  assertMemberPermission,
  createId,
  getTenantDb,
  hasMemberPermission,
  PermissionDeniedError,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import type {
  AdminStorefrontConfigDto,
  AdminStorefrontWorkspaceBootstrapDto,
  StorefrontActionResult,
} from "@/components/storefront/types";
import {
  generateDeliveryWebhookSecret,
  maskWebhookSecret,
} from "@/lib/storefront/tokens";
import { canSeeBackOffice } from "@/lib/back-office-access";
import { requireTenantContext } from "@/lib/session";
import {
  storefrontConfigUpdateSchema,
  type StorefrontConfigUpdateInput,
} from "@/schemas/storefront";

function buildDefaultSlug(orgSlug: string, locationSlug: string): string {
  const raw = `${orgSlug}-${locationSlug}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return raw.slice(0, 72) || "mi-restaurante";
}

export async function getAdminStorefrontWorkspaceBootstrap(): Promise<AdminStorefrontWorkspaceBootstrapDto> {
  // Exposed as a server action by the file's "use server": never trust a
  // caller-supplied context. Re-derive it from the signed session so one
  // restaurant cannot read another's data by forging the argument.
  const ctx = await requireTenantContext();
  if (!canSeeBackOffice(ctx)) throw new Error("FORBIDDEN: back office role required");
  const db = getTenantDb(ctx.tenantCtx);
  const canManage = hasMemberPermission(ctx.memberRole, "canManageCatalog");

  const [storefrontRaw, zonesRaw, tablesRaw] = await Promise.all([
    db.storefrontConfig.findFirst({
      where: { locationId: ctx.location.id },
    }),
    db.deliveryZone.findMany({
      where: { locationId: ctx.location.id },
      orderBy: [{ isActive: "desc" }, { feeCents: "asc" }, { name: "asc" }],
    }),
    db.restaurantTable.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: [{ floor: { sequence: "asc" } }, { tableNumber: "asc" }],
      select: {
        id: true,
        name: true,
        tableNumber: true,
        seats: true,
        qrIdentifier: true,
        floor: { select: { name: true } },
      },
    }),
  ]);

  const fallbackSlug = buildDefaultSlug(ctx.organization.slug, ctx.location.slug);
  const storefront: AdminStorefrontConfigDto = storefrontRaw
    ? {
        id: storefrontRaw.id,
        slug: storefrontRaw.slug,
        isPublished: storefrontRaw.isPublished,
        tagline: storefrontRaw.tagline,
        pickupEnabled: storefrontRaw.pickupEnabled,
        deliveryEnabled: storefrontRaw.deliveryEnabled,
        qrSelfOrderEnabled: storefrontRaw.qrSelfOrderEnabled,
        prepTimeMinutesDefault: storefrontRaw.prepTimeMinutesDefault,
        hasWebhookSecret: Boolean(storefrontRaw.deliveryWebhookSecret),
        webhookSecretMasked: maskWebhookSecret(
          storefrontRaw.deliveryWebhookSecret,
        ),
        deliveryWebhookSecret: canManage
          ? storefrontRaw.deliveryWebhookSecret
          : null,
      }
    : {
        id: null,
        slug: fallbackSlug,
        isPublished: false,
        tagline: null,
        pickupEnabled: true,
        deliveryEnabled: false,
        qrSelfOrderEnabled: true,
        prepTimeMinutesDefault: 25,
        hasWebhookSecret: false,
        webhookSecretMasked: null,
        deliveryWebhookSecret: null,
      };

  return {
    organization: {
      id: ctx.organization.id,
      name: ctx.organization.name,
      slug: ctx.organization.slug,
      currencyCode: ctx.organization.currencyCode,
      timezone: ctx.organization.timezone,
      rfc: ctx.organization.rfc,
      legalName: ctx.organization.legalName,
    },
    activeLocation: {
      id: ctx.location.id,
      name: ctx.location.name,
      slug: ctx.location.slug,
      postalCode: ctx.location.postalCode,
      address: ctx.location.address,
      phone: ctx.location.phone,
      taxZone: ctx.location.taxZone,
      isOpen: ctx.location.isOpen,
    },
    locations: ctx.locations.map((loc) => ({
      id: loc.id,
      name: loc.name,
      postalCode: loc.postalCode,
      address: loc.address,
      taxZone: loc.taxZone,
      isOpen: loc.isOpen,
    })),
    canManageStorefront: canManage,
    storefront,
    deliveryZones: zonesRaw.map((z) => ({
      id: z.id,
      name: z.name,
      postalCodes: z.postalCodes,
      feeCents: z.feeCents,
      freeDeliveryOverCents: z.freeDeliveryOverCents,
      minOrderCents: z.minOrderCents,
      estimatedMinutes: z.estimatedMinutes,
      isActive: z.isActive,
    })),
    tables: tablesRaw.map((t) => ({
      id: t.id,
      name: t.name,
      tableNumber: t.tableNumber,
      seats: t.seats,
      floorName: t.floor.name,
      qrIdentifier: t.qrIdentifier,
    })),
  };
}

export async function upsertStorefrontConfigAction(
  rawInput: StorefrontConfigUpdateInput,
): Promise<StorefrontActionResult<{ storefront: AdminStorefrontConfigDto }>> {
  const parsed = storefrontConfigUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Configuración inválida",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para modificar la tienda en línea",
      };
    }
    throw err;
  }

  try {
    const slugOwner = await prisma.storefrontConfig.findUnique({
      where: { slug: parsed.data.slug },
      select: { locationId: true },
    });
    if (slugOwner && slugOwner.locationId !== ctx.location.id) {
      return {
        ok: false,
        error: `El identificador "/r/${parsed.data.slug}" ya está en uso por otra sucursal`,
      };
    }

    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.storefrontConfig.findFirst({
        where: { locationId: ctx.location.id },
      });

      const saved = existing
        ? await tx.storefrontConfig.update({
            where: { id: existing.id },
            data: {
              slug: parsed.data.slug,
              isPublished: parsed.data.isPublished,
              tagline: parsed.data.tagline?.trim() || null,
              pickupEnabled: parsed.data.pickupEnabled,
              deliveryEnabled: parsed.data.deliveryEnabled,
              qrSelfOrderEnabled: parsed.data.qrSelfOrderEnabled,
              prepTimeMinutesDefault: parsed.data.prepTimeMinutesDefault,
              ...(existing.deliveryWebhookSecret
                ? {}
                : { deliveryWebhookSecret: generateDeliveryWebhookSecret() }),
            },
          })
        : await tx.storefrontConfig.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: ctx.location.id,
              slug: parsed.data.slug,
              isPublished: parsed.data.isPublished,
              tagline: parsed.data.tagline?.trim() || null,
              pickupEnabled: parsed.data.pickupEnabled,
              deliveryEnabled: parsed.data.deliveryEnabled,
              qrSelfOrderEnabled: parsed.data.qrSelfOrderEnabled,
              prepTimeMinutesDefault: parsed.data.prepTimeMinutesDefault,
              deliveryWebhookSecret: generateDeliveryWebhookSecret(),
            },
          });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "storefront.config_updated",
          entityType: "StorefrontConfig",
          entityId: saved.id,
          metadata: {
            slug: saved.slug,
            isPublished: saved.isPublished,
            pickupEnabled: saved.pickupEnabled,
            deliveryEnabled: saved.deliveryEnabled,
            qrSelfOrderEnabled: saved.qrSelfOrderEnabled,
          },
        },
      });

      return saved;
    });

    revalidatePath("/app/configuracion");
    revalidatePath(`/r/${updated.slug}`);

    return {
      ok: true,
      data: {
        storefront: {
          id: updated.id,
          slug: updated.slug,
          isPublished: updated.isPublished,
          tagline: updated.tagline,
          pickupEnabled: updated.pickupEnabled,
          deliveryEnabled: updated.deliveryEnabled,
          qrSelfOrderEnabled: updated.qrSelfOrderEnabled,
          prepTimeMinutesDefault: updated.prepTimeMinutesDefault,
          hasWebhookSecret: Boolean(updated.deliveryWebhookSecret),
          webhookSecretMasked: maskWebhookSecret(updated.deliveryWebhookSecret),
          deliveryWebhookSecret: updated.deliveryWebhookSecret,
        },
      },
    };
  } catch {
    return { ok: false, error: "No pudimos guardar la configuración de tienda" };
  }
}

export async function rotateDeliveryWebhookSecretAction(): Promise<
  StorefrontActionResult<{
    deliveryWebhookSecret: string;
    webhookSecretMasked: string | null;
  }>
> {
  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para rotar secretos de integración",
      };
    }
    throw err;
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.storefrontConfig.findFirst({
        where: { locationId: ctx.location.id },
        select: { id: true },
      });
      if (!existing) {
        return {
          error: "Guarda la configuración de la tienda antes de rotar el secreto" as const,
        };
      }

      const nextSecret = generateDeliveryWebhookSecret();
      await tx.storefrontConfig.update({
        where: { id: existing.id },
        data: { deliveryWebhookSecret: nextSecret },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "storefront.webhook_secret_rotated",
          entityType: "StorefrontConfig",
          entityId: existing.id,
          metadata: { rotatedAtIso: new Date().toISOString() },
        },
      });

      return {
        deliveryWebhookSecret: nextSecret,
        webhookSecretMasked: maskWebhookSecret(nextSecret),
      };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }
    revalidatePath("/app/configuracion");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos rotar el secreto HMAC" };
  }
}
