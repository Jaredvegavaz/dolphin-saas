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
  | "PrintJob"
  | "OrderKdsEvent"
  | "KitchenMessage"
  | "RealtimeEvent";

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
  | "printJob"
  | "orderKdsEvent"
  | "kitchenMessage"
  | "realtimeEvent"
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
  "PrintJob",
  "OrderKdsEvent",
  "KitchenMessage",
  "RealtimeEvent",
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
  PrintJob: (c, w) => c.printJob.findFirst({ where: w as Prisma.PrintJobWhereInput, select: SUMMARY_SELECT }),
  OrderKdsEvent: (c, w) => c.orderKdsEvent.findFirst({ where: w as Prisma.OrderKdsEventWhereInput, select: SUMMARY_SELECT }),
  KitchenMessage: (c, w) => c.kitchenMessage.findFirst({ where: w as Prisma.KitchenMessageWhereInput, select: SUMMARY_SELECT }),
  RealtimeEvent: (c, w) => c.realtimeEvent.findFirst({ where: w as Prisma.RealtimeEventWhereInput, select: SUMMARY_SELECT }),
};
