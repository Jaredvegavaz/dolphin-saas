import { describe, expect, it } from "vitest";
import {
  computeDeliveryWebhookSignature,
  verifyDeliveryWebhookSignature,
} from "../../app/api/webhooks/delivery/hmac";
import {
  adjustCustomerPointsSchema,
  buildDeliveryOrderUuid,
  customerUpsertSchema,
  deliveryWebhookPayloadSchema,
  loyaltyCouponUpsertSchema,
  loyaltyProgramUpsertSchema,
  matchesCustomerSegment,
  normalizePhoneE164,
} from "../crm";

describe("CRM phone normalization and customer validation", () => {
  it("normalizes 10-digit MX and E.164 phone numbers cleanly", () => {
    expect(normalizePhoneE164("55 1234 5678")).toBe("+525512345678");
    expect(normalizePhoneE164("525512345678")).toBe("+525512345678");
    expect(normalizePhoneE164("+1 (415) 555-1234")).toBe("+14155551234");
    expect(normalizePhoneE164("   ")).toBeNull();
    expect(normalizePhoneE164("123")).toBe("__INVALID__");
  });

  it("parses valid customer input, deduplicates tags, and normalizes email", () => {
    const parsed = customerUpsertSchema.parse({
      fullName: "  Mariana Vázquez  ",
      phoneE164: "55 4433 2211",
      email: "Mariana@Ejemplo.MX ",
      birthday: "1992-05-14",
      tags: ["VIP", "vip", "Terraza", "  sin gluten  "],
      marketingOptIn: true,
      notes: "Prefiere mesa cerca de ventana",
    });

    expect(parsed.fullName).toBe("Mariana Vázquez");
    expect(parsed.phoneE164).toBe("+525544332211");
    expect(parsed.email).toBe("mariana@ejemplo.mx");
    expect(parsed.tags).toEqual(["VIP", "Terraza", "sin gluten"]);
    expect(parsed.marketingOptIn).toBe(true);
  });

  it("rejects malformed customer phone, email, or birthday", () => {
    expect(
      customerUpsertSchema.safeParse({
        fullName: "Cliente",
        phoneE164: "abc-123",
      }).success,
    ).toBe(false);

    expect(
      customerUpsertSchema.safeParse({
        fullName: "Cliente",
        email: "no-es-correo",
      }).success,
    ).toBe(false);

    expect(
      customerUpsertSchema.safeParse({
        fullName: "Cliente",
        birthday: "14/05/1992",
      }).success,
    ).toBe(false);
  });
});

describe("CRM dynamic segment matching", () => {
  const now = new Date("2026-05-20T18:00:00.000Z");

  it("matches VIP (>$2,000), frequent (>=3 visits), birthday month, and inactive (>30d)", () => {
    const vipBirthday = {
      totalSpendCents: 200_001,
      totalVisits: 3,
      birthdayIso: "1992-05-14T00:00:00.000Z",
      lastVisitAtIso: "2026-05-10T18:00:00.000Z",
    };

    expect(matchesCustomerSegment(vipBirthday, "all", now)).toBe(true);
    expect(matchesCustomerSegment(vipBirthday, "vip", now)).toBe(true);
    expect(matchesCustomerSegment(vipBirthday, "frequent", now)).toBe(true);
    expect(matchesCustomerSegment(vipBirthday, "birthdayMonth", now)).toBe(
      true,
    );
    expect(matchesCustomerSegment(vipBirthday, "inactive30d", now)).toBe(false);

    const exactBoundaryNotVip = {
      totalSpendCents: 200_000,
      totalVisits: 2,
      birthdayIso: "1992-04-30T00:00:00.000Z",
      lastVisitAtIso: "2026-04-10T12:00:00.000Z",
    };

    expect(matchesCustomerSegment(exactBoundaryNotVip, "vip", now)).toBe(false);
    expect(matchesCustomerSegment(exactBoundaryNotVip, "frequent", now)).toBe(
      false,
    );
    expect(
      matchesCustomerSegment(exactBoundaryNotVip, "birthdayMonth", now),
    ).toBe(false);
    expect(
      matchesCustomerSegment(exactBoundaryNotVip, "inactive30d", now),
    ).toBe(true);
  });
});

