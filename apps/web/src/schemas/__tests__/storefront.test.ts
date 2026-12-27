import { describe, expect, it } from "vitest";
import {
  matchDeliveryZoneForPostalCode,
  normalizePostalCodes,
  type DeliveryZoneRule,
} from "../../lib/storefront/delivery-zones";
import { evaluateCouponEligibility } from "../../lib/storefront/pricing";
import {
  generateDeliveryWebhookSecret,
  generatePublicTrackingToken,
  hashTrackingToken,
  isValidTrackingTokenShape,
  maskWebhookSecret,
  normalizeMxPhoneToE164,
} from "../../lib/storefront/tokens";
import {
  createStorefrontOrderSchema,
  deliveryZoneUpsertSchema,
  storefrontBrandSchema,
  storefrontConfigUpdateSchema,
  storefrontSlugSchema,
  submitQrTableOrderSchema,
  validateStorefrontCouponSchema,
} from "../storefront";

describe("Anti-IDOR tracking tokens & secret helpers", () => {
  it("generates 32-byte URL-safe tokens with deterministic SHA-256 hex hashes", () => {
    const first = generatePublicTrackingToken();
    const second = generatePublicTrackingToken();

    expect(first.rawToken).not.toBe(second.rawToken);
    expect(first.tokenHash).not.toBe(second.tokenHash);
    expect(first.rawToken.length).toBeGreaterThanOrEqual(43);
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.rawToken).not.toBe(first.tokenHash);
    expect(hashTrackingToken(first.rawToken)).toBe(first.tokenHash);
    expect(isValidTrackingTokenShape(first.rawToken)).toBe(true);
    expect(isValidTrackingTokenShape("short")).toBe(false);
    expect(isValidTrackingTokenShape("invalid!token/with+bad=chars")).toBe(false);
    expect(() => hashTrackingToken("   ")).toThrow();
  });

  it("generates and masks delivery webhook secrets and normalizes MX phones", () => {
    const secret = generateDeliveryWebhookSecret();
    expect(secret).toMatch(/^whsec_[a-f0-9]{48}$/);
    expect(maskWebhookSecret(secret)).toContain("••••••••");
    expect(maskWebhookSecret(secret)).not.toBe(secret);
    expect(maskWebhookSecret(null)).toBeNull();

    expect(normalizeMxPhoneToE164("55 1234 5678")).toBe("+525512345678");
    expect(normalizeMxPhoneToE164("+52 55 1234 5678")).toBe("+525512345678");
    expect(normalizeMxPhoneToE164("12345")).toBeNull();
  });
});

describe("DeliveryZone postal code matching", () => {
  const zones: DeliveryZoneRule[] = [
    {
      id: "zone-roma",
      name: "Roma / Condesa",
      postalCodes: ["06700", "06140"],
      feeCents: 3500,
      freeDeliveryOverCents: 45000,
      minOrderCents: 15000,
      estimatedMinutes: 35,
      isActive: true,
    },
    {
      id: "zone-inactive",
      name: "Polanco Pausada",
      postalCodes: ["11560"],
      feeCents: 5000,
      freeDeliveryOverCents: null,
      minOrderCents: 0,
      estimatedMinutes: 50,
      isActive: false,
    },
  ];

  it("normalizes and deduplicates 5-digit Mexican postal codes", () => {
    expect(
      normalizePostalCodes("06700, 06140\n06700; 1234 abc 06600"),
    ).toEqual(["06700", "06140", "06600"]);
  });

  it("calculates delivery fees, free-delivery thresholds, and minimum order gaps", () => {
    const underMin = matchDeliveryZoneForPostalCode(zones, "06700", 10000);
    expect(underMin.covered).toBe(true);
    if (underMin.covered) {
      expect(underMin.feeCents).toBe(3500);
      expect(underMin.freeDeliveryApplied).toBe(false);
      expect(underMin.meetsMinOrder).toBe(false);
      expect(underMin.shortfallForMinOrderCents).toBe(5000);
      expect(underMin.amountToFreeDeliveryCents).toBe(35000);
    }

    const freeShipping = matchDeliveryZoneForPostalCode(zones, "06140", 50000);
    expect(freeShipping.covered).toBe(true);
    if (freeShipping.covered) {
      expect(freeShipping.feeCents).toBe(0);
      expect(freeShipping.freeDeliveryApplied).toBe(true);
      expect(freeShipping.meetsMinOrder).toBe(true);
      expect(freeShipping.amountToFreeDeliveryCents).toBeNull();
    }

    const inactive = matchDeliveryZoneForPostalCode(zones, "11560", 30000);
    expect(inactive.covered).toBe(false);
    expect(inactive.reason).toBe("OUT_OF_ZONE");

    const invalid = matchDeliveryZoneForPostalCode(zones, "067", 30000);
    expect(invalid.covered).toBe(false);
    expect(invalid.reason).toBe("INVALID_POSTAL_CODE");
  });
});

