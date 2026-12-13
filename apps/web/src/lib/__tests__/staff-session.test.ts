import { beforeEach, describe, expect, it } from "vitest";
import {
  assertPinLoginRateLimit,
  clearPinLoginRateLimit,
  computePinLookupHash,
  getDefaultRouteForPosRole,
  mapPosRoleToMemberRole,
  PIN_RATE_LIMIT_MAX_ATTEMPTS,
  PIN_RATE_LIMIT_WINDOW_MS,
  PinLoginRateLimitError,
  recordPinLoginFailure,
  resetAllPinLoginRateLimits,
  signStaffSessionCookie,
  verifyStaffSessionCookie,
} from "../staff-session";

const TEST_SECRET = "test-staff-session-hmac-secret-at-least-32-chars";

describe("computePinLookupHash", () => {
  it("is deterministic for the same organizationId and PIN", () => {
    const first = computePinLookupHash("org_01", "1234", TEST_SECRET);
    const second = computePinLookupHash("org_01", "1234", TEST_SECRET);
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });

  it("isolates lookup digests across organizations and PIN values", () => {
    const orgA = computePinLookupHash("org_a", "1234", TEST_SECRET);
    const orgB = computePinLookupHash("org_b", "1234", TEST_SECRET);
    const otherPin = computePinLookupHash("org_a", "5678", TEST_SECRET);

    expect(orgA).not.toBe(orgB);
    expect(orgA).not.toBe(otherPin);
  });
});

describe("signStaffSessionCookie & verifyStaffSessionCookie", () => {
  const payload = {
    employeeId: "emp_01",
    organizationId: "org_01",
    locationId: "loc_01",
    sessionVersion: 2,
    exp: 1_700_043_200,
  };

  it("signs and verifies a valid payload before exp", () => {
    const token = signStaffSessionCookie(payload, TEST_SECRET);
    const verified = verifyStaffSessionCookie(
      token,
      TEST_SECRET,
      1_700_000_000 * 1000,
    );
    expect(verified).toEqual(payload);
  });

  it("rejects expired tokens", () => {
    const token = signStaffSessionCookie(payload, TEST_SECRET);
    const expired = verifyStaffSessionCookie(
      token,
      TEST_SECRET,
      1_700_043_200 * 1000,
    );
    expect(expired).toBeNull();
  });

  it("rejects tampered payloads, invalid signatures, and wrong secrets", () => {
    const token = signStaffSessionCookie(payload, TEST_SECRET);
    const [encodedPayload, signature] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...payload, sessionVersion: 1 }),
      "utf8",
    ).toString("base64url");

    expect(
      verifyStaffSessionCookie(
        `${tamperedPayload}.${signature}`,
        TEST_SECRET,
        1_700_000_000 * 1000,
      ),
    ).toBeNull();
    expect(
      verifyStaffSessionCookie(
        `${encodedPayload}.tampered-signature`,
        TEST_SECRET,
        1_700_000_000 * 1000,
      ),
    ).toBeNull();
    expect(
      verifyStaffSessionCookie(
        token,
        "another-staff-session-secret-with-32-plus-chars",
        1_700_000_000 * 1000,
      ),
    ).toBeNull();
  });
});

describe("POS role mapping & default routing", () => {
  it("maps EmployeePosRole to MemberRole consistently", () => {
    expect(mapPosRoleToMemberRole("MANAGER")).toBe("manager");
    expect(mapPosRoleToMemberRole("CASHIER")).toBe("cashier");
    expect(mapPosRoleToMemberRole("RESTRICTIVE")).toBe("waiter");
    expect(mapPosRoleToMemberRole("SUPERVISED")).toBe("waiter");
    expect(mapPosRoleToMemberRole("KITCHEN")).toBe("kitchen");
  });

  it("routes each EmployeePosRole to its default operational station", () => {
    expect(getDefaultRouteForPosRole("KITCHEN")).toBe("/cocina");
    expect(getDefaultRouteForPosRole("SUPERVISED")).toBe("/meseros");
    expect(getDefaultRouteForPosRole("RESTRICTIVE")).toBe("/meseros");
    expect(getDefaultRouteForPosRole("CASHIER")).toBe("/pos");
    expect(getDefaultRouteForPosRole("MANAGER")).toBe("/app");
  });
});

describe("assertPinLoginRateLimit", () => {
  beforeEach(() => {
    resetAllPinLoginRateLimits();
  });

  it("caps 10 failed attempts per 5 minutes and unlocks after window or reset", () => {
    const key = "org:org_01:127.0.0.1";
    const startMs = 1_700_000_000_000;

    for (let i = 0; i < PIN_RATE_LIMIT_MAX_ATTEMPTS; i += 1) {
      expect(assertPinLoginRateLimit(key, startMs + i * 1_000).remaining).toBe(
        PIN_RATE_LIMIT_MAX_ATTEMPTS - i,
      );
      recordPinLoginFailure(key, startMs + i * 1_000);
    }

    expect(() =>
      assertPinLoginRateLimit(key, startMs + 20_000),
    ).toThrow(PinLoginRateLimitError);

    expect(
      assertPinLoginRateLimit(
        "org:org_02:127.0.0.1",
        startMs + 20_000,
      ).remaining,
    ).toBe(PIN_RATE_LIMIT_MAX_ATTEMPTS);

    expect(
      assertPinLoginRateLimit(
        key,
        startMs + PIN_RATE_LIMIT_WINDOW_MS + 10_000,
      ).remaining,
    ).toBe(PIN_RATE_LIMIT_MAX_ATTEMPTS);

    recordPinLoginFailure(key, startMs + PIN_RATE_LIMIT_WINDOW_MS + 11_000);
    clearPinLoginRateLimit(key);
    expect(
      assertPinLoginRateLimit(key, startMs + PIN_RATE_LIMIT_WINDOW_MS + 12_000)
        .remaining,
    ).toBe(PIN_RATE_LIMIT_MAX_ATTEMPTS);
  });
});
