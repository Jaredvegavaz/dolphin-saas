import { createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateRequestDetails } from "web-push";
import { readyAlertDeviceSchema } from "@/schemas/ready-alerts";
import { resolveAlertSupport } from "../ready-alerts/device-alerts";
import { getPushKeys, getPushSubject } from "../ready-alerts/push-keys";
import { describeReadyOrder, pickAlertDevices } from "../ready-alerts/ready-alert";

const SECRET = "0123456789abcdef0123456789abcdef";
const ana = { employeeId: "ana", userId: null };
const luis = { employeeId: "luis", userId: null };
const owner = { employeeId: null, userId: "owner" };
const everyone = [ana, luis, owner];

describe("pickAlertDevices", () => {
  const fromAna = { operatorEmployeeId: "ana", createdByUserId: "owner" };

  it("rings for who opened the table, and for everybody when that phone is missing", () => {
    expect(pickAlertDevices(everyone, "TABLE_WAITER", fromAna)).toEqual([ana]);
    expect(pickAlertDevices([luis, owner], "TABLE_WAITER", fromAna)).toEqual([luis, owner]);
  });

  it("knows an account without PIN, and rings everybody for an online order", () => {
    const fromOwner = { operatorEmployeeId: null, createdByUserId: "owner" };
    expect(pickAlertDevices(everyone, "TABLE_WAITER", fromOwner)).toEqual([owner]);
    const online = { operatorEmployeeId: null, createdByUserId: null };
    expect(pickAlertDevices(everyone, "TABLE_WAITER", online)).toEqual(everyone);
  });

  it("follows what the owner chose", () => {
    expect(pickAlertDevices(everyone, "ALL_WAITERS", fromAna)).toEqual(everyone);
    expect(pickAlertDevices(everyone, "OFF", fromAna)).toEqual([]);
  });
});

describe("describeReadyOrder", () => {
  const order = {
    id: "order1",
    dailyFolio: 12,
    serviceType: "DINE_IN" as const,
    tableName: "Mesa 4",
    hasAllergy: false,
    dishes: [{ name: "Tacos Gobernador", qty: 2 }],
  };

  it("says where it goes and what it is", () => {
    expect(describeReadyOrder(order)).toMatchObject({
      title: "Listo: Mesa 4",
      body: "2 Tacos Gobernador",
      tag: "ready-order1",
    });
    expect(
      describeReadyOrder({ ...order, tableName: null, serviceType: "TAKEOUT" }).title,
    ).toBe("Listo: Para llevar 12");
  });

  it("puts the allergy first and shortens long orders", () => {
    const dishes = Array.from({ length: 8 }, (_, i) => ({ name: `Platillo ${i + 1}`, qty: 1 }));
    const { body } = describeReadyOrder({ ...order, hasAllergy: true, dishes });
    expect(body).toMatch(/^Alergia en la mesa\. 1 Platillo 1, /);
    expect(body).toMatch(/, y 2 más$/);
  });
});

describe("push keys", () => {
  it("signs with a pair that always comes out the same from the server's secret", () => {
    const keys = getPushKeys(SECRET);
    if (!keys) throw new Error("no keys");
    expect(getPushKeys(SECRET)).toEqual(keys);
    expect(getPushKeys(`${SECRET}x`)).not.toEqual(keys);
    expect(getPushKeys("short")).toBeNull();

    const phone = getPushKeys("the phone has its own pair of keys")?.publicKey ?? "";
    const request = generateRequestDetails(
      {
        endpoint: "https://web.push.apple.com/abc",
        keys: { p256dh: phone, auth: Buffer.alloc(16, 1).toString("base64url") },
      },
      "secret dish",
      {
        vapidDetails: { subject: "https://dolphin.example", ...keys },
        TTL: 600,
        urgency: "high",
        timeout: 1_000,
      },
    );
    expect(request.body.toString("latin1")).not.toContain("secret dish");
    const [, token = "", key] = /t=([^,]+), k=(.+)$/.exec(String(request.headers.Authorization)) ?? [];
    expect(key).toBe(keys.publicKey);
    const [head, payload, signature = ""] = token.split(".");
    const point = Buffer.from(keys.publicKey, "base64url");
    const publicKey = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: point.subarray(1, 33).toString("base64url"),
        y: point.subarray(33).toString("base64url"),
      },
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${head}.${payload}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
  });

  it("never gives Apple an address it rejects", () => {
    expect(getPushSubject("https://dolphin.example")).toBe("https://dolphin.example");
    expect(getPushSubject("http://localhost:3000")).toMatch(/^https:/);
  });
});

describe("readyAlertDeviceSchema", () => {
  const device = {
    p256dh: Buffer.alloc(65, 4).toString("base64url"),
    auth: Buffer.alloc(16, 1).toString("base64url"),
  };
  const accepts = (endpoint: string) =>
    readyAlertDeviceSchema.safeParse({ ...device, endpoint }).success;

  it("only lets the server call the services of the phone makers", () => {
    expect(accepts("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(accepts("https://web.push.apple.com/abc")).toBe(true);
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://localhost/admin",
      "https://169.254.169.254/latest",
      "https://evil.example/fcm.googleapis.com",
      "https://push.apple.com.evil.example/abc",
      "https://fcm.googleapis.com@evil.example/abc",
      "https://fcm.googleapis.com:8443/abc",
    ]) {
      expect(accepts(endpoint), endpoint).toBe(false);
    }
  });
});

describe("resolveAlertSupport", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
  const base = { userAgent: iphone, touchPoints: 5, isInstalled: false, hasPush: false };

  it("tells each phone what it is missing", () => {
    expect(resolveAlertSupport(base)).toBe("needs-install");
    expect(resolveAlertSupport({ ...base, isInstalled: true })).toBe("needs-update");
    expect(resolveAlertSupport({ ...base, isInstalled: true, hasPush: true })).toBe("available");
    expect(resolveAlertSupport({ ...base, userAgent: "Macintosh" })).toBe("needs-install");
    expect(resolveAlertSupport({ ...base, userAgent: "Macintosh", touchPoints: 0 })).toBe(
      "unsupported",
    );
    expect(resolveAlertSupport({ ...base, userAgent: "Android", hasPush: true })).toBe("available");
  });
});
