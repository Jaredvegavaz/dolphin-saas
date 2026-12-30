import { Prisma, type PrismaClient } from "@prisma/client";

export type TenantScopedModel =
  | "Location"
  | "Employee"
  | "Member"
  | "Invitation"
  | "AuditLog"
  | "Tax"
  | "FiscalPosition"
  | "FiscalPositionTaxMap"
  | "Pricelist"
  | "PricelistRule"
  | "MenuCategory"
  | "MenuItem"
  | "MenuItemTax"
  | "MenuItemVariant"
  | "ModifierGroup"
  | "ModifierOption"
  | "MenuItemModifierGroup"
  | "ComboGroup"
  | "ComboItem"
  | "ItemSnooze"
  | "RestaurantFloor"
  | "RestaurantTable"
  | "CourseTemplate"
  | "PosTerminalConfig"
  | "PaymentMethodConfig"
  | "PosSession"
  | "CashMovement"
  | "PosOrder"
  | "OrderCourse"
  | "PosOrderLine"
  | "PrepOrder"
  | "PrepLine"
  | "OrderPayment"
  | "KitchenPrinter"
  | "KitchenStation"
  | "KitchenStationRoute"
  | "PrintJob"
  | "DishEvent"
  | "ReadyAlertDevice"
  | "OrderKdsEvent"
  | "KitchenMessage"
  | "RealtimeEvent"
  | "UnitOfMeasure"
  | "InventoryItem"
  | "ItemUomAlias"
  | "BranchItemState"
  | "StorageZone"
  | "StockBalance"
  | "WasteReasonTag"
  | "StockMove"
  | "StockCountSession"
  | "StockCountLine"
  | "Recipe"
  | "RecipeLine"
  | "PrepBatchOrder"
  | "Supplier"
  | "SupplierPriceEntry"
  | "ReorderRule"
  | "PurchaseOrder"
  | "PurchaseOrderLine"
  | "GoodsReceipt"
  | "GoodsReceiptLine"
  | "Customer"
  | "CustomerVisit"
  | "LoyaltyProgram"
  | "LoyaltyCoupon"
  | "LoyaltyLedgerEntry"
  | "StorefrontConfig"
  | "StorefrontSlugAlias"
  | "UploadedImage"
  | "DeliveryZone"
  | "PublicOrderTrackingToken"
  | "FiscalConfig"
  | "LedgerAccount"
  | "Journal"
  | "AccountMove"
  | "AccountMoveLine"
  | "ExpenseClaim"
  | "CustomerFiscalProfile"
  | "CfdiDocument"
  | "CfdiGlobalIncludedOrder"
  | "SelfInvoiceToken"
  | "ShiftSchedule"
  | "ShiftAssignment"
  | "AttendanceRecord"
  | "PayrollExportBatch";

