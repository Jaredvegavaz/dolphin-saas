import { getTenantDb, prisma, type TaxZone } from "@dolphin/db";
import type {
  PublicOrderTrackingDto,
  PublicQrTableBootstrapDto,
  PublicStorefrontBootstrapDto,
  PublicStorefrontHeaderDto,
} from "@/components/storefront/types";
import { toBrandColor } from "@/lib/storefront/brand";
import {
  hashTrackingToken,
  isValidTrackingTokenShape,
} from "@/lib/storefront/tokens";
import {
  formatModifiersText,
  parseModifiersJson,
} from "./pos-order-serializer";
import { loadPublicCatalogForBranch } from "./storefront-catalog-queries";
import { serializeQrActiveOrderSummary } from "./storefront-qr-serializer";

export interface ResolvedStorefrontTarget {
  organizationId: string;
  locationId: string;
  locationSlug: string;
  taxZone: TaxZone;
  header: PublicStorefrontHeaderDto;
  isPublished: boolean;
}

const PUBLIC_STOREFRONT_SELECT = {
  organizationId: true,
  locationId: true,
  slug: true,
  isPublished: true,
  tagline: true,
  pickupEnabled: true,
  deliveryEnabled: true,
  qrSelfOrderEnabled: true,
  prepTimeMinutesDefault: true,
  displayName: true,
  announcement: true,
  hoursText: true,
  brandColor: true,
  logoUrl: true,
  coverUrl: true,
  instagram: true,
  facebook: true,
  whatsapp: true,
  organization: {
    select: {
      name: true,
      currencyCode: true,
      timezone: true,
    },
  },
  location: {
    select: {
      name: true,
      slug: true,
      address: true,
      phone: true,
      timezone: true,
      taxZone: true,
      isOpen: true,
    },
  },
} as const;

/** Links and printed codes from before the restaurant changed its address. */
async function findByOldSlug(slug: string) {
  const alias = await prisma.storefrontSlugAlias.findUnique({
    where: { slug },
    select: { locationId: true },
  });
  if (!alias) return null;
  return prisma.storefrontConfig.findUnique({
    where: { locationId: alias.locationId },
    select: PUBLIC_STOREFRONT_SELECT,
  });
}

export async function resolvePublicStorefrontTarget(
  slug: string,
): Promise<ResolvedStorefrontTarget | null> {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return null;

  const current = await prisma.storefrontConfig.findUnique({
    where: { slug: normalizedSlug },
    select: PUBLIC_STOREFRONT_SELECT,
  });
  const row = current ?? (await findByOldSlug(normalizedSlug));
  if (!row) return null;

  return {
    organizationId: row.organizationId,
    locationId: row.locationId,
    locationSlug: row.location.slug,
    taxZone: row.location.taxZone,
    isPublished: row.isPublished,
    header: {
      organizationName: row.displayName ?? row.organization.name,
      branchName: row.location.name,
      slug: row.slug,
      tagline: row.tagline,
      announcement: row.announcement,
      hoursText: row.hoursText,
      brandColor: toBrandColor(row.brandColor),
      logoUrl: row.logoUrl,
      coverUrl: row.coverUrl,
      instagram: row.instagram,
      facebook: row.facebook,
      whatsapp: row.whatsapp,
      address: row.location.address,
      phone: row.location.phone,
      timezone: row.location.timezone || row.organization.timezone,
      currencyCode: row.organization.currencyCode,
      isOpen: row.location.isOpen,
      pickupEnabled: row.pickupEnabled,
      deliveryEnabled: row.deliveryEnabled,
      qrSelfOrderEnabled: row.qrSelfOrderEnabled,
      prepTimeMinutesDefault: row.prepTimeMinutesDefault,
    },
  };
}

export async function getPublicStorefrontBySlug(
  slug: string,
): Promise<PublicStorefrontBootstrapDto | null> {
  const target = await resolvePublicStorefrontTarget(slug);
  if (!target || !target.isPublished) return null;

  const catalog = await loadPublicCatalogForBranch(
    target.organizationId,
    target.locationId,
    target.header.timezone,
  );

  return {
    storefront: target.header,
    categories: catalog.categories,
    items: catalog.items,
    deliveryZones: catalog.deliveryZones,
  };
}

