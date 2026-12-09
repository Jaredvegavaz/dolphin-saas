import type {
  PrepBatchOrderState,
  RecipeMode,
  StockCountState,
  StockMoveKind,
  StockMoveState,
  StorageZoneUsage,
  UomDimension,
} from "@dolphin/db";

export interface UomDto {
  id: string;
  name: string;
  symbol: string;
  dimension: UomDimension;
  absoluteFactor: string;
  roundingScale: number;
}

export interface StorageZoneDto {
  id: string;
  name: string;
  usage: StorageZoneUsage;
  isDefaultStock: boolean;
}

export interface WasteReasonTagDto {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ItemUomAliasDto {
  id: string;
  uomId: string;
  uomSymbol: string;
  uomName: string;
  uomDimension: UomDimension;
  customToStock: string;
  barcode: string | null;
}

export interface StockBalanceZoneDto {
  zoneId: string;
  zoneName: string;
  quantity: string;
  reservedQty: string;
  lastCountedAt: string | null;
}

export interface ReorderRuleDto {
  id: string;
  zoneId: string;
  zoneName: string;
  minQty: string;
  maxQty: string;
  safetyDays: number;
}

export interface InventoryItemDto {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  categoryName: string;
  menuItemId: string | null;
  menuItemName: string | null;
  isIngredient: boolean;
  isPrepBatch: boolean;
  isPurchasable: boolean;
  trackInventory: boolean;
  isActive: boolean;
  stockUomId: string;
  stockUomSymbol: string;
  purchaseUomId: string;
  purchaseUomSymbol: string;
  avgUnitCostCents: number;
  avgCostSubCents: number;
  lastCostCents: number;
  onHandQty: string;
  reservedQty: string;
  incomingQty: string;
  valuationCents: number;
  isLowStock: boolean;
  isNegativeStock: boolean;
  aliases: ItemUomAliasDto[];
  balances: StockBalanceZoneDto[];
  reorderRules: ReorderRuleDto[];
}

export interface StockMoveDto {
  id: string;
  kind: StockMoveKind;
  state: StockMoveState;
  itemId: string;
  itemName: string;
  itemSku: string | null;
  srcZoneId: string;
  srcZoneName: string;
  srcZoneUsage: StorageZoneUsage;
  destZoneId: string;
  destZoneName: string;
  destZoneUsage: StorageZoneUsage;
  uomId: string;
  uomSymbol: string;
  requestedQty: string;
  doneQty: string;
  stockUomDoneQty: string;
  stockUomSymbol: string;
  unitCostCents: number;
  totalValueCents: number;
  originType: string | null;
  originId: string | null;
  wasteReasonId: string | null;
  wasteReasonName: string | null;
  notes: string | null;
  doneAt: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface StockCountLineDto {
  id: string;
  itemId: string;
  itemName: string;
  itemSku: string | null;
  stockUomId: string;
  stockUomSymbol: string;
  zoneId: string;
  zoneName: string;
  theoreticalQty: string | null;
  countedQty: string | null;
  countUomId: string;
  countUomSymbol: string;
  diffStockQty: string | null;
  varianceCents: number | null;
}

export interface StockCountSessionDto {
  id: string;
  name: string;
  state: StockCountState;
  blindMode: boolean;
  zoneId: string | null;
  zoneName: string | null;
  snapshotAt: string;
  postedAt: string | null;
  createdByName: string;
  approvedByName: string | null;
  createdAt: string;
  lines: StockCountLineDto[];
}

export interface MenuItemChoiceDto {
  id: string;
  name: string;
  sku: string | null;
  basePriceCents: number;
  categoryName: string | null;
}

export interface RecipeLineDto {
  id: string;
  componentItemId: string;
  componentItemName: string;
  netQty: string;
  yieldPct: string;
  uomId: string;
  uomSymbol: string;
  isOptional: boolean;
  sortOrder: number;
}

export interface RecipeDto {
  id: string;
  name: string;
  mode: RecipeMode;
  menuItemId: string | null;
  menuItemName: string | null;
  menuItemPriceCents: number | null;
  outputInventoryItemId: string | null;
  outputInventoryItemName: string | null;
  outputQty: string;
  outputUomId: string;
  outputUomSymbol: string;
  batchYieldPct: string;
  prepMinutes: number;
  notes: string | null;
  isActive: boolean;
  lines: RecipeLineDto[];
}

export interface PrepBatchOrderDto {
  id: string;
  reference: string;
  state: PrepBatchOrderState;
  recipeId: string;
  recipeName: string;
  outputItemId: string;
  outputItemName: string;
  plannedQty: string;
  producedQty: string;
  uomId: string;
  uomSymbol: string;
  srcZoneId: string;
  srcZoneName: string;
  destZoneId: string;
  destZoneName: string;
  totalInputCents: number;
  unitOutputCents: number;
  finishedAt: string | null;
  createdByName: string;
  createdAt: string;
}

export interface InventoryWorkspaceData {
  branchName: string;
  branchTimezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
  uoms: UomDto[];
  internalZones: StorageZoneDto[];
  wasteReasons: WasteReasonTagDto[];
  items: InventoryItemDto[];
  stockMoves: StockMoveDto[];
  stockCounts: StockCountSessionDto[];
  menuItems: MenuItemChoiceDto[];
  recipes: RecipeDto[];
  prepBatches: PrepBatchOrderDto[];
}
