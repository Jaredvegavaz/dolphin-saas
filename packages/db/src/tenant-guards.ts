import { z } from "zod";
import { type MemberRole } from "./rbac";
import {
  COMPOUND_UNIQUE_KEYS,
  SUMMARY_FINDERS,
  TENANT_SCOPED_MODELS,
  type QueryClientLike,
  type RecordSummary,
  type TenantScopedModel,
} from "./tenant-models";

export type { QueryClientLike, TenantScopedModel } from "./tenant-models";

export const TenantContextSchema = z.object({
  organizationId: z.string().min(1, "organizationId is required"),
  locationId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  role: z.string().min(1).optional(),
});

export interface TenantContext {
  organizationId: string;
  locationId?: string;
  userId?: string;
  role?: MemberRole | (string & {});
}

export class TenantIsolationError extends Error {
  readonly code = "TENANT_ISOLATION_VIOLATION" as const;

  constructor(message: string) {
    super(message);
    this.name = "TenantIsolationError";
  }
}

export function isTenantScopedModel(
  model: string | undefined,
): model is TenantScopedModel {
  return model !== undefined && TENANT_SCOPED_MODELS.has(model);
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function scopeWhere(
  existingWhere: unknown,
  organizationId: string,
): Record<string, unknown> {
  if (
    !isPlainObject(existingWhere) ||
    Object.keys(existingWhere).length === 0
  ) {
    return { organizationId };
  }
  return {
    AND: [existingWhere, { organizationId }],
  };
}

export function unwrapUniqueWhere(where: unknown): Record<string, unknown> {
  if (!isPlainObject(where)) {
    return {};
  }
  const unwrapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(where)) {
    if (COMPOUND_UNIQUE_KEYS.has(key) && isPlainObject(value)) {
      Object.assign(unwrapped, value);
    } else {
      unwrapped[key] = value;
    }
  }
  return unwrapped;
}

export function extractExplicitOrgIdFromWhere(
  where: unknown,
): string | undefined {
  if (!isPlainObject(where)) {
    return undefined;
  }
  if (typeof where.organizationId === "string") {
    return where.organizationId;
  }
  for (const key of COMPOUND_UNIQUE_KEYS) {
    const nested = where[key];
    if (isPlainObject(nested) && typeof nested.organizationId === "string") {
      return nested.organizationId;
    }
  }
  return undefined;
}

export function assertWhereOrgMatches(
  where: unknown,
  organizationId: string,
): void {
  const explicitOrgId = extractExplicitOrgIdFromWhere(where);
  if (explicitOrgId !== undefined && explicitOrgId !== organizationId) {
    throw new TenantIsolationError(
      `Cross-tenant query denied: expected organization "${organizationId}", got "${explicitOrgId}"`,
    );
  }
}

function assertRelationConnectMatches(
  data: Record<string, unknown>,
  organizationId: string,
): void {
  const orgRelation = data.organization;
  if (!isPlainObject(orgRelation)) {
    return;
  }
  const connect = orgRelation.connect;
  if (isPlainObject(connect) && typeof connect.id === "string") {
    if (connect.id !== organizationId) {
      throw new TenantIsolationError(
        `Cross-tenant relation connect denied for organization "${connect.id}"`,
      );
    }
  }
  if ("create" in orgRelation || "connectOrCreate" in orgRelation) {
    throw new TenantIsolationError(
      "Nested organization creation is forbidden inside a tenant-scoped client",
    );
  }
}

export function sanitizeCreateItem(
  item: unknown,
  organizationId: string,
): Record<string, unknown> {
  if (!isPlainObject(item)) {
    throw new TenantIsolationError("Create payload must be an object");
  }
  assertRelationConnectMatches(item, organizationId);

  if (
    item.organizationId !== undefined &&
    item.organizationId !== organizationId
  ) {
    throw new TenantIsolationError(
      `Cross-tenant create denied: expected organization "${organizationId}", got "${String(item.organizationId)}"`,
    );
  }

  return {
    ...item,
    organizationId,
  };
}

export function assertUpdateDataSafe(
  data: unknown,
  organizationId: string,
): void {
  if (!isPlainObject(data)) {
    return;
  }
  assertRelationConnectMatches(data, organizationId);

  const rawOrgField = data.organizationId;
  if (typeof rawOrgField === "string" && rawOrgField !== organizationId) {
    throw new TenantIsolationError(
      `Cross-tenant organizationId reassignment denied: "${rawOrgField}"`,
    );
  }
  if (
    isPlainObject(rawOrgField) &&
    typeof rawOrgField.set === "string" &&
    rawOrgField.set !== organizationId
  ) {
    throw new TenantIsolationError(
      `Cross-tenant organizationId reassignment denied: "${rawOrgField.set}"`,
    );
  }
}

export function extractLocationIdFromData(
  data: Record<string, unknown>,
): string | undefined {
  if (typeof data.locationId === "string") {
    return data.locationId;
  }
  if (
    isPlainObject(data.locationId) &&
    typeof data.locationId.set === "string"
  ) {
    return data.locationId.set;
  }
  if (
    isPlainObject(data.location) &&
    isPlainObject(data.location.connect) &&
    typeof data.location.connect.id === "string"
  ) {
    return data.location.connect.id;
  }
  return undefined;
}

export async function findRecordSummary(
  client: QueryClientLike,
  model: TenantScopedModel,
  where: Record<string, unknown>,
): Promise<RecordSummary> {
  return SUMMARY_FINDERS[model](client, where);
}

export async function assertLocationOwnership(
  client: QueryClientLike,
  locationIds: string[],
  organizationId: string,
): Promise<void> {
  const uniqueIds = [...new Set(locationIds)];
  for (const locationId of uniqueIds) {
    const owned = await client.location.findFirst({
      where: { id: locationId, organizationId },
      select: { id: true },
    });
    if (!owned) {
      throw new TenantIsolationError(
        `Location "${locationId}" does not belong to organization "${organizationId}"`,
      );
    }
  }
}

export const assertEmployeeLocationOwnership = assertLocationOwnership;
