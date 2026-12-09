import { AsyncLocalStorage } from "node:async_hooks";
import { type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./client";
import {
  assertLocationOwnership,
  assertUpdateDataSafe,
  assertWhereOrgMatches,
  extractExplicitOrgIdFromWhere,
  extractLocationIdFromData,
  findRecordSummary,
  isPlainObject,
  isTenantScopedModel,
  sanitizeCreateItem,
  scopeWhere,
  TenantContextSchema,
  TenantIsolationError,
  unwrapUniqueWhere,
  type QueryClientLike,
  type TenantContext,
} from "./tenant-guards";

export {
  TenantContextSchema,
  TenantIsolationError,
  type TenantContext,
} from "./tenant-guards";

const READ_MANY_OPS = new Set<string>([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "count",
  "aggregate",
  "groupBy",
]);

const UNIQUE_READ_OPS = new Set<string>(["findUnique", "findUniqueOrThrow"]);

interface TenantExtensionHandle {
  client: ReturnType<typeof createExtendedClient>;
  txStorage: AsyncLocalStorage<QueryClientLike>;
  parsedContext: z.infer<typeof TenantContextSchema>;
}

function createExtendedClient(
  baseClient: PrismaClient,
  organizationId: string,
  txStorage: AsyncLocalStorage<QueryClientLike>,
) {
  const getActiveClient = (): QueryClientLike =>
    txStorage.getStore() ?? baseClient;

  return baseClient.$extends({
    name: "dolphin-tenant-isolation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!isTenantScopedModel(model)) {
            return query(args);
          }

          const rawArgs: unknown = args;
          const mutableArgs: Record<string, unknown> = isPlainObject(rawArgs)
            ? { ...rawArgs }
            : {};

          if (READ_MANY_OPS.has(operation)) {
            mutableArgs.where = scopeWhere(mutableArgs.where, organizationId);
            return query(mutableArgs);
          }

          if (UNIQUE_READ_OPS.has(operation)) {
            const explicitOrg = extractExplicitOrgIdFromWhere(mutableArgs.where);
            if (explicitOrg !== undefined && explicitOrg !== organizationId) {
              if (operation === "findUniqueOrThrow") {
                throw new TenantIsolationError(
                  `${model} record not found in organization "${organizationId}"`,
                );
              }
              return null;
            }

            const originalSelect = isPlainObject(mutableArgs.select)
              ? { ...mutableArgs.select }
              : undefined;
            const addedOrgToSelect =
              originalSelect !== undefined &&
              originalSelect.organizationId !== true;

            if (addedOrgToSelect) {
              mutableArgs.select = { ...originalSelect, organizationId: true };
            }

            const originalOmit = isPlainObject(mutableArgs.omit)
              ? { ...mutableArgs.omit }
              : undefined;
            const removedOrgFromOmit = originalOmit?.organizationId === true;
            if (removedOrgFromOmit && originalOmit) {
              const nextOmit = { ...originalOmit };
              delete nextOmit.organizationId;
              mutableArgs.omit = nextOmit;
            }

            const result = await query(mutableArgs);
            if (result === null || !isPlainObject(result)) {
              return result;
            }

            const resultOrgId =
              "organizationId" in result ? result.organizationId : undefined;
            if (resultOrgId !== organizationId) {
              if (operation === "findUniqueOrThrow") {
                throw new TenantIsolationError(
                  `${model} record not found in organization "${organizationId}"`,
                );
              }
              return null;
            }

            if (addedOrgToSelect || removedOrgFromOmit) {
              return Object.fromEntries(
                Object.entries(result).filter(
                  ([key]) => key !== "organizationId",
                ),
              );
            }
            return result;
          }

          if (operation === "create") {
            const sanitized = sanitizeCreateItem(
              mutableArgs.data,
              organizationId,
            );
            if (model !== "Location") {
              const locId = extractLocationIdFromData(sanitized);
              if (locId !== undefined) {
                await assertLocationOwnership(
                  getActiveClient(),
                  [locId],
                  organizationId,
                );
              }
            }
            mutableArgs.data = sanitized;
            return query(mutableArgs);
          }

          if (
            operation === "createMany" ||
            operation === "createManyAndReturn"
          ) {
            const rawData = mutableArgs.data;
            const items = Array.isArray(rawData)
              ? rawData.map((entry) =>
                  sanitizeCreateItem(entry, organizationId),
                )
              : [sanitizeCreateItem(rawData, organizationId)];

            if (model !== "Location") {
              const locIds = items
                .map(extractLocationIdFromData)
                .filter((id): id is string => id !== undefined);
              if (locIds.length > 0) {
                await assertLocationOwnership(
                  getActiveClient(),
                  locIds,
                  organizationId,
                );
              }
            }

            mutableArgs.data = Array.isArray(rawData) ? items : items[0];
            return query(mutableArgs);
          }

          if (
            operation === "updateMany" ||
            operation === "updateManyAndReturn" ||
            operation === "deleteMany"
          ) {
            if (operation !== "deleteMany") {
              assertUpdateDataSafe(mutableArgs.data, organizationId);
              if (model !== "Location" && isPlainObject(mutableArgs.data)) {
                const locId = extractLocationIdFromData(mutableArgs.data);
                if (locId !== undefined) {
                  await assertLocationOwnership(
                    getActiveClient(),
                    [locId],
                    organizationId,
                  );
                }
              }
            }
            mutableArgs.where = scopeWhere(mutableArgs.where, organizationId);
            return query(mutableArgs);
          }

          if (operation === "update" || operation === "delete") {
            assertWhereOrgMatches(mutableArgs.where, organizationId);
            if (operation === "update") {
              assertUpdateDataSafe(mutableArgs.data, organizationId);
              if (model !== "Location" && isPlainObject(mutableArgs.data)) {
                const locId = extractLocationIdFromData(mutableArgs.data);
                if (locId !== undefined) {
                  await assertLocationOwnership(
                    getActiveClient(),
                    [locId],
                    organizationId,
                  );
                }
              }
            }

            const owned = await findRecordSummary(
              getActiveClient(),
              model,
              scopeWhere(unwrapUniqueWhere(mutableArgs.where), organizationId),
            );
            if (!owned) {
              throw new TenantIsolationError(
                `${model} record not found in organization "${organizationId}"`,
              );
            }

            mutableArgs.where = { id: owned.id };
            return query(mutableArgs);
          }

          if (operation === "upsert") {
            assertWhereOrgMatches(mutableArgs.where, organizationId);
            const sanitizedCreate = sanitizeCreateItem(
              mutableArgs.create,
              organizationId,
            );
            assertUpdateDataSafe(mutableArgs.update, organizationId);

            if (model !== "Location") {
              const locIds: string[] = [];
              const createLoc = extractLocationIdFromData(sanitizedCreate);
              if (createLoc !== undefined) locIds.push(createLoc);
              if (isPlainObject(mutableArgs.update)) {
                const updateLoc = extractLocationIdFromData(mutableArgs.update);
                if (updateLoc !== undefined) locIds.push(updateLoc);
              }
              if (locIds.length > 0) {
                await assertLocationOwnership(
                  getActiveClient(),
                  locIds,
                  organizationId,
                );
              }
            }

            const existingUnscoped = await findRecordSummary(
              getActiveClient(),
              model,
              unwrapUniqueWhere(mutableArgs.where),
            );
            if (
              existingUnscoped !== null &&
              existingUnscoped.organizationId !== organizationId
            ) {
              throw new TenantIsolationError(
                `Cross-tenant upsert denied for ${model} "${existingUnscoped.id}"`,
              );
            }

            mutableArgs.create = sanitizedCreate;
            return query(mutableArgs);
          }

          return query(mutableArgs);
        },
      },
    },
  });
}

