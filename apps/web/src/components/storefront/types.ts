import type {
  PosComboGroupDto,
  PosModifierGroupDto,
  PosVariantDto,
} from "@/components/pos/types";
import type { BrandColorId } from "@/lib/storefront/brand";
import type { DeliveryZoneRule } from "@/lib/storefront/delivery-zones";

export type StorefrontActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** How a restaurant's page looks and what it says about itself. */
export interface StorefrontBrandDto {
  tagline: string | null;
  announcement: string | null;
  hoursText: string | null;
  brandColor: BrandColorId;
  logoUrl: string | null;
  coverUrl: string | null;
  instagram: string | null;
  facebook: string | null;
  whatsapp: string | null;
}

/** Safe public restaurant & storefront header DTO (never contains internal tenant secrets). */
export interface PublicStorefrontHeaderDto extends StorefrontBrandDto {
  organizationName: string;
  branchName: string;
  slug: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  currencyCode: string;
  isOpen: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  qrSelfOrderEnabled: boolean;
  prepTimeMinutesDefault: number;
}

export interface PublicMenuCategoryDto {
  id: string;
  name: string;
  description: string | null;
  sequence: number;
  availableFromHour: number;
  availableUntilHour: number;
}

/** Safe public menu item DTO (excludes costCents, internal SKUs, SAT keys). */
export interface PublicMenuItemDto {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  itemType: "CONSUMABLE" | "SERVICE" | "COMBO";
  basePriceCents: number;
  prepTimeMinutes: number;
  isFavorite: boolean;
  sequence: number;
  /** Why it cannot be ordered now (sold out, outside its hours), or null if it can. */
  unavailableLabel: string | null;
  hasMedicalAllergyWarning: boolean;
  allergenTags: string[];
  variants: Array<Pick<PosVariantDto, "id" | "name" | "priceCents">>;
  modifierGroups: PosModifierGroupDto[];
  comboGroups: PosComboGroupDto[];
}

export interface PublicStorefrontBootstrapDto {
  storefront: PublicStorefrontHeaderDto;
  categories: PublicMenuCategoryDto[];
  items: PublicMenuItemDto[];
  deliveryZones: DeliveryZoneRule[];
}

export interface PublicQrTableInfoDto {
  id: string;
  name: string;
  tableNumber: number;
  seats: number;
  qrIdentifier: string;
}

export interface PublicQrOrderLineSummaryDto {
  id: string;
  productNameSnapshot: string;
  qty: number;
  subtotalInclCents: number;
  modifiersText: string | null;
  kdsItemStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED" | "CANCELLED";
}

export interface PublicQrActiveOrderSummaryDto {
  orderNumber: string;
  dailyFolio: number;
  kdsStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED";
  totalCents: number;
  itemCount: number;
  lines: PublicQrOrderLineSummaryDto[];
}

export interface PublicQrTableBootstrapDto {
  storefront: PublicStorefrontHeaderDto;
  table: PublicQrTableInfoDto;
  activeOrder: PublicQrActiveOrderSummaryDto | null;
  categories: PublicMenuCategoryDto[];
  items: PublicMenuItemDto[];
}

export interface PublicTrackingLineDto {
  id: string;
  productNameSnapshot: string;
  qty: number;
  subtotalInclCents: number;
  modifiersText: string | null;
  customerNote: string | null;
}

export interface PublicOrderTrackingDto {
  slug: string;
  brandColor: BrandColorId;
  logoUrl: string | null;
  organizationName: string;
  branchName: string;
  branchAddress: string | null;
  branchPhone: string | null;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  serviceType: "DINE_IN" | "TAKEOUT" | "DELIVERY";
  state: "DRAFT" | "PAID" | "POSTED" | "CANCELLED";
  kdsStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED";
  customerName: string | null;
  estimatedMinutes: number;
  createdAtIso: string;
  prepStartedAtIso: string | null;
  readyAtIso: string | null;
  deliveredAtIso: string | null;
  itemsSubtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  taxCents: number;
  totalCents: number;
  lines: PublicTrackingLineDto[];
}

export interface AdminTableQrDto {
  id: string;
  name: string;
  tableNumber: number;
  seats: number;
  floorName: string;
  qrIdentifier: string;
}

export interface AdminStorefrontConfigDto extends StorefrontBrandDto {
  id: string | null;
  slug: string;
  isPublished: boolean;
  /** Null while the page uses the name of the restaurant. */
  displayName: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  qrSelfOrderEnabled: boolean;
  prepTimeMinutesDefault: number;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string | null;
  deliveryWebhookSecret: string | null;
}

export interface AdminStorefrontWorkspaceBootstrapDto {
  organization: {
    id: string;
    name: string;
    slug: string;
    currencyCode: string;
    timezone: string;
    rfc: string | null;
    legalName: string | null;
  };
  activeLocation: {
    id: string;
    name: string;
    slug: string;
    postalCode: string | null;
    address: string | null;
    phone: string | null;
    taxZone: "GENERAL_16" | "BORDER_8";
    isOpen: boolean;
  };
  locations: Array<{
    id: string;
    name: string;
    postalCode: string | null;
    address: string | null;
    taxZone: "GENERAL_16" | "BORDER_8";
    isOpen: boolean;
  }>;
  canManageStorefront: boolean;
  storefront: AdminStorefrontConfigDto;
  deliveryZones: DeliveryZoneRule[];
  tables: AdminTableQrDto[];
}