export type QueryClientLike = Pick<
  PrismaClient,
  | "location"
  | "employee"
  | "member"
  | "invitation"
  | "auditLog"
  | "tax"
  | "fiscalPosition"
  | "fiscalPositionTaxMap"
  | "pricelist"
  | "pricelistRule"
  | "menuCategory"
  | "menuItem"
  | "menuItemTax"
  | "menuItemVariant"
  | "modifierGroup"
  | "modifierOption"
  | "menuItemModifierGroup"
  | "comboGroup"
  | "comboItem"
  | "itemSnooze"
  | "restaurantFloor"
  | "restaurantTable"
  | "courseTemplate"
  | "posTerminalConfig"
  | "paymentMethodConfig"
  | "posSession"
  | "cashMovement"
  | "posOrder"
  | "orderCourse"
  | "posOrderLine"
  | "prepOrder"
  | "prepLine"
  | "orderPayment"
  | "kitchenPrinter"
  | "kitchenStation"
  | "kitchenStationRoute"
  | "printJob"
  | "dishEvent"
  | "readyAlertDevice"
  | "orderKdsEvent"
  | "kitchenMessage"
  | "realtimeEvent"
  | "unitOfMeasure"
  | "inventoryItem"
  | "itemUomAlias"
  | "branchItemState"
  | "storageZone"
  | "stockBalance"
  | "wasteReasonTag"
  | "stockMove"
  | "stockCountSession"
  | "stockCountLine"
  | "recipe"
  | "recipeLine"
  | "prepBatchOrder"
  | "supplier"
  | "supplierPriceEntry"
  | "reorderRule"
  | "purchaseOrder"
  | "purchaseOrderLine"
  | "goodsReceipt"
  | "goodsReceiptLine"
  | "customer"
  | "customerVisit"
  | "loyaltyProgram"
  | "loyaltyCoupon"
  | "loyaltyLedgerEntry"
  | "storefrontConfig"
  | "storefrontSlugAlias"
  | "uploadedImage"
  | "deliveryZone"
  | "publicOrderTrackingToken"
  | "fiscalConfig"
  | "ledgerAccount"
  | "journal"
  | "accountMove"
  | "accountMoveLine"
  | "expenseClaim"
  | "customerFiscalProfile"
  | "cfdiDocument"
  | "cfdiGlobalIncludedOrder"
  | "selfInvoiceToken"
  | "shiftSchedule"
  | "shiftAssignment"
  | "attendanceRecord"
  | "payrollExportBatch"
>;

export const TENANT_SCOPED_MODELS = new Set<string>([
  "Location",
  "Employee",
  "Member",
  "Invitation",
  "AuditLog",
  "Tax",
  "FiscalPosition",
  "FiscalPositionTaxMap",
  "Pricelist",
  "PricelistRule",
  "MenuCategory",
  "MenuItem",
  "MenuItemTax",
  "MenuItemVariant",
  "ModifierGroup",
  "ModifierOption",
  "MenuItemModifierGroup",
  "ComboGroup",
  "ComboItem",
  "ItemSnooze",
  "RestaurantFloor",
  "RestaurantTable",
  "CourseTemplate",
  "PosTerminalConfig",
  "PaymentMethodConfig",
  "PosSession",
  "CashMovement",
  "PosOrder",
  "OrderCourse",
  "PosOrderLine",
  "PrepOrder",
  "PrepLine",
  "OrderPayment",
  "KitchenPrinter",
  "KitchenStation",
  "KitchenStationRoute",
  "PrintJob",
  "DishEvent",
  "ReadyAlertDevice",
  "OrderKdsEvent",
  "KitchenMessage",
  "RealtimeEvent",
  "UnitOfMeasure",
  "InventoryItem",
  "ItemUomAlias",
  "BranchItemState",
  "StorageZone",
  "StockBalance",
  "WasteReasonTag",
  "StockMove",
  "StockCountSession",
  "StockCountLine",
  "Recipe",
  "RecipeLine",
  "PrepBatchOrder",
  "Supplier",
  "SupplierPriceEntry",
  "ReorderRule",
  "PurchaseOrder",
  "PurchaseOrderLine",
  "GoodsReceipt",
  "GoodsReceiptLine",
  "Customer",
  "CustomerVisit",
  "LoyaltyProgram",
  "LoyaltyCoupon",
  "LoyaltyLedgerEntry",
  "StorefrontConfig",
  "StorefrontSlugAlias",
  "UploadedImage",
  "DeliveryZone",
  "PublicOrderTrackingToken",
  "FiscalConfig",
  "LedgerAccount",
  "Journal",
  "AccountMove",
  "AccountMoveLine",
  "ExpenseClaim",
  "CustomerFiscalProfile",
  "CfdiDocument",
  "CfdiGlobalIncludedOrder",
  "SelfInvoiceToken",
  "ShiftSchedule",
  "ShiftAssignment",
  "AttendanceRecord",
  "PayrollExportBatch",
]);

