import {
  CouponDiscountType,
  CustomerVisitSource,
  type PrismaClient,
} from "@prisma/client";
import type { CrmStorefrontSeedOutput } from "./types";

interface DeliveryZoneSeed {
  key: string;
  name: string;
  postalCodes: string[];
  feeCents: number;
  freeDeliveryOverCents: number | null;
  minOrderCents: number;
  estimatedMinutes: number;
}

interface CouponSeed {
  code: string;
  description: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderCents: number;
  maxUses: number;
}

interface CustomerSeed {
  loyaltyCardCode: string;
  fullName: string;
  email: string;
  phoneE164: string;
  birthday: Date;
  pointsBalance: number;
  totalVisits: number;
  totalSpendCents: number;
  tags: string[];
  notes: string;
  marketingOptIn: boolean;
  visitSource: CustomerVisitSource;
  linkPaidOrder?: boolean;
}

const DELIVERY_ZONES_ROMA: readonly DeliveryZoneSeed[] = [
  {
    key: "roma-condesa",
    name: "Roma / Condesa",
    postalCodes: ["06700", "06140"],
    feeCents: 3500,
    freeDeliveryOverCents: 45000,
    minOrderCents: 0,
    estimatedMinutes: 35,
  },
  {
    key: "juarez-cuauhtemoc",
    name: "Juárez / Cuauhtémoc",
    postalCodes: ["06600", "06500"],
    feeCents: 4500,
    freeDeliveryOverCents: null,
    minOrderCents: 0,
    estimatedMinutes: 45,
  },
];

const COUPONS: readonly CouponSeed[] = [
  {
    code: "BIENVENIDO10",
    description: "10% de descuento en tu primera orden en línea",
    discountType: CouponDiscountType.PERCENT,
    discountValue: 1000,
    minOrderCents: 0,
    maxUses: 500,
  },
  {
    code: "MAREA50",
    description: "$50 MXN de descuento en pedidos mínimos de $300 MXN",
    discountType: CouponDiscountType.FIXED_CENTS,
    discountValue: 5000,
    minOrderCents: 30000,
    maxUses: 200,
  },
];

const SAMPLE_CUSTOMERS: readonly CustomerSeed[] = [
  {
    loyaltyCardCode: "CM-CLUB-0001",
    fullName: "Mariana Vázquez",
    email: "mariana.vazquez@ejemplo.mx",
    phoneE164: "+525512345601",
    birthday: new Date("1992-05-14T00:00:00.000Z"),
    pointsBalance: 240,
    totalVisits: 5,
    totalSpendCents: 285000,
    tags: ["vip", "terraza"],
    notes: "Prefiere mesa en terraza; sin cebolla morada",
    marketingOptIn: true,
    visitSource: CustomerVisitSource.POS_DINE_IN,
  },
  {
    loyaltyCardCode: "CM-CLUB-0002",
    fullName: "Alejandro Domínguez",
    email: "alejandro.dominguez@ejemplo.mx",
    phoneE164: "+525512345602",
    birthday: new Date("1988-11-03T00:00:00.000Z"),
    pointsBalance: 125,
    totalVisits: 3,
    totalSpendCents: 142000,
    tags: ["delivery", "mariscos"],
    notes: "Pide salsa macha aparte",
    marketingOptIn: true,
    visitSource: CustomerVisitSource.STOREFRONT_DELIVERY,
  },
  {
    loyaltyCardCode: "CM-CLUB-0003",
    fullName: "Camila Ortega",
    email: "camila.ortega@ejemplo.mx",
    phoneE164: "+525512345603",
    birthday: new Date("1995-08-22T00:00:00.000Z"),
    pointsBalance: 69,
    totalVisits: 2,
    totalSpendCents: 69000,
    tags: ["qr-mesa"],
    notes: "Cliente frecuente de fines de semana",
    marketingOptIn: false,
    visitSource: CustomerVisitSource.QR_TABLE,
    linkPaidOrder: true,
  },
  {
    loyaltyCardCode: "CM-CLUB-0004",
    fullName: "Rodrigo Castellanos",
    email: "rodrigo.castellanos@ejemplo.mx",
    phoneE164: "+525512345604",
    birthday: new Date("1990-02-19T00:00:00.000Z"),
    pointsBalance: 38,
    totalVisits: 1,
    totalSpendCents: 38500,
    tags: ["pickup", "nuevo"],
    notes: "Recoge pedidos para llevar en barra",
    marketingOptIn: true,
    visitSource: CustomerVisitSource.STOREFRONT_PICKUP,
  },
];

