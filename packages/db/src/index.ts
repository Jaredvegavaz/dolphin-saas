import { createId } from "@paralleldrive/cuid2";
import { z } from "zod";

export { createId } from "@paralleldrive/cuid2";
export {
  EmployeePosRole,
  Prisma,
  PrismaClient,
  TaxZone,
} from "@prisma/client";
export type {
  Account,
  AuditLog,
  Employee,
  HealthCheck,
  Invitation,
  Location,
  Member,
  Organization,
  Session,
  User,
  Verification,
} from "@prisma/client";

export { createPrismaClient, prisma } from "./client";
export {
  assertMemberPermission,
  assertPosPermission,
  EMPLOYEE_POS_ROLES,
  EmployeePosRoleSchema,
  getMemberPermissions,
  getPosPermissions,
  hasMemberPermission,
  hasPosPermission,
  MEMBER_ROLE_PERMISSIONS,
  MEMBER_ROLES,
  MemberRoleSchema,
  parseMemberRoles,
  PermissionDeniedError,
  PERMISSIONS,
  POS_ROLE_PERMISSIONS,
  rbac,
} from "./rbac";
export type { MemberRole, PermissionKey, PermissionSet } from "./rbac";
export { DEMO_ORGANIZATION_SLUG, seedDemoData } from "./seed";
export type { SeedResult } from "./seed";
export {
  getTenantDb,
  TenantContextSchema,
  TenantIsolationError,
  withTenantTransaction,
} from "./tenant";
export type {
  TenantContext,
  TenantDbClient,
  TenantTxClient,
} from "./tenant";

export const HealthCheckInputSchema = z.object({
  status: z.string().min(1).default("ok"),
});

export function newId(): string {
  return createId();
}