export async function getPublicQrTableBootstrap(
  slug: string,
  qrIdentifier: string,
): Promise<PublicQrTableBootstrapDto | null> {
  const target = await resolvePublicStorefrontTarget(slug);
  if (!target || !target.isPublished) return null;

  const db = getTenantDb({
    organizationId: target.organizationId,
    locationId: target.locationId,
  });

  const table = await db.restaurantTable.findFirst({
    where: {
      qrIdentifier: qrIdentifier.trim(),
      locationId: target.locationId,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      tableNumber: true,
      seats: true,
      qrIdentifier: true,
      parentTableId: true,
    },
  });
  if (!table) return null;

  const effectiveTableId = table.parentTableId ?? table.id;
  const [catalog, activeOrder] = await Promise.all([
    loadPublicCatalogForBranch(
      target.organizationId,
      target.locationId,
      target.header.timezone,
    ),
    db.posOrder.findFirst({
      where: {
        locationId: target.locationId,
        tableId: effectiveTableId,
        state: "DRAFT",
        splitParentOrderId: null,
      },
      orderBy: { createdAt: "asc" },
      select: {
        orderNumber: true,
        dailyFolio: true,
        kdsStatus: true,
        totalCents: true,
        lines: {
          where: { comboParentLineId: null, qty: { gt: 0 } },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            productNameSnapshot: true,
            qty: true,
            subtotalInclCents: true,
            modifiersSnapshotJson: true,
            kdsItemStatus: true,
          },
        },
      },
    }),
  ]);

  return {
    storefront: target.header,
    table: {
      id: table.id,
      name: table.name,
      tableNumber: table.tableNumber,
      seats: table.seats,
      qrIdentifier: table.qrIdentifier,
    },
    activeOrder: activeOrder ? serializeQrActiveOrderSummary(activeOrder) : null,
    categories: catalog.categories,
    items: catalog.items,
  };
}

export async function getPublicOrderTrackingByToken(
  slug: string,
  rawToken: string,
): Promise<PublicOrderTrackingDto | null> {
  if (!isValidTrackingTokenShape(rawToken)) {
    return null;
  }

  const target = await resolvePublicStorefrontTarget(slug);
  if (!target) return null;

  const tokenHash = hashTrackingToken(rawToken);
  const db = getTenantDb({
    organizationId: target.organizationId,
    locationId: target.locationId,
  });

  const record = await db.publicOrderTrackingToken.findFirst({
    where: {
      tokenHash,
      locationId: target.locationId,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      posOrder: {
        select: {
          orderNumber: true,
          dailyFolio: true,
          ticketCode: true,
          serviceType: true,
          state: true,
          kdsStatus: true,
          customerName: true,
          discountCents: true,
          taxCents: true,
          totalCents: true,
          createdAt: true,
          prepStartedAt: true,
          readyAt: true,
          deliveredAt: true,
          lines: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              comboParentLineId: true,
              productNameSnapshot: true,
              qty: true,
              subtotalInclCents: true,
              modifiersSnapshotJson: true,
              customerNote: true,
            },
          },
        },
      },
    },
  });

  if (!record) return null;

  const order = record.posOrder;
  const visibleLines = order.lines.filter(
    (line) => !line.comboParentLineId && Number(line.qty) > 0,
  );
  const itemsSubtotalCents = order.lines.reduce(
    (acc, line) => acc + line.subtotalInclCents,
    0,
  );
  const deliveryFeeCents =
    order.serviceType === "DELIVERY"
      ? Math.max(0, order.totalCents - (itemsSubtotalCents - order.discountCents))
      : 0;

  return {
    slug: target.header.slug,
    brandColor: target.header.brandColor,
    logoUrl: target.header.logoUrl,
    organizationName: target.header.organizationName,
    branchName: target.header.branchName,
    branchAddress: target.header.address,
    branchPhone: target.header.phone,
    orderNumber: order.orderNumber,
    dailyFolio: order.dailyFolio,
    ticketCode: order.ticketCode,
    serviceType: order.serviceType,
    state: order.state,
    kdsStatus: order.kdsStatus,
    customerName: order.customerName,
    estimatedMinutes: target.header.prepTimeMinutesDefault,
    createdAtIso: order.createdAt.toISOString(),
    prepStartedAtIso: order.prepStartedAt?.toISOString() ?? null,
    readyAtIso: order.readyAt?.toISOString() ?? null,
    deliveredAtIso: order.deliveredAt?.toISOString() ?? null,
    itemsSubtotalCents,
    discountCents: order.discountCents,
    deliveryFeeCents,
    taxCents: order.taxCents,
    totalCents: order.totalCents,
    lines: visibleLines.map((line) => ({
      id: line.id,
      productNameSnapshot: line.productNameSnapshot,
      qty: Number(line.qty),
      subtotalInclCents: line.subtotalInclCents,
      modifiersText: formatModifiersText(
        parseModifiersJson(line.modifiersSnapshotJson),
      ),
      customerNote: line.customerNote,
    })),
  };
}
