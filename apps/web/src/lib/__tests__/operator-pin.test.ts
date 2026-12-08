import { describe, expect, it } from "vitest";
import {
  hashEmployeePin,
  signOperatorToken,
  verifyEmployeePin,
  verifyOperatorToken,
} from "../operator-pin";

const TEST_SECRET = "test-operator-hmac-secret-at-least-32-chars";

describe("operator PIN argon2 hashing", () => {
  it("hashes and verifies 4-to-6 digit PINs using Argon2id", async () => {
    const hash = await hashEmployeePin("2580");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyEmployeePin(hash, "2580")).toBe(true);
    expect(await verifyEmployeePin(hash, "9999")).toBe(false);
  });
});

describe("operator cookie HMAC token", () => {
  const basePayload = {
    employeeId: "emp_01",
    organizationId: "org_01",
    locationId: "loc_01",
    posRole: "CASHIER" as const,
    issuedAt: 1_700_000_000,
    expiresAt: 1_700_043_200,
  };

  it("signs and verifies a valid token before expiry", () => {
    const token = signOperatorToken(basePayload, TEST_SECRET);
    const verified = verifyOperatorToken(
      token,
      TEST_SECRET,
      1_700_001_000 * 1000,
    );
    expect(verified).toEqual(basePayload);
  });

  it("rejects expired tokens", () => {
    const token = signOperatorToken(basePayload, TEST_SECRET);
    const expired = verifyOperatorToken(
      token,
      TEST_SECRET,
      1_700_050_000 * 1000,
    );
    expect(expired).toBeNull();
  });

  it("rejects tampered payloads or wrong secrets", () => {
    const token = signOperatorToken(basePayload, TEST_SECRET);
    const [payloadPart, sigPart] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...basePayload, posRole: "MANAGER" }),
      "utf8",
    ).toString("base64url");

    expect(
      verifyOperatorToken(
        `${tamperedPayload}.${sigPart}`,
        TEST_SECRET,
        1_700_001_000 * 1000,
      ),
    ).toBeNull();
    expect(
      verifyOperatorToken(
        `${payloadPart}.invalid-signature`,
        TEST_SECRET,
        1_700_001_000 * 1000,
      ),
    ).toBeNull();
    expect(
      verifyOperatorToken(
        token,
        "different-secret-value-at-least-32-chars",
        1_700_001_000 * 1000,
      ),
    ).toBeNull();
  });
});
