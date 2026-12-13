import type { CouponDiscountType, CustomerVisitSource } from "@dolphin/db";

export interface CrmPermissionsDto {
  canEditCustomers: boolean;
  canAdjustPoints: boolean;
  canManageLoyalty: boolean;
}

export interface CrmLocationOptionDto {
  id: string;
  name: string;
  timezone: string;
}

export interface CustomerRowDto {
  id: string;
  fullName: string;
  email: string | null;
  phoneE164: string | null;
  birthdayIso: string | null;
  loyaltyCardCode: string | null;
  preferredLocationId: string | null;
  preferredLocationName: string | null;
  pointsBalance: number;
  totalVisits: number;
  totalSpendCents: number;
  lastVisitAtIso: string | null;
  tags: string[];
  notes: string | null;
  marketingOptIn: boolean;
  createdAtIso: string;
}

export interface CustomerVisitDto {
  id: string;
  locationId: string;
  locationName: string;
  source: CustomerVisitSource;
  posOrderId: string | null;
  orderNumber: string | null;
  dailyFolio: number | null;
  spentCents: number;
  pointsEarned: number;
  pointsRedeemed: number;
  visitedAtIso: string;
}

export interface LoyaltyLedgerEntryDto {
  id: string;
  locationId: string;
  locationName: string;
  programId: string;
  programName: string;
  posOrderId: string | null;
  orderNumber: string | null;
  deltaPoints: number;
  reason: string;
  expiresAtIso: string | null;
  createdAtIso: string;
}

export interface CustomerDetailDto {
  customer: CustomerRowDto;
  visits: CustomerVisitDto[];
  ledgerEntries: LoyaltyLedgerEntryDto[];
}

export interface LoyaltyProgramDto {
  id: string;
  name: string;
  earnCentsPerPoint: number;
  redeemCentsPerPoint: number;
  minRedeemPoints: number;
  pointsExpiryDays: number | null;
  isActive: boolean;
  updatedAtIso: string;
}

export interface LoyaltyCouponDto {
  id: string;
  programId: string | null;
  code: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  startsAtIso: string | null;
  endsAtIso: string | null;
  isActive: boolean;
  createdAtIso: string;
}

export interface CrmWorkspaceData {
  activeLocation: CrmLocationOptionDto;
  locations: CrmLocationOptionDto[];
  permissions: CrmPermissionsDto;
  customers: CustomerRowDto[];
  loyaltyProgram: LoyaltyProgramDto | null;
  coupons: LoyaltyCouponDto[];
  serverNowIso: string;
}
