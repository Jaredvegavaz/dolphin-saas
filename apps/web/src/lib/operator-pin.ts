import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";
import {
  EmployeePosRoleSchema,
  getTenantDb,
  type EmployeePosRole,
  type TenantContext,
} from "@dolphin/db";
import { z } from "zod";

export const OPERATOR_COOKIE_NAME = "dolphin_operator";
export const OPERATOR_COOKIE_TTL_SECONDS = 60 * 60 * 12;

const DEV_TEST_FALLBACK_SECRET =
  "dolphin-dev-operator-pin-hmac-secret-do-not-use-in-prod-000000";

export const OperatorCookiePayloadSchema = z.object({
  employeeId: z.string().min(1),
  organizationId: z.string().min(1),
  locationId: z.string().min(1),
  posRole: EmployeePosRoleSchema,
  issuedAt: z.number().int().positive(),
  expiresAt: z.number().int().positive(),
});

export type OperatorCookiePayload = z.infer<typeof OperatorCookiePayloadSchema>;

export interface ActiveOperator {
  employeeId: string;
  fullName: string;
  posRole: EmployeePosRole;
  locationId: string;
  badgeCode: string | null;
  /** The account of this person, when they also have one. */
  userId?: string | null;
}

function resolveSigningSecret(explicitSecret?: string): string {
  if (explicitSecret && explicitSecret.trim().length >= 16) {
    return explicitSecret.trim();
  }
  const fromEnv =
    process.env.OPERATOR_PIN_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "OPERATOR_PIN_SECRET or BETTER_AUTH_SECRET is required in production.",
    );
  }
  return DEV_TEST_FALLBACK_SECRET;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function computeSignature(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export async function hashEmployeePin(pin: string): Promise<string> {
  return argon2Hash(pin, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyEmployeePin(
  pinHash: string,
  pin: string,
): Promise<boolean> {
  if (!pinHash || !pin) {
    return false;
  }
  try {
    return await argon2Verify(pinHash, pin);
  } catch {
    return false;
  }
}

export function signOperatorToken(
  payload: OperatorCookiePayload,
  secret?: string,
): string {
  const parsed = OperatorCookiePayloadSchema.parse(payload);
  const resolvedSecret = resolveSigningSecret(secret);
  const encodedPayload = encodeBase64Url(JSON.stringify(parsed));
  const signature = computeSignature(encodedPayload, resolvedSecret);
  return `${encodedPayload}.${signature}`;
}

export function verifyOperatorToken(
  token: string,
  secret?: string,
  nowMs: number = Date.now(),
): OperatorCookiePayload | null {
  if (!token || typeof token !== "string") {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  let expectedSignature: string;
  try {
    expectedSignature = computeSignature(
      encodedPayload,
      resolveSigningSecret(secret),
    );
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const rawJson = decodeBase64Url(encodedPayload);
    const parsed = OperatorCookiePayloadSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) {
      return null;
    }
    if (parsed.data.expiresAt <= Math.floor(nowMs / 1000)) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export async function setOperatorCookie(input: {
  employeeId: string;
  organizationId: string;
  locationId: string;
  posRole: EmployeePosRole;
}): Promise<void> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + OPERATOR_COOKIE_TTL_SECONDS;
  const token = signOperatorToken({
    ...input,
    issuedAt,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(OPERATOR_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OPERATOR_COOKIE_TTL_SECONDS,
  });
}

export async function clearOperatorCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OPERATOR_COOKIE_NAME);
}

export async function getVerifiedOperator(
  ctx: TenantContext,
): Promise<ActiveOperator | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(OPERATOR_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }

  const verified = verifyOperatorToken(rawToken);
  if (!verified || verified.organizationId !== ctx.organizationId) {
    return null;
  }

  const db = getTenantDb(ctx);
  const employee = await db.employee.findFirst({
    where: {
      id: verified.employeeId,
      isActive: true,
    },
    select: {
      id: true,
      fullName: true,
      posRole: true,
      locationId: true,
      badgeCode: true,
      userId: true,
    },
  });

  if (!employee) {
    return null;
  }

  return {
    employeeId: employee.id,
    fullName: employee.fullName,
    posRole: employee.posRole,
    locationId: employee.locationId,
    badgeCode: employee.badgeCode,
    userId: employee.userId,
  };
}