describe("Coupon eligibility & discount math", () => {
  const now = new Date("2026-06-15T18:00:00.000Z");

  it("evaluates percentage and fixed coupons safely", () => {
    const pct = evaluateCouponEligibility(
      {
        id: "c1",
        code: "BIENVENIDO10",
        description: "10% off",
        discountType: "PERCENT",
        discountValue: 1000,
        minOrderCents: 0,
        maxUses: 100,
        usedCount: 5,
        startsAt: null,
        endsAt: null,
        isActive: true,
      },
      34500,
      now,
    );
    expect(pct).toMatchObject({ valid: true, discountCents: 3450 });

    const fixedCapped = evaluateCouponEligibility(
      {
        id: "c2",
        code: "MAREA500",
        description: null,
        discountType: "FIXED_CENTS",
        discountValue: 50000,
        minOrderCents: 10000,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        endsAt: null,
        isActive: true,
      },
      25000,
      now,
    );
    expect(fixedCapped).toMatchObject({ valid: true, discountCents: 25000 });
  });

  it("rejects inactive, expired, maxed-out, or below-minimum coupons", () => {
    const expired = evaluateCouponEligibility(
      {
        id: "c3",
        code: "OLD",
        description: null,
        discountType: "FIXED_CENTS",
        discountValue: 5000,
        minOrderCents: 0,
        maxUses: 10,
        usedCount: 1,
        startsAt: null,
        endsAt: new Date("2026-06-01T00:00:00.000Z"),
        isActive: true,
      },
      20000,
      now,
    );
    expect(expired.valid).toBe(false);

    const maxed = evaluateCouponEligibility(
      {
        id: "c4",
        code: "MAXED",
        description: null,
        discountType: "PERCENT",
        discountValue: 1500,
        minOrderCents: 0,
        maxUses: 10,
        usedCount: 10,
        startsAt: null,
        endsAt: null,
        isActive: true,
      },
      20000,
      now,
    );
    expect(maxed.valid).toBe(false);

    const lowOrder = evaluateCouponEligibility(
      {
        id: "c5",
        code: "MIN300",
        description: null,
        discountType: "FIXED_CENTS",
        discountValue: 5000,
        minOrderCents: 30000,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        endsAt: null,
        isActive: true,
      },
      20000,
      now,
    );
    expect(lowOrder.valid).toBe(false);
  });
});

