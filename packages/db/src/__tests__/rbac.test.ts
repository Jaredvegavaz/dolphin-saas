import { EmployeePosRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  assertMemberPermission,
  assertPosPermission,
  getMemberPermissions,
  getPosPermissions,
  hasMemberPermission,
  hasPosPermission,
  PermissionDeniedError,
  rbac,
} from "../rbac";

describe("rbac permission matrices", () => {
  it("grants expected permissions for every SaaS MemberRole", () => {
    expect(getMemberPermissions("owner")).toEqual({
      canManageCatalog: true,
      canOpenCloseShift: true,
      canVoidOrDiscount: true,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: true,
      canManageFinance: true,
    });

    expect(getMemberPermissions("admin")).toEqual(getMemberPermissions("owner"));

    expect(getMemberPermissions("manager")).toEqual({
      canManageCatalog: true,
      canOpenCloseShift: true,
      canVoidOrDiscount: true,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getMemberPermissions("cashier")).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: true,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getMemberPermissions("waiter")).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: false,
      canTakeOrders: true,
      canSettlePayments: false,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getMemberPermissions("kitchen")).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: false,
      canTakeOrders: false,
      canSettlePayments: false,
      canAccessKitchenOnly: true,
      canManageTeam: false,
      canManageFinance: false,
    });
  });

  it("grants expected permissions for every POS EmployeePosRole", () => {
    expect(getPosPermissions(EmployeePosRole.MANAGER)).toEqual({
      canManageCatalog: true,
      canOpenCloseShift: true,
      canVoidOrDiscount: true,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getPosPermissions(EmployeePosRole.CASHIER)).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: true,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getPosPermissions(EmployeePosRole.RESTRICTIVE)).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: false,
      canTakeOrders: true,
      canSettlePayments: true,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getPosPermissions(EmployeePosRole.SUPERVISED)).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: false,
      canTakeOrders: true,
      canSettlePayments: false,
      canAccessKitchenOnly: false,
      canManageTeam: false,
      canManageFinance: false,
    });

    expect(getPosPermissions(EmployeePosRole.KITCHEN)).toEqual({
      canManageCatalog: false,
      canOpenCloseShift: false,
      canVoidOrDiscount: false,
      canTakeOrders: false,
      canSettlePayments: false,
      canAccessKitchenOnly: true,
      canManageTeam: false,
      canManageFinance: false,
    });
  });

  it("handles Better Auth comma-separated roles and unknown roles safely", () => {
    const combo = getMemberPermissions("waiter, cashier");
    expect(combo.canTakeOrders).toBe(true);
    expect(combo.canSettlePayments).toBe(true);
    expect(combo.canAccessKitchenOnly).toBe(false);

    const mixedKitchen = getMemberPermissions("kitchen,waiter");
    expect(mixedKitchen.canTakeOrders).toBe(true);
    expect(mixedKitchen.canAccessKitchenOnly).toBe(false);

    expect(hasMemberPermission("unknown_role", "canTakeOrders")).toBe(false);
    expect(hasPosPermission(EmployeePosRole.RESTRICTIVE, "canVoidOrDiscount")).toBe(false);
  });

  it("throws PermissionDeniedError on failed assertions", () => {
    expect(() =>
      assertMemberPermission("waiter", "canSettlePayments"),
    ).toThrow(PermissionDeniedError);
    expect(() =>
      assertPosPermission(EmployeePosRole.SUPERVISED, "canSettlePayments"),
    ).toThrow(PermissionDeniedError);
    expect(() =>
      rbac.assertMemberPermission("owner", "canManageFinance"),
    ).not.toThrow();
  });
});