export async function seedCrmAndStorefrontData(
  client: PrismaClient,
  organizationId: string,
  locationIds: Record<string, string>,
  orderIds: Record<string, string>,
): Promise<CrmStorefrontSeedOutput> {
  const romaId = locationIds["roma-norte"];
  if (!romaId) {
    throw new Error('Missing seeded location "roma-norte"');
  }

  const now = new Date();
  const paidOrderId = orderIds["RN-2026-0001"] ?? null;

  const storefrontConfig = await client.storefrontConfig.upsert({
    where: { locationId: romaId },
    update: {
      organizationId,
      slug: "casa-marea-roma",
      isPublished: true,
      tagline: "Cocina de mar contemporánea en el corazón de la Roma",
      pickupEnabled: true,
      deliveryEnabled: true,
      qrSelfOrderEnabled: true,
      prepTimeMinutesDefault: 25,
      operatingHoursJson: {
        mon: { open: "12:00", close: "22:30" },
        tue: { open: "12:00", close: "22:30" },
        wed: { open: "12:00", close: "22:30" },
        thu: { open: "12:00", close: "23:00" },
        fri: { open: "12:00", close: "23:30" },
        sat: { open: "11:00", close: "23:30" },
        sun: { open: "11:00", close: "21:00" },
      },
      deliveryWebhookSecret: "cm-roma-delivery-webhook-secret-demo",
    },
    create: {
      organizationId,
      locationId: romaId,
      slug: "casa-marea-roma",
      isPublished: true,
      tagline: "Cocina de mar contemporánea en el corazón de la Roma",
      pickupEnabled: true,
      deliveryEnabled: true,
      qrSelfOrderEnabled: true,
      prepTimeMinutesDefault: 25,
      operatingHoursJson: {
        mon: { open: "12:00", close: "22:30" },
        tue: { open: "12:00", close: "22:30" },
        wed: { open: "12:00", close: "22:30" },
        thu: { open: "12:00", close: "23:00" },
        fri: { open: "12:00", close: "23:30" },
        sat: { open: "11:00", close: "23:30" },
        sun: { open: "11:00", close: "21:00" },
      },
      deliveryWebhookSecret: "cm-roma-delivery-webhook-secret-demo",
    },
  });

  const deliveryZoneIds: Record<string, string> = {};
  for (const zone of DELIVERY_ZONES_ROMA) {
    const record = await client.deliveryZone.upsert({
      where: {
        organizationId_locationId_name: {
          organizationId,
          locationId: romaId,
          name: zone.name,
        },
      },
      update: {
        postalCodes: zone.postalCodes,
        feeCents: zone.feeCents,
        freeDeliveryOverCents: zone.freeDeliveryOverCents,
        minOrderCents: zone.minOrderCents,
        estimatedMinutes: zone.estimatedMinutes,
        isActive: true,
      },
      create: {
        organizationId,
        locationId: romaId,
        name: zone.name,
        postalCodes: zone.postalCodes,
        feeCents: zone.feeCents,
        freeDeliveryOverCents: zone.freeDeliveryOverCents,
        minOrderCents: zone.minOrderCents,
        estimatedMinutes: zone.estimatedMinutes,
        isActive: true,
      },
    });
    deliveryZoneIds[zone.key] = record.id;
  }

  const loyaltyProgram = await client.loyaltyProgram.upsert({
    where: {
      organizationId_name: { organizationId, name: "Club Marea" },
    },
    update: {
      earnCentsPerPoint: 1000,
      redeemCentsPerPoint: 100,
      minRedeemPoints: 50,
      pointsExpiryDays: 365,
      isActive: true,
    },
    create: {
      organizationId,
      name: "Club Marea",
      earnCentsPerPoint: 1000,
      redeemCentsPerPoint: 100,
      minRedeemPoints: 50,
      pointsExpiryDays: 365,
      isActive: true,
    },
  });

  const loyaltyCouponIds: Record<string, string> = {};
  for (const coupon of COUPONS) {
    const record = await client.loyaltyCoupon.upsert({
      where: {
        organizationId_code: { organizationId, code: coupon.code },
      },
      update: {
        programId: loyaltyProgram.id,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minOrderCents: coupon.minOrderCents,
        maxUses: coupon.maxUses,
        isActive: true,
      },
      create: {
        organizationId,
        programId: loyaltyProgram.id,
        code: coupon.code,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minOrderCents: coupon.minOrderCents,
        maxUses: coupon.maxUses,
        usedCount: 0,
        isActive: true,
      },
    });
    loyaltyCouponIds[coupon.code] = record.id;
  }

  const customerIds: Record<string, string> = {};
  for (const seedCustomer of SAMPLE_CUSTOMERS) {
    const customer = await client.customer.upsert({
      where: {
        organizationId_loyaltyCardCode: {
          organizationId,
          loyaltyCardCode: seedCustomer.loyaltyCardCode,
        },
      },
      update: {
        preferredLocationId: romaId,
        fullName: seedCustomer.fullName,
        email: seedCustomer.email,
        phoneE164: seedCustomer.phoneE164,
        birthday: seedCustomer.birthday,
        pointsBalance: seedCustomer.pointsBalance,
        totalVisits: seedCustomer.totalVisits,
        totalSpendCents: seedCustomer.totalSpendCents,
        tags: seedCustomer.tags,
        notes: seedCustomer.notes,
        marketingOptIn: seedCustomer.marketingOptIn,
      },
      create: {
        organizationId,
        preferredLocationId: romaId,
        fullName: seedCustomer.fullName,
        email: seedCustomer.email,
        phoneE164: seedCustomer.phoneE164,
        birthday: seedCustomer.birthday,
        loyaltyCardCode: seedCustomer.loyaltyCardCode,
        pointsBalance: seedCustomer.pointsBalance,
        totalVisits: seedCustomer.totalVisits,
        totalSpendCents: seedCustomer.totalSpendCents,
        lastVisitAt: now,
        tags: seedCustomer.tags,
        notes: seedCustomer.notes,
        marketingOptIn: seedCustomer.marketingOptIn,
      },
    });
    customerIds[seedCustomer.loyaltyCardCode] = customer.id;

    const existingVisit = await client.customerVisit.findFirst({
      where: { organizationId, customerId: customer.id },
      select: { id: true },
    });
    if (!existingVisit) {
      await client.customerVisit.create({
        data: {
          organizationId,
          locationId: romaId,
          customerId: customer.id,
          source: seedCustomer.visitSource,
          posOrderId: seedCustomer.linkPaidOrder ? paidOrderId : null,
          spentCents: seedCustomer.totalSpendCents,
          pointsEarned: seedCustomer.pointsBalance,
          pointsRedeemed: 0,
          visitedAt: now,
        },
      });
    }

    const existingLedger = await client.loyaltyLedgerEntry.findFirst({
      where: {
        organizationId,
        customerId: customer.id,
        programId: loyaltyProgram.id,
      },
      select: { id: true },
    });
    if (!existingLedger) {
      await client.loyaltyLedgerEntry.create({
        data: {
          organizationId,
          locationId: romaId,
          customerId: customer.id,
          programId: loyaltyProgram.id,
          posOrderId: seedCustomer.linkPaidOrder ? paidOrderId : null,
          deltaPoints: seedCustomer.pointsBalance,
          reason: "Saldo inicial Club Marea",
          expiresAt: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
        },
      });
    }
  }

  return {
    storefrontConfigIds: { "casa-marea-roma": storefrontConfig.id },
    deliveryZoneIds,
    loyaltyProgramIds: { "Club Marea": loyaltyProgram.id },
    loyaltyCouponIds,
    customerIds,
  };
}