describe("Loyalty program, coupons, and points adjustment schemas", () => {
  it("validates coupon code uppercasing, percent bounds, and date window", () => {
    const valid = loyaltyCouponUpsertSchema.parse({
      code: " bienvenido15 ",
      discountType: "PERCENT",
      discountValue: 1500,
      minOrderCents: 25000,
      maxUses: 100,
      startsAt: "2026-05-01T00:00:00.000Z",
      endsAt: "2026-06-01T23:59:59.000Z",
      isActive: true,
    });
    expect(valid.code).toBe("BIENVENIDO15");

    expect(
      loyaltyCouponUpsertSchema.safeParse({
        code: "TOO_HIGH",
        discountType: "PERCENT",
        discountValue: 10_500,
      }).success,
    ).toBe(false);

    expect(
      loyaltyCouponUpsertSchema.safeParse({
        code: "BAD_DATES",
        discountType: "FIXED_CENTS",
        discountValue: 5000,
        startsAt: "2026-06-10T00:00:00.000Z",
        endsAt: "2026-06-01T00:00:00.000Z",
      }).success,
    ).toBe(false);

    expect(
      loyaltyCouponUpsertSchema.safeParse({
        code: "INVALID CODE!",
        discountType: "FIXED_CENTS",
        discountValue: 5000,
      }).success,
    ).toBe(false);
  });

  it("validates loyalty program settings and manual points adjustment", () => {
    expect(
      loyaltyProgramUpsertSchema.parse({
        name: "Club Marea",
        earnCentsPerPoint: 1000,
        redeemCentsPerPoint: 100,
        minRedeemPoints: 50,
        pointsExpiryDays: 365,
        isActive: true,
      }).pointsExpiryDays,
    ).toBe(365);

    expect(
      adjustCustomerPointsSchema.safeParse({
        customerId: "cust_1",
        direction: "ADD",
        points: 0,
        reason: "Bono",
      }).success,
    ).toBe(false);
  });
});

describe("Delivery webhook payload & HMAC-SHA256 verification", () => {
  it("builds deterministic idempotency UUIDs and validates platform payloads", () => {
    const payload = deliveryWebhookPayloadSchema.parse({
      platform: "RAPPI",
      externalOrderId: "rp-99182",
      customerName: "Carlos Méndez",
      customerPhone: "+525511223344",
      deliveryAddress: "Colima 180, Roma Norte",
      items: [
        {
          skuOrName: "Aguachile Verde",
          qty: 2,
          unitPriceCents: 24500,
          notes: "Tostadas aparte",
        },
      ],
      isPrepaid: true,
    });

    expect(
      buildDeliveryOrderUuid(payload.platform, payload.externalOrderId),
    ).toBe("delivery:RAPPI:rp-99182");

    expect(
      deliveryWebhookPayloadSchema.safeParse({
        platform: "OTHER",
        externalOrderId: "1",
        customerName: "Test",
        items: [{ skuOrName: "Taco", qty: 1, unitPriceCents: 5000 }],
        isPrepaid: false,
      }).success,
    ).toBe(false);
  });

  it("verifies HMAC-SHA256 signatures in constant time and rejects tampering", () => {
    const secret = "cm-roma-delivery-webhook-secret-demo";
    const body = JSON.stringify({
      platform: "UBER",
      externalOrderId: "ub-4412",
      customerName: "Sofía León",
      items: [{ skuOrName: "Taco Baja", qty: 3, unitPriceCents: 9500 }],
      isPrepaid: true,
    });

    const hexSig = computeDeliveryWebhookSignature(body, secret);
    expect(verifyDeliveryWebhookSignature(body, hexSig, secret)).toBe(true);
    expect(verifyDeliveryWebhookSignature(body, `sha256=${hexSig}`, secret)).toBe(
      true,
    );
    expect(
      verifyDeliveryWebhookSignature(body, hexSig.toUpperCase(), secret),
    ).toBe(true);

    expect(
      verifyDeliveryWebhookSignature(`${body} `, hexSig, secret),
    ).toBe(false);
    expect(verifyDeliveryWebhookSignature(body, hexSig, "wrong-secret")).toBe(
      false,
    );
    expect(verifyDeliveryWebhookSignature(body, "deadbeef", secret)).toBe(
      false,
    );
    expect(verifyDeliveryWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyDeliveryWebhookSignature(body, hexSig, null)).toBe(false);
  });
});
