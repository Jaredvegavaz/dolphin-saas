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
