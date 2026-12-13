export interface SeedResult {
  organizationId: string;
  locationIds: Record<string, string>;
  userIds: Record<string, string>;
  employeeIds: Record<string, string>;
  taxIds: Record<string, string>;
  fiscalPositionIds: Record<string, string>;
  pricelistIds: Record<string, string>;
  courseTemplateIds: Record<string, string>;
  categoryIds: Record<string, string>;
  menuItemIds: Record<string, string>;
  floorIds: Record<string, string>;
  tableIds: Record<string, string>;
  terminalIds: Record<string, string>;
  paymentMethodIds: Record<string, string>;
  printerIds: Record<string, string>;
  sessionIds: Record<string, string>;
  orderIds: Record<string, string>;
  uomIds: Record<string, string>;
  storageZoneIds: Record<string, string>;
  wasteReasonIds: Record<string, string>;
  inventoryItemIds: Record<string, string>;
  recipeIds: Record<string, string>;
  supplierIds: Record<string, string>;
  purchaseOrderIds: Record<string, string>;
  storefrontConfigIds: Record<string, string>;
  deliveryZoneIds: Record<string, string>;
  loyaltyProgramIds: Record<string, string>;
  loyaltyCouponIds: Record<string, string>;
  customerIds: Record<string, string>;
  fiscalConfigId: string;
  ledgerAccountIds: Record<string, string>;
  journalIds: Record<string, string>;
  accountMoveIds: Record<string, string>;
  expenseClaimIds: Record<string, string>;
  selfInvoiceTokenIds: Record<string, string>;
  shiftScheduleIds: Record<string, string>;
  attendanceRecordIds: Record<string, string>;
}

export interface CoreSeedOutput {
  organizationId: string;
  locationIds: Record<string, string>;
  userIds: Record<string, string>;
  employeeIds: Record<string, string>;
}

export interface TaxesSeedOutput {
  taxIds: Record<string, string>;
  fiscalPositionIds: Record<string, string>;
  pricelistIds: Record<string, string>;
}

export interface CatalogSeedOutput {
  courseTemplateIds: Record<string, string>;
  categoryIds: Record<string, string>;
  menuItemIds: Record<string, string>;
  variantIds: Record<string, string>;
  modifierOptionIds: Record<string, string>;
}

export interface PosSetupSeedOutput {
  floorIds: Record<string, string>;
  tableIds: Record<string, string>;
  terminalIds: Record<string, string>;
  paymentMethodIds: Record<string, string>;
  printerIds: Record<string, string>;
}

export interface InventorySeedOutput {
  uomIds: Record<string, string>;
  storageZoneIds: Record<string, string>;
  wasteReasonIds: Record<string, string>;
  inventoryItemIds: Record<string, string>;
  recipeIds: Record<string, string>;
  supplierIds: Record<string, string>;
  purchaseOrderIds: Record<string, string>;
}

export interface CrmStorefrontSeedOutput {
  storefrontConfigIds: Record<string, string>;
  deliveryZoneIds: Record<string, string>;
  loyaltyProgramIds: Record<string, string>;
  loyaltyCouponIds: Record<string, string>;
  customerIds: Record<string, string>;
}

export interface FinanceHrSeedOutput {
  fiscalConfigId: string;
  ledgerAccountIds: Record<string, string>;
  journalIds: Record<string, string>;
  accountMoveIds: Record<string, string>;
  expenseClaimIds: Record<string, string>;
  selfInvoiceTokenIds: Record<string, string>;
  shiftScheduleIds: Record<string, string>;
  attendanceRecordIds: Record<string, string>;
}
