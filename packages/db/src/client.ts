import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __dolphinPrisma?: PrismaClient;
};

/**
 * Creates a standalone PrismaClient instance (useful for isolated tests or custom connection URLs).
 */
export function createPrismaClient(datasourceUrl?: string): PrismaClient {
  return new PrismaClient(
    datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : undefined,
  );
}

/**
 * Singleton base PrismaClient for auth, onboarding bootstrap, and privileged system operations.
 * Tenant-scoped operations should use `getTenantDb` or `withTenantTransaction`.
 */
export const prisma: PrismaClient =
  globalForPrisma.__dolphinPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__dolphinPrisma = prisma;
}
