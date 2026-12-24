import type {
  MenuItemType,
  ModifierSelectionType,
  PricelistComputeType,
  PricelistScope,
  TaxCategory,
} from "@dolphin/db";
import type { LocationSummary } from "@/lib/session";

export interface CatalogVariantDto {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  priceCents: number;
  isActive: boolean;
}

export interface CatalogComboItemDto {
  id: string;
  itemId: string;
  extraPriceCents: number;
}

export interface CatalogComboGroupDto {
  id: string;
  name: string;
  basePriceCents: number;
  qtyFree: number;
  qtyMax: number;
  isUpsell: boolean;
  sequence: number;
  items: CatalogComboItemDto[];
}

export interface CatalogActiveSnoozeDto {
  id: string;
  reason: string | null;
  startsAt: string;
  endsAt: string | null;
}

export interface CatalogMenuItemDto {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  itemType: MenuItemType;
  basePriceCents: number;
  costCents: number;
  prepTimeMinutes: number;
  hasMedicalAllergyWarning: boolean;
  allergenTags: string[];
  availableInPos: boolean;
  availableInSelfOrder: boolean;
  isFavorite: boolean;
  isActive: boolean;
  sequence: number;
  satClaveProdServ: string;
  satClaveUnidad: string;
  taxIds: string[];
  modifierGroupIds: string[];
  variants: CatalogVariantDto[];
  comboGroups: CatalogComboGroupDto[];
  /** Its own kitchen in the current branch; null follows its category. */
  kitchenStationId: string | null;
  activeSnooze: CatalogActiveSnoozeDto | null;
}

export interface CatalogKitchenDto {
  id: string;
  name: string;
}

export interface CatalogCategoryDto {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  sequence: number;
  colorToken: string | null;
  availableFromHour: number;
  availableUntilHour: number;
  defaultCourseTemplateId: string | null;
  isActive: boolean;
  itemCount: number;
  /** Kitchen of the current branch. */
  kitchenStationId: string | null;
}

export interface CatalogCourseTemplateDto {
  id: string;
  name: string;
  sequence: number;
}

export interface CatalogModifierOptionDto {
  id: string;
  name: string;
  priceExtraCents: number;
  excludedOptionIds: string[];
  sequence: number;
  isActive: boolean;
}

export interface CatalogModifierGroupDto {
  id: string;
  name: string;
  selectionType: ModifierSelectionType;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  sequence: number;
  linkedItemCount: number;
  options: CatalogModifierOptionDto[];
}

export interface CatalogTaxDto {
  id: string;
  code: string;
  name: string;
  receiptLabel: string;
  taxCategory: TaxCategory;
  rateBps: number;
  priceInclude: boolean;
  includeBaseAmount: boolean;
  isBaseAffected: boolean;
  sequence: number;
  satTaxCode: string;
  satFactorType: string;
  isActive: boolean;
  linkedItemCount: number;
}

export interface CatalogPricelistRuleDto {
  id: string;
  scope: PricelistScope;
  targetId: string | null;
  minQty: number;
  startsAt: string | null;
  endsAt: string | null;
  computeType: PricelistComputeType;
  fixedPriceCents: number | null;
  discountBps: number | null;
  isActive: boolean;
}

export interface CatalogPricelistDto {
  id: string;
  name: string;
  locationId: string | null;
  locationName: string | null;
  isActive: boolean;
  rules: CatalogPricelistRuleDto[];
}

export interface CatalogWorkspaceData {
  /** Active kitchens of the current branch. */
  kitchens: CatalogKitchenDto[];
  items: CatalogMenuItemDto[];
  categories: CatalogCategoryDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  modifierGroups: CatalogModifierGroupDto[];
  taxes: CatalogTaxDto[];
  pricelists: CatalogPricelistDto[];
  locations: LocationSummary[];
  activeLocation: LocationSummary;
  canManageCatalog: boolean;
  canToggleSnooze: boolean;
}