export const COMPOUND_UNIQUE_KEYS = new Set<string>([
  "organizationId_slug",
  "organizationId_badgeCode",
  "organizationId_userId",
  "organizationId_code",
  "organizationId_name",
  "organizationId_sku",
  "organizationId_orderNumber",
  "fiscalPositionId_sourceTaxId",
  "menuItemId_taxId",
  "menuItemId_modifierGroupId",
  "comboGroupId_itemId",
  "floorId_tableNumber",
  "organizationId_symbol",
  "itemId_uomId",
  "organizationId_locationId_itemId",
  "organizationId_locationId_name",
  "organizationId_zoneId_itemId",
  "organizationId_reference",
  "sessionId_itemId_zoneId",
  "organizationId_locationId_itemId_zoneId",
  "organizationId_receiptNumber",
  "organizationId_loyaltyCardCode",
  "organizationId_moveNumber",
  "locationId_name",
  "locationId_categoryId",
  "locationId_menuItemId",
]);

export type RecordSummary = { id: string; organizationId: string } | null;
type SummaryFinder = (
  client: QueryClientLike,
  where: Record<string, unknown>,
) => Promise<RecordSummary>;

const SUMMARY_SELECT = { id: true, organizationId: true } as const;

export const SUMMARY_FINDERS: Record<TenantScopedModel, SummaryFinder> = {
  Location: (c, w) => c.location.findFirst({ where: w as Prisma.LocationWhereInput, select: SUMMARY_SELECT }),
  Employee: (c, w) => c.employee.findFirst({ where: w as Prisma.EmployeeWhereInput, select: SUMMARY_SELECT }),
  Member: (c, w) => c.member.findFirst({ where: w as Prisma.MemberWhereInput, select: SUMMARY_SELECT }),
  Invitation: (c, w) => c.invitation.findFirst({ where: w as Prisma.InvitationWhereInput, select: SUMMARY_SELECT }),
  AuditLog: (c, w) => c.auditLog.findFirst({ where: w as Prisma.AuditLogWhereInput, select: SUMMARY_SELECT }),
  Tax: (c, w) => c.tax.findFirst({ where: w as Prisma.TaxWhereInput, select: SUMMARY_SELECT }),
  FiscalPosition: (c, w) => c.fiscalPosition.findFirst({ where: w as Prisma.FiscalPositionWhereInput, select: SUMMARY_SELECT }),
  FiscalPositionTaxMap: (c, w) => c.fiscalPositionTaxMap.findFirst({ where: w as Prisma.FiscalPositionTaxMapWhereInput, select: SUMMARY_SELECT }),
  Pricelist: (c, w) => c.pricelist.findFirst({ where: w as Prisma.PricelistWhereInput, select: SUMMARY_SELECT }),
  PricelistRule: (c, w) => c.pricelistRule.findFirst({ where: w as Prisma.PricelistRuleWhereInput, select: SUMMARY_SELECT }),
  MenuCategory: (c, w) => c.menuCategory.findFirst({ where: w as Prisma.MenuCategoryWhereInput, select: SUMMARY_SELECT }),
  MenuItem: (c, w) => c.menuItem.findFirst({ where: w as Prisma.MenuItemWhereInput, select: SUMMARY_SELECT }),
  MenuItemTax: (c, w) => c.menuItemTax.findFirst({ where: w as Prisma.MenuItemTaxWhereInput, select: SUMMARY_SELECT }),
  MenuItemVariant: (c, w) => c.menuItemVariant.findFirst({ where: w as Prisma.MenuItemVariantWhereInput, select: SUMMARY_SELECT }),
  ModifierGroup: (c, w) => c.modifierGroup.findFirst({ where: w as Prisma.ModifierGroupWhereInput, select: SUMMARY_SELECT }),
  ModifierOption: (c, w) => c.modifierOption.findFirst({ where: w as Prisma.ModifierOptionWhereInput, select: SUMMARY_SELECT }),
  MenuItemModifierGroup: (c, w) => c.menuItemModifierGroup.findFirst({ where: w as Prisma.MenuItemModifierGroupWhereInput, select: SUMMARY_SELECT }),
  ComboGroup: (c, w) => c.comboGroup.findFirst({ where: w as Prisma.ComboGroupWhereInput, select: SUMMARY_SELECT }),
  ComboItem: (c, w) => c.comboItem.findFirst({ where: w as Prisma.ComboItemWhereInput, select: SUMMARY_SELECT }),
  ItemSnooze: (c, w) => c.itemSnooze.findFirst({ where: w as Prisma.ItemSnoozeWhereInput, select: SUMMARY_SELECT }),
  RestaurantFloor: (c, w) => c.restaurantFloor.findFirst({ where: w as Prisma.RestaurantFloorWhereInput, select: SUMMARY_SELECT }),
  RestaurantTable: (c, w) => c.restaurantTable.findFirst({ where: w as Prisma.RestaurantTableWhereInput, select: SUMMARY_SELECT }),
  CourseTemplate: (c, w) => c.courseTemplate.findFirst({ where: w as Prisma.CourseTemplateWhereInput, select: SUMMARY_SELECT }),
  PosTerminalConfig: (c, w) => c.posTerminalConfig.findFirst({ where: w as Prisma.PosTerminalConfigWhereInput, select: SUMMARY_SELECT }),
  PaymentMethodConfig: (c, w) => c.paymentMethodConfig.findFirst({ where: w as Prisma.PaymentMethodConfigWhereInput, select: SUMMARY_SELECT }),
  PosSession: (c, w) => c.posSession.findFirst({ where: w as Prisma.PosSessionWhereInput, select: SUMMARY_SELECT }),
  CashMovement: (c, w) => c.cashMovement.findFirst({ where: w as Prisma.CashMovementWhereInput, select: SUMMARY_SELECT }),
  PosOrder: (c, w) => c.posOrder.findFirst({ where: w as Prisma.PosOrderWhereInput, select: SUMMARY_SELECT }),
  OrderCourse: (c, w) => c.orderCourse.findFirst({ where: w as Prisma.OrderCourseWhereInput, select: SUMMARY_SELECT }),
  PosOrderLine: (c, w) => c.posOrderLine.findFirst({ where: w as Prisma.PosOrderLineWhereInput, select: SUMMARY_SELECT }),
  PrepOrder: (c, w) => c.prepOrder.findFirst({ where: w as Prisma.PrepOrderWhereInput, select: SUMMARY_SELECT }),
  PrepLine: (c, w) => c.prepLine.findFirst({ where: w as Prisma.PrepLineWhereInput, select: SUMMARY_SELECT }),
  OrderPayment: (c, w) => c.orderPayment.findFirst({ where: w as Prisma.OrderPaymentWhereInput, select: SUMMARY_SELECT }),
  KitchenPrinter: (c, w) => c.kitchenPrinter.findFirst({ where: w as Prisma.KitchenPrinterWhereInput, select: SUMMARY_SELECT }),
  KitchenStation: (c, w) => c.kitchenStation.findFirst({ where: w as Prisma.KitchenStationWhereInput, select: SUMMARY_SELECT }),
  KitchenStationRoute: (c, w) => c.kitchenStationRoute.findFirst({ where: w as Prisma.KitchenStationRouteWhereInput, select: SUMMARY_SELECT }),
  PrintJob: (c, w) => c.printJob.findFirst({ where: w as Prisma.PrintJobWhereInput, select: SUMMARY_SELECT }),
  DishEvent: (c, w) => c.dishEvent.findFirst({ where: w as Prisma.DishEventWhereInput, select: SUMMARY_SELECT }),
  ReadyAlertDevice: (c, w) => c.readyAlertDevice.findFirst({ where: w as Prisma.ReadyAlertDeviceWhereInput, select: SUMMARY_SELECT }),
  OrderKdsEvent: (c, w) => c.orderKdsEvent.findFirst({ where: w as Prisma.OrderKdsEventWhereInput, select: SUMMARY_SELECT }),
  KitchenMessage: (c, w) => c.kitchenMessage.findFirst({ where: w as Prisma.KitchenMessageWhereInput, select: SUMMARY_SELECT }),
  RealtimeEvent: (c, w) => c.realtimeEvent.findFirst({ where: w as Prisma.RealtimeEventWhereInput, select: SUMMARY_SELECT }),
  UnitOfMeasure: (c, w) => c.unitOfMeasure.findFirst({ where: w as Prisma.UnitOfMeasureWhereInput, select: SUMMARY_SELECT }),
  InventoryItem: (c, w) => c.inventoryItem.findFirst({ where: w as Prisma.InventoryItemWhereInput, select: SUMMARY_SELECT }),
  ItemUomAlias: (c, w) => c.itemUomAlias.findFirst({ where: w as Prisma.ItemUomAliasWhereInput, select: SUMMARY_SELECT }),
  BranchItemState: (c, w) => c.branchItemState.findFirst({ where: w as Prisma.BranchItemStateWhereInput, select: SUMMARY_SELECT }),
  StorageZone: (c, w) => c.storageZone.findFirst({ where: w as Prisma.StorageZoneWhereInput, select: SUMMARY_SELECT }),
  StockBalance: (c, w) => c.stockBalance.findFirst({ where: w as Prisma.StockBalanceWhereInput, select: SUMMARY_SELECT }),
  WasteReasonTag: (c, w) => c.wasteReasonTag.findFirst({ where: w as Prisma.WasteReasonTagWhereInput, select: SUMMARY_SELECT }),
  StockMove: (c, w) => c.stockMove.findFirst({ where: w as Prisma.StockMoveWhereInput, select: SUMMARY_SELECT }),
  StockCountSession: (c, w) => c.stockCountSession.findFirst({ where: w as Prisma.StockCountSessionWhereInput, select: SUMMARY_SELECT }),
  StockCountLine: (c, w) => c.stockCountLine.findFirst({ where: w as Prisma.StockCountLineWhereInput, select: SUMMARY_SELECT }),
  Recipe: (c, w) => c.recipe.findFirst({ where: w as Prisma.RecipeWhereInput, select: SUMMARY_SELECT }),
  RecipeLine: (c, w) => c.recipeLine.findFirst({ where: w as Prisma.RecipeLineWhereInput, select: SUMMARY_SELECT }),
  PrepBatchOrder: (c, w) => c.prepBatchOrder.findFirst({ where: w as Prisma.PrepBatchOrderWhereInput, select: SUMMARY_SELECT }),
  Supplier: (c, w) => c.supplier.findFirst({ where: w as Prisma.SupplierWhereInput, select: SUMMARY_SELECT }),
  SupplierPriceEntry: (c, w) => c.supplierPriceEntry.findFirst({ where: w as Prisma.SupplierPriceEntryWhereInput, select: SUMMARY_SELECT }),
  ReorderRule: (c, w) => c.reorderRule.findFirst({ where: w as Prisma.ReorderRuleWhereInput, select: SUMMARY_SELECT }),
  PurchaseOrder: (c, w) => c.purchaseOrder.findFirst({ where: w as Prisma.PurchaseOrderWhereInput, select: SUMMARY_SELECT }),
  PurchaseOrderLine: (c, w) => c.purchaseOrderLine.findFirst({ where: w as Prisma.PurchaseOrderLineWhereInput, select: SUMMARY_SELECT }),
  GoodsReceipt: (c, w) => c.goodsReceipt.findFirst({ where: w as Prisma.GoodsReceiptWhereInput, select: SUMMARY_SELECT }),
  GoodsReceiptLine: (c, w) => c.goodsReceiptLine.findFirst({ where: w as Prisma.GoodsReceiptLineWhereInput, select: SUMMARY_SELECT }),
  Customer: (c, w) => c.customer.findFirst({ where: w as Prisma.CustomerWhereInput, select: SUMMARY_SELECT }),
  CustomerVisit: (c, w) => c.customerVisit.findFirst({ where: w as Prisma.CustomerVisitWhereInput, select: SUMMARY_SELECT }),
  LoyaltyProgram: (c, w) => c.loyaltyProgram.findFirst({ where: w as Prisma.LoyaltyProgramWhereInput, select: SUMMARY_SELECT }),
  LoyaltyCoupon: (c, w) => c.loyaltyCoupon.findFirst({ where: w as Prisma.LoyaltyCouponWhereInput, select: SUMMARY_SELECT }),
  LoyaltyLedgerEntry: (c, w) => c.loyaltyLedgerEntry.findFirst({ where: w as Prisma.LoyaltyLedgerEntryWhereInput, select: SUMMARY_SELECT }),
  StorefrontConfig: (c, w) => c.storefrontConfig.findFirst({ where: w as Prisma.StorefrontConfigWhereInput, select: SUMMARY_SELECT }),
  StorefrontSlugAlias: (c, w) => c.storefrontSlugAlias.findFirst({ where: w as Prisma.StorefrontSlugAliasWhereInput, select: SUMMARY_SELECT }),
  UploadedImage: (c, w) => c.uploadedImage.findFirst({ where: w as Prisma.UploadedImageWhereInput, select: SUMMARY_SELECT }),
  DeliveryZone: (c, w) => c.deliveryZone.findFirst({ where: w as Prisma.DeliveryZoneWhereInput, select: SUMMARY_SELECT }),
  PublicOrderTrackingToken: (c, w) => c.publicOrderTrackingToken.findFirst({ where: w as Prisma.PublicOrderTrackingTokenWhereInput, select: SUMMARY_SELECT }),
  FiscalConfig: (c, w) => c.fiscalConfig.findFirst({ where: w as Prisma.FiscalConfigWhereInput, select: SUMMARY_SELECT }),
  LedgerAccount: (c, w) => c.ledgerAccount.findFirst({ where: w as Prisma.LedgerAccountWhereInput, select: SUMMARY_SELECT }),
  Journal: (c, w) => c.journal.findFirst({ where: w as Prisma.JournalWhereInput, select: SUMMARY_SELECT }),
  AccountMove: (c, w) => c.accountMove.findFirst({ where: w as Prisma.AccountMoveWhereInput, select: SUMMARY_SELECT }),
  AccountMoveLine: (c, w) => c.accountMoveLine.findFirst({ where: w as Prisma.AccountMoveLineWhereInput, select: SUMMARY_SELECT }),
  ExpenseClaim: (c, w) => c.expenseClaim.findFirst({ where: w as Prisma.ExpenseClaimWhereInput, select: SUMMARY_SELECT }),
  CustomerFiscalProfile: (c, w) => c.customerFiscalProfile.findFirst({ where: w as Prisma.CustomerFiscalProfileWhereInput, select: SUMMARY_SELECT }),
  CfdiDocument: (c, w) => c.cfdiDocument.findFirst({ where: w as Prisma.CfdiDocumentWhereInput, select: SUMMARY_SELECT }),
  CfdiGlobalIncludedOrder: (c, w) => c.cfdiGlobalIncludedOrder.findFirst({ where: w as Prisma.CfdiGlobalIncludedOrderWhereInput, select: SUMMARY_SELECT }),
  SelfInvoiceToken: (c, w) => c.selfInvoiceToken.findFirst({ where: w as Prisma.SelfInvoiceTokenWhereInput, select: SUMMARY_SELECT }),
  ShiftSchedule: (c, w) => c.shiftSchedule.findFirst({ where: w as Prisma.ShiftScheduleWhereInput, select: SUMMARY_SELECT }),
  ShiftAssignment: (c, w) => c.shiftAssignment.findFirst({ where: w as Prisma.ShiftAssignmentWhereInput, select: SUMMARY_SELECT }),
  AttendanceRecord: (c, w) => c.attendanceRecord.findFirst({ where: w as Prisma.AttendanceRecordWhereInput, select: SUMMARY_SELECT }),
  PayrollExportBatch: (c, w) => c.payrollExportBatch.findFirst({ where: w as Prisma.PayrollExportBatchWhereInput, select: SUMMARY_SELECT }),
};