function buildTenantHandle(
  ctx: TenantContext,
  baseClient: PrismaClient = prisma,
): TenantExtensionHandle {
  const parsedContext = TenantContextSchema.parse(ctx);
  const txStorage = new AsyncLocalStorage<QueryClientLike>();
  const client = createExtendedClient(
    baseClient,
    parsedContext.organizationId,
    txStorage,
  );
  return { client, txStorage, parsedContext };
}

export type TenantDbClient = ReturnType<typeof createExtendedClient>;

export type TenantTxClient = Parameters<
  Parameters<TenantDbClient["$transaction"]>[0]
>[0];

/**
 * Returns a tenant-scoped Prisma client that enforces `organizationId` isolation
 * across all queries and mutations on tenant-owned models.
 */
export function getTenantDb(
  ctx: TenantContext,
  baseClient: PrismaClient = prisma,
): TenantDbClient {
  return buildTenantHandle(ctx, baseClient).client;
}

/**
 * Executes `fn` inside a PostgreSQL transaction with both the Prisma tenant extension
 * AND PostgreSQL Row-Level Security (`SET LOCAL ROLE dolphin_app` + `app.current_organization_id`).
 */
export async function withTenantTransaction<T>(
  ctx: TenantContext,
  fn: (tx: TenantTxClient) => Promise<T>,
  baseClient: PrismaClient = prisma,
): Promise<T> {
  const { client, txStorage, parsedContext } = buildTenantHandle(
    ctx,
    baseClient,
  );

  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${parsedContext.organizationId}, true)`;
    await tx.$executeRaw`SELECT set_config('app.current_location_id', ${parsedContext.locationId ?? ""}, true)`;
    await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;

    return txStorage.run(tx as unknown as QueryClientLike, () => fn(tx));
  });
}