describe("Storefront, QR & Admin Zod schemas", () => {
  it("strips client-injected pricing/discount fields from createStorefrontOrderSchema", () => {
    const parsed = createStorefrontOrderSchema.parse({
      slug: "Casa-Marea-Roma",
      clientOrderUuid: "ord-uuid-1",
      serviceType: "TAKEOUT",
      customerName: "  Daniela Ruiz ",
      customerPhone: "5512345678",
      couponCode: "bienvenido10",
      totalCents: 1,
      discountCents: 999999,
      items: [
        {
          clientLineUuid: "line-1",
          menuItemId: "item-1",
          qty: 2,
          unitPriceCents: 1,
          discountBps: 10000,
        },
      ],
    });

    expect(parsed.slug).toBe("casa-marea-roma");
    expect(parsed.couponCode).toBe("BIENVENIDO10");
    expect("totalCents" in parsed).toBe(false);
    expect("discountCents" in parsed).toBe(false);
    expect("unitPriceCents" in (parsed.items[0] ?? {})).toBe(false);
    expect("discountBps" in (parsed.items[0] ?? {})).toBe(false);
  });

  it("requires valid 5-digit postal code and address for DELIVERY orders", () => {
    const missingAddress = createStorefrontOrderSchema.safeParse({
      slug: "casa-marea-roma",
      clientOrderUuid: "ord-uuid-2",
      serviceType: "DELIVERY",
      customerName: "Luis",
      customerPhone: "5512345678",
      postalCode: "067",
      deliveryAddress: "abc",
      items: [{ clientLineUuid: "l1", menuItemId: "i1", qty: 1 }],
    });
    expect(missingAddress.success).toBe(false);

    const validDelivery = createStorefrontOrderSchema.safeParse({
      slug: "casa-marea-roma",
      clientOrderUuid: "ord-uuid-3",
      serviceType: "DELIVERY",
      customerName: "Luis Gómez",
      customerPhone: "5512345678",
      postalCode: "06700",
      deliveryAddress: "Colima 124, Roma Norte",
      items: [{ clientLineUuid: "l1", menuItemId: "i1", qty: 1 }],
    });
    expect(validDelivery.success).toBe(true);
  });

  it("validates coupon, QR round, storefront config, and delivery zone schemas", () => {
    const couponCheck = validateStorefrontCouponSchema.parse({
      slug: "casa-marea-roma",
      code: "  marea50 ",
      items: [{ clientLineUuid: "l1", menuItemId: "i1", qty: 1 }],
    });
    expect(couponCheck.code).toBe("MAREA50");

    expect(
      submitQrTableOrderSchema.safeParse({
        slug: "casa-marea-roma",
        qrIdentifier: "mesa-01-qr",
        clientRoundUuid: "round-1",
        lines: [{ clientLineUuid: "l1", menuItemId: "i1", qty: 2 }],
      }).success,
    ).toBe(true);

    expect(
      storefrontConfigUpdateSchema.safeParse({
        isPublished: true,
        pickupEnabled: true,
        deliveryEnabled: true,
        qrSelfOrderEnabled: true,
      }).success,
    ).toBe(true);
    expect(storefrontSlugSchema.safeParse("INVALID SLUG!").success).toBe(false);

    expect(
      deliveryZoneUpsertSchema.safeParse({
        name: "Roma",
        postalCodes: ["06700"],
        feeCents: 3500,
        freeDeliveryOverCents: 45000,
        minOrderCents: 0,
        estimatedMinutes: 35,
        isActive: true,
      }).success,
    ).toBe(true);
  });

  it("cleans what the owner writes about the page and rejects photos from elsewhere", () => {
    const brand = {
      displayName: "  Casa Marea ",
      tagline: "",
      announcement: null,
      hoursText: "Martes a domingo",
      brandColor: "vino" as const,
      logoUrl: "/api/images/abcdefghij1234567890",
      coverUrl: null,
      instagram: "https://instagram.com/casamarea",
      facebook: "",
      whatsapp: "+52 55 1234 5678",
      prepTimeMinutesDefault: 25,
    };
    expect(storefrontBrandSchema.parse(brand)).toEqual({
      ...brand,
      displayName: "Casa Marea",
      tagline: null,
      instagram: "casamarea",
      facebook: null,
      whatsapp: "5512345678",
    });
    for (const wrong of [
      { logoUrl: "https://otro-sitio.com/logo.png" },
      { coverUrl: "/api/images/../secret" },
      { whatsapp: "123" },
      { instagram: "casa marea" },
      { brandColor: "#ff0000" },
      { prepTimeMinutesDefault: Number.NaN },
    ]) {
      expect(storefrontBrandSchema.safeParse({ ...brand, ...wrong }).success).toBe(false);
    }
  });
});
