import {
  CouponDiscountType,
  CustomerVisitSource,
  PosOrderSource,
  PosOrderState,
  PosServiceType,
  TaxZone,
  type PrismaClient,
} from "@prisma/client";

export interface CrmStorefrontFixtures {
  orgId: string;
  locId: string;
  orderId: string;
  customerId: string;
  customerVisitId: string;
  loyaltyProgramId: string;
  loyaltyCouponId: string;
  loyaltyLedgerEntryId: string;
  storefrontConfigId: string;
  deliveryZoneId: string;
  publicOrderTrackingTokenId: string;
}

export async function createCrmStorefrontFixtures(
  client: PrismaClient,
  tag: string,
): Promise<CrmStorefrontFixtures> {
  const org = await client.organization.create({
    data: { name: `CRM Org ${tag}`, slug: `crm-org-${tag}` },
  });
  const loc = await client.location.create({
    data: {
      organizationId: org.id,
      name: `Sucursal CRM ${tag}`,
      slug: `crm-loc-${tag}`,
      taxZone: TaxZone.GENERAL_16,
    },
  });
  const order = await client.posOrder.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      uuid: `crm-order-${tag}`,
      orderNumber: `CRM-${tag}`,
      dailyFolio: 1,
      ticketCode: `C${tag.slice(0, 4)}`,
      state: PosOrderState.PAID,
      serviceType: PosServiceType.DELIVERY,
      source: PosOrderSource.STOREFRONT,
      totalCents: 45000,
      paidCents: 45000,
    },
  });
  const customer = await client.customer.create({
    data: {
      organizationId: org.id,
      preferredLocationId: loc.id,
      fullName: `Cliente ${tag}`,
      email: `cliente-${tag}@test.local`,
      phoneE164: `+52550000${tag.slice(0, 4)}`,
      loyaltyCardCode: `CARD-${tag}`,
      pointsBalance: 100,
      totalVisits: 2,
      totalSpendCents: 45000,
      tags: ["vip"],
      marketingOptIn: true,
    },
  });
  const loyaltyProgram = await client.loyaltyProgram.create({
    data: {
      organizationId: org.id,
      name: `Club ${tag}`,
      earnCentsPerPoint: 1000,
      redeemCentsPerPoint: 100,
      minRedeemPoints: 50,
      pointsExpiryDays: 365,
    },
  });
  const loyaltyCoupon = await client.loyaltyCoupon.create({
    data: {
      organizationId: org.id,
      programId: loyaltyProgram.id,
      code: `PROMO-${tag}`,
      description: "10% de descuento",
      discountType: CouponDiscountType.PERCENT,
      discountValue: 1000,
      minOrderCents: 10000,
      maxUses: 50,
    },
  });
  const customerVisit = await client.customerVisit.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      customerId: customer.id,
      source: CustomerVisitSource.STOREFRONT_DELIVERY,
      posOrderId: order.id,
      spentCents: 45000,
      pointsEarned: 45,
      pointsRedeemed: 0,
    },
  });
  const loyaltyLedgerEntry = await client.loyaltyLedgerEntry.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      customerId: customer.id,
      programId: loyaltyProgram.id,
      posOrderId: order.id,
      deltaPoints: 45,
      reason: `Compra ${order.orderNumber}`,
    },
  });
  const storefrontConfig = await client.storefrontConfig.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      slug: `store-${tag}`,
      isPublished: true,
      tagline: `Tienda ${tag}`,
      deliveryWebhookSecret: `whsec-${tag}`,
    },
  });
  const deliveryZone = await client.deliveryZone.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      name: `Zona ${tag}`,
      postalCodes: ["06700"],
      feeCents: 3500,
      freeDeliveryOverCents: 45000,
    },
  });
  const publicOrderTrackingToken = await client.publicOrderTrackingToken.create({
    data: {
      organizationId: org.id,
      locationId: loc.id,
      posOrderId: order.id,
      tokenHash: `hash-${tag}`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  return {
    orgId: org.id,
    locId: loc.id,
    orderId: order.id,
    customerId: customer.id,
    customerVisitId: customerVisit.id,
    loyaltyProgramId: loyaltyProgram.id,
    loyaltyCouponId: loyaltyCoupon.id,
    loyaltyLedgerEntryId: loyaltyLedgerEntry.id,
    storefrontConfigId: storefrontConfig.id,
    deliveryZoneId: deliveryZone.id,
    publicOrderTrackingTokenId: publicOrderTrackingToken.id,
  };
}
