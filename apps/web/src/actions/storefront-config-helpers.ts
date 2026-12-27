import {
  createId,
  prisma,
  type StorefrontConfig,
  type TenantTxClient,
} from "@dolphin/db";
import type { AdminStorefrontConfigDto } from "@/components/storefront/types";
import type { TenantSessionContext } from "@/lib/session";
import { toBrandColor } from "@/lib/storefront/brand";
import { finishSlug, SLUG_MAX } from "@/lib/storefront/slug";
import { generateDeliveryWebhookSecret, maskWebhookSecret } from "@/lib/storefront/tokens";

const DEFAULT_PREP_MINUTES = 25;

export function buildDefaultSlug(ctx: TenantSessionContext): string {
  return finishSlug(`${ctx.organization.slug}-${ctx.location.slug}`) || "mi-restaurante";
}

/** The branch that answers at a link today, or that did before changing it. */
export async function findSlugLocation(slug: string): Promise<string | null> {
  const [config, alias] = await Promise.all([
    prisma.storefrontConfig.findUnique({ where: { slug }, select: { locationId: true } }),
    prisma.storefrontSlugAlias.findUnique({ where: { slug }, select: { locationId: true } }),
  ]);
  return config?.locationId ?? alias?.locationId ?? null;
}

async function findFreeSlug(base: string, locationId: string): Promise<string> {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const ending = attempt === 1 ? "" : `-${attempt}`;
    const slug = `${base.slice(0, SLUG_MAX - ending.length)}${ending}`;
    const owner = await findSlugLocation(slug);
    if (!owner || owner === locationId) return slug;
  }
  return createId();
}

/** The page of this branch. The first change someone makes creates it, still closed. */
export async function ensureStorefrontConfig(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
): Promise<StorefrontConfig> {
  const existing = await tx.storefrontConfig.findFirst({ where: { locationId: ctx.location.id } });
  if (existing) return existing;
  return tx.storefrontConfig.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      slug: await findFreeSlug(buildDefaultSlug(ctx), ctx.location.id),
      isPublished: false,
      deliveryEnabled: false,
      prepTimeMinutesDefault: DEFAULT_PREP_MINUTES,
      deliveryWebhookSecret: generateDeliveryWebhookSecret(),
    },
  });
}

export function toAdminStorefrontDto(
  row: StorefrontConfig,
  canManage: boolean,
): AdminStorefrontConfigDto {
  return {
    id: row.id,
    slug: row.slug,
    isPublished: row.isPublished,
    displayName: row.displayName,
    tagline: row.tagline,
    announcement: row.announcement,
    hoursText: row.hoursText,
    brandColor: toBrandColor(row.brandColor),
    logoUrl: row.logoUrl,
    coverUrl: row.coverUrl,
    instagram: row.instagram,
    facebook: row.facebook,
    whatsapp: row.whatsapp,
    pickupEnabled: row.pickupEnabled,
    deliveryEnabled: row.deliveryEnabled,
    qrSelfOrderEnabled: row.qrSelfOrderEnabled,
    prepTimeMinutesDefault: row.prepTimeMinutesDefault,
    hasWebhookSecret: Boolean(row.deliveryWebhookSecret),
    webhookSecretMasked: maskWebhookSecret(row.deliveryWebhookSecret),
    deliveryWebhookSecret: canManage ? row.deliveryWebhookSecret : null,
  };
}

/** What the settings show before the page exists. */
export function emptyAdminStorefrontDto(ctx: TenantSessionContext): AdminStorefrontConfigDto {
  return {
    id: null,
    slug: buildDefaultSlug(ctx),
    isPublished: false,
    displayName: null,
    tagline: null,
    announcement: null,
    hoursText: null,
    brandColor: toBrandColor(null),
    logoUrl: null,
    coverUrl: null,
    instagram: null,
    facebook: null,
    whatsapp: null,
    pickupEnabled: true,
    deliveryEnabled: false,
    qrSelfOrderEnabled: true,
    prepTimeMinutesDefault: DEFAULT_PREP_MINUTES,
    hasWebhookSecret: false,
    webhookSecretMasked: null,
    deliveryWebhookSecret: null,
  };
}
