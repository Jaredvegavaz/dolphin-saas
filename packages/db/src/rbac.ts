import type { EmployeePosRole } from "@prisma/client";
import { z } from "zod";

export const MEMBER_ROLES = [
  "owner",
  "admin",
  "manager",
  "cashier",
  "waiter",
  "kitchen",
] as const;

export type MemberRole = (typeof MEMBER_ROLES)[number];

export const MemberRoleSchema = z.enum(MEMBER_ROLES);

export const EMPLOYEE_POS_ROLES = [
  "MANAGER",
  "CASHIER",
  "RESTRICTIVE",
  "SUPERVISED",
  "KITCHEN",
] as const satisfies readonly EmployeePosRole[];

export const EmployeePosRoleSchema = z.enum(EMPLOYEE_POS_ROLES);

export const PERMISSIONS = [
  "canManageCatalog",
  "canOpenCloseShift",
  "canVoidOrDiscount",
  "canTakeOrders",
  "canSettlePayments",
  "canAccessKitchenOnly",
  "canManageTeam",
  "canManageFinance",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export type PermissionSet = Record<PermissionKey, boolean>;

const NO_PERMISSIONS: PermissionSet = {
  canManageCatalog: false,
  canOpenCloseShift: false,
  canVoidOrDiscount: false,
  canTakeOrders: false,
  canSettlePayments: false,
  canAccessKitchenOnly: false,
  canManageTeam: false,
  canManageFinance: false,
};

function buildPermissions(overrides: Partial<PermissionSet>): PermissionSet {
  return {
    ...NO_PERMISSIONS,
    ...overrides,
  };
}

export const MEMBER_ROLE_PERMISSIONS: Record<MemberRole, PermissionSet> = {
  owner: buildPermissions({
    canManageCatalog: true,
    canOpenCloseShift: true,
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
    canManageTeam: true,
    canManageFinance: true,
  }),
  admin: buildPermissions({
    canManageCatalog: true,
    canOpenCloseShift: true,
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
    canManageTeam: true,
    canManageFinance: true,
  }),
  manager: buildPermissions({
    canManageCatalog: true,
    canOpenCloseShift: true,
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
  }),
  cashier: buildPermissions({
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
  }),
  waiter: buildPermissions({
    canTakeOrders: true,
  }),
  kitchen: buildPermissions({
    canAccessKitchenOnly: true,
  }),
};

export const POS_ROLE_PERMISSIONS: Record<EmployeePosRole, PermissionSet> = {
  MANAGER: buildPermissions({
    canManageCatalog: true,
    canOpenCloseShift: true,
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
  }),
  CASHIER: buildPermissions({
    canVoidOrDiscount: true,
    canTakeOrders: true,
    canSettlePayments: true,
  }),
  RESTRICTIVE: buildPermissions({
    canTakeOrders: true,
    canSettlePayments: true,
  }),
  SUPERVISED: buildPermissions({
    canTakeOrders: true,
  }),
  KITCHEN: buildPermissions({
    canAccessKitchenOnly: true,
  }),
};

export class PermissionDeniedError extends Error {
  readonly code = "FORBIDDEN" as const;
  readonly permission: PermissionKey;
  readonly role: string;

  constructor(role: string, permission: PermissionKey) {
    super(`Role "${role}" lacks permission "${permission}"`);
    this.name = "PermissionDeniedError";
    this.role = role;
    this.permission = permission;
  }
}

/**
 * Parses Better Auth's single or comma-separated role string into valid Dolphin MemberRoles.
 */
export function parseMemberRoles(role: string): MemberRole[] {
  const tokens = role
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const validRoles: MemberRole[] = [];
  for (const token of tokens) {
    const parsed = MemberRoleSchema.safeParse(token);
    if (parsed.success) {
      validRoles.push(parsed.data);
    }
  }
  return validRoles;
}

export function getMemberPermissions(role: string): PermissionSet {
  const roles = parseMemberRoles(role);
  if (roles.length === 0) {
    return { ...NO_PERMISSIONS };
  }

  const combined = { ...NO_PERMISSIONS };
  for (const memberRole of roles) {
    const matrix = MEMBER_ROLE_PERMISSIONS[memberRole];
    for (const permission of PERMISSIONS) {
      if (matrix[permission]) {
        combined[permission] = true;
      }
    }
  }

  // Kitchen-only flag applies solely when all assigned roles are kitchen-only
  combined.canAccessKitchenOnly = roles.every((r) => r === "kitchen");
  return combined;
}

export function hasMemberPermission(
  role: string,
  permission: PermissionKey,
): boolean {
  return getMemberPermissions(role)[permission];
}

export function getPosPermissions(posRole: EmployeePosRole): PermissionSet {
  return { ...POS_ROLE_PERMISSIONS[posRole] };
}

export function hasPosPermission(
  posRole: EmployeePosRole,
  permission: PermissionKey,
): boolean {
  return POS_ROLE_PERMISSIONS[posRole][permission];
}

export function assertMemberPermission(
  role: string,
  permission: PermissionKey,
): void {
  if (!hasMemberPermission(role, permission)) {
    throw new PermissionDeniedError(role, permission);
  }
}

export function assertPosPermission(
  posRole: EmployeePosRole,
  permission: PermissionKey,
): void {
  if (!hasPosPermission(posRole, permission)) {
    throw new PermissionDeniedError(posRole, permission);
  }
}

export const rbac = {
  MEMBER_ROLES,
  EMPLOYEE_POS_ROLES,
  PERMISSIONS,
  MEMBER_ROLE_PERMISSIONS,
  POS_ROLE_PERMISSIONS,
  MemberRoleSchema,
  EmployeePosRoleSchema,
  parseMemberRoles,
  getMemberPermissions,
  hasMemberPermission,
  getPosPermissions,
  hasPosPermission,
  assertMemberPermission,
  assertPosPermission,
} as const;
