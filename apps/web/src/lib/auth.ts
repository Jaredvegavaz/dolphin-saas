import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import {
  adminAc,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";
import { createId, prisma } from "@dolphin/db";

const DEV_BUILD_FALLBACK_SECRET =
  "dolphin-local-dev-secret-replace-in-production-0000000000000000";

function resolveAuthSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !isBuildPhase) {
    throw new Error(
      "BETTER_AUTH_SECRET must be configured in production runtime.",
    );
  }
  return DEV_BUILD_FALLBACK_SECRET;
}

/** A preview answers on two addresses: its branch and that exact build. */
function resolvePreviewOrigins(): string[] {
  if (process.env.VERCEL_ENV !== "preview") return [];
  return [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL]
    .filter((host) => host !== undefined && host !== "")
    .map((host) => `https://${host}`);
}

function resolveBaseUrl(): string {
  return (
    process.env.BETTER_AUTH_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    resolvePreviewOrigins()[0] ??
    "http://localhost:3000"
  );
}

export const auth = betterAuth({
  appName: "Dolphin",
  baseURL: resolveBaseUrl(),
  trustedOrigins: resolvePreviewOrigins(),
  secret: resolveAuthSecret(),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  // Accounts are created and opened only through `actions/auth.ts`, which checks the
  // invitation code and the attempt limits. These HTTP routes would skip both.
  disabledPaths: ["/sign-up/email", "/sign-in/email", "/organization/create"],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    additionalFields: {
      activeLocationId: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  advanced: {
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
    database: {
      generateId: () => createId(),
    },
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: false,
      creatorRole: "owner",
      roles: {
        owner: ownerAc,
        admin: adminAc,
        manager: memberAc,
        cashier: memberAc,
        waiter: memberAc,
        kitchen: memberAc,
      },
      schema: {
        organization: {
          additionalFields: {
            currencyCode: {
              type: "string",
              required: false,
            },
            timezone: {
              type: "string",
              required: false,
            },
            onboardingCompleted: {
              type: "boolean",
              required: false,
            },
          },
        },
      },
    }),
    nextCookies(),
  ],
});

export type ServerAuth = typeof auth;
