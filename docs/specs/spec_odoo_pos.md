# Dolphin Restaurant SaaS — Functional Specification (Derived from Odoo Community POS Ecosystem)

> **Clean-Room Specification Notice**: This specification models original TypeScript / Prisma / PostgreSQL domain designs inspired by Odoo Community (`point_of_sale`, `pos_restaurant`, `pos_self_order`, `pos_loyalty`, `pos_hr`, `loyalty`). No Odoo LGPLv3 code is copied. All monetary amounts use **integer cents** (`Int`, e.g., MXN centavos), and all tenant-scoped tables carry `organizationId` (and `locationId` where branch-scoped).

---

## 1. Domain Entity Model (TypeScript / Prisma-Oriented)

### 1.1 Multi-Tenancy & Location Scoping Conventions
Every persistent entity includes:
- `id: string` (`cuid` / `uuid`)
- `organizationId: string` (indexed tenant isolation key)
- `locationId: string` (branch/store isolation key; nullable only on org-wide catalogs like `MenuItem`, `Tax`, `LoyaltyProgram`, `Pricelist` if shared across branches)
- `createdAt: DateTime`, `updatedAt: DateTime`
- **Money**: All prices, subtotals, tax amounts, discounts, tips, balances, and cash counts are stored in **integer minor units (cents)** (`Int` / `BigInt` for ledger aggregates). Percentages and tax rates use **basis points (`Int`, e.g., `1600` = 16.00%)** or fixed decimal scale (`Decimal(9,4)` for quantities/weights).

---

### 1.2 Core Configuration & Hardware

#### `PosTerminalConfig` (cf. `point_of_sale/models/pos_config.py:22-235`, `pos_restaurant/models/pos_config.py:7-16`, `pos_self_order/models/pos_config.py:16-102`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId` | `string` | Required; one or more registers per branch |
| `name` | `string` | Register/terminal display name |
| `mode` | `'RESTAURANT' \| 'BAR' \| 'COUNTER' \| 'KIOSK'` | Maps `module_pos_restaurant` + `default_screen` (`tables` vs `register`) + kiosk |
| `currencyCode` | `string` | Default `'MXN'` |
| `taxDisplayMode` | `'TAX_INCLUDED' \| 'TAX_EXCLUDED'` | cf. `iface_tax_included` (`total` \| `subtotal`) |
| `cashControlEnabled` | `boolean` | Enforced when a `CASH` payment method is attached (`pos_config.py:383-385`) |
| `maxClosingDiffCents` | `Int?` | Manager override threshold when `enforceMaxDiff = true` (`pos_config.py:131,176`) |
| `cashRoundingId` | `string?` | FK to `CashRoundingRule` |
| `onlyRoundCashMethod` | `boolean` | Round cash residual only vs whole order (`pos_config.py:194`) |
| `manualLineDiscountEnabled` | `boolean` | cf. `manual_discount` |
| `restrictPriceEditToManager` | `boolean` | cf. `restrict_price_control` |
| `tipEnabled` | `boolean` | cf. `iface_tipproduct` |
| `tipAfterPayment` | `boolean` | Adjust card authorization post-payment (`pos_config.py:157`) |
| `tipPresetBps` | `Int[]` | e.g., `[1000, 1500, 2000]` (Mexico 10/15/20% vs Odoo 15/20/25%) |
| `courseAllocationEnabled` | `boolean` | Auto-assign courses by category (`pos_restaurant/models/pos_config.py:12`) |
| `showItemsOnCourseFireTicket` | `boolean` | cf. `use_show_items_on_course_ticket` |
| `usePresets` | `boolean` | Enable Dine-In / Takeout / Delivery presets (`pos_config.py:165`) |
| `defaultPresetId` | `string?` | Default `OrderPreset` |
| `defaultFiscalPositionId` | `string?` | Branch fiscal position (e.g., Zona Fronteriza 8% IVA) |
| `defaultPricelistId` | `string?` | Default `Pricelist` |
| `employeePinLoginEnabled` | `boolean` | cf. `module_pos_hr` |
| `selfOrderMode` | `'DISABLED' \| 'QR_MENU' \| 'QR_ORDER' \| 'KIOSK'` | cf. `self_ordering_mode` (`pos_self_order/models/pos_config.py:36-42`) |
| `selfOrderServiceMode` | `'COUNTER' \| 'TABLE' \| 'DYNAMIC_QR'` | cf. `self_ordering_service_mode` (`pos_self_order/models/pos_config.py:43-49`) |
| `selfOrderPayAfter` | `'EACH_ORDER' \| 'MEAL'` | Pay upfront vs open tab (`pos_self_order/models/pos_config.py:83-89,179-207`) |
| `accessToken` | `string` | Signed/random token authenticating QR/Kiosk/Customer Display endpoints (`pos_config.py:201`) |
| `receiptHeader`, `receiptFooter` | `string?` | Custom ticket text |
| `active` | `boolean` | Soft archive (blocked while session open, `pos_config.py:829-844`) |

#### `KitchenPrinter` (cf. `point_of_sale/models/pos_printer.py:40-79`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId` | `string` | |
| `name` | `string` | e.g., `"Cocina Caliente"`, `"Barra"` |
| `useType` | `'PREPARATION' \| 'RECEIPT'` | Preparation routing vs customer receipt |
| `driverType` | `'EPSON_EPOS' \| 'ESC_POS_TCP' \| 'ZEBRA_ZPL' \| 'BROWSER'` | |
| `printerIpOrSerial` | `string?` | Local IP or Epson certified domain |
| `paperSize` | `'MM_80' \| 'MM_58' \| 'LABEL'` | |
| `openCashDrawer` | `boolean` | Only valid when `useType = 'RECEIPT'` (`pos_printer.py:91-96`) |
| `splitPerProduct` | `boolean` | 1 ticket per unit/combo (`pos_printer.py:78`) |
| `routedCategoryIds` | `string[]` | M2M `MenuCategory` filter for preparation tickets |

#### `DeviceIdentifier` (cf. `point_of_sale/models/pos_config.py:236-239,764-769`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId`, `terminalConfigId` | `string` | Unique sequence per browser/tablet (`device_identifier`) |
| `lastSequenceCounter` | `Int` | Prevents `posReference` collisions across offline devices |

---

### 1.3 Sessions & Cash Control

#### `PosSession` (cf. `point_of_sale/models/pos_session.py:15-140`, `pos_hr/models/pos_session.py:7-28`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId`, `terminalConfigId` | `string` | **Constraint**: At most 1 session with `state != 'CLOSED'` per `terminalConfigId` (`pos_session.py:375-382`) |
| `code` | `string` | Sequential human ID (`POS/2026/001`) assigned on opening confirmation |
| `openedByUserId` | `string` | Auth user |
| `currentCashierEmployeeId` | `string?` | Active `Employee` (`pos_hr`) |
| `loggedEmployeeIds` | `string[]` | Audit list of employees who logged into session (`pos_hr/models/pos_session.py:15-28`) |
| `state` | `SessionState` | `'OPENING_CONTROL' \| 'OPENED' \| 'CLOSING_CONTROL' \| 'CLOSED'` |
| `openedAt`, `closedAt` | `DateTime?` | |
| `openingCashCents` | `Int` | Counted opening float; defaults to previous closed session's `closingCashCents` |
| `expectedCashCents` | `Int` | Computed: `openingCashCents + sum(cashPayments) + sum(cashMovements)` |
| `closingCashCents` | `Int?` | Counted closing cash |
| `closingDiffCents` | `Int?` | `closingCashCents - expectedCashCents` |
| `openingNotes`, `closingNotes` | `string?` | Breakdown notes from denomination counter |
| `closingMethodTotals` | `Json?` | Per-payment-method counted vs expected snapshot at close |

#### `CashMovement` (cf. `point_of_sale/models/pos_session.py:554-574,773-802`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId`, `sessionId` | `string` | Cash-in / cash-out / opening & closing adjustment lines |
| `employeeId` | `string?` | Who performed movement (`pos_hr/models/pos_session.py:99-106`) |
| `type` | `'CASH_IN' \| 'CASH_OUT' \| 'OPENING_DIFF' \| 'CLOSING_DIFF'` | |
| `amountCents` | `Int` | Signed (`+` in, `-` out) |
| `reason` | `string` | Required note (e.g., `"Compra hielos"`, `"Retiro parcial"`) |

#### `CashDenomination` (cf. `point_of_sale/models/pos_bill.py:5-28`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId` | `string` | Coins/bills (`$1000`, `$500`, `$200`, `$100`, `$50`, `$20`, `$10`, `$5`, `$2`, `$1`, `$0.50`) |
| `name` | `string` | Display label |
| `valueCents` | `Int` | Must be `> 0` (`pos_bill.py:16-19`) |

---

### 1.4 Floor Plan, Tables & Courses

#### `RestaurantFloor` (cf. `pos_restaurant/models/pos_restaurant.py:24-116`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId` | `string` | |
| `name` | `string` | e.g., `"Salón Principal"`, `"Terraza"` |
| `sequence` | `Int` | Tab order |
| `layoutConfig` | `Json` | Canvas size, background color/opacity, background image URL, decorations |
| `active` | `boolean` | Cannot deactivate if tables on floor have `DRAFT` orders (`pos_restaurant.py:72-80`) |

#### `RestaurantTable` (cf. `pos_restaurant/models/pos_restaurant.py:118-175`, `pos_self_order/models/pos_restaurant.py:9-36`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId`, `floorId` | `string` | |
| `tableNumber` | `Int` | Unique per floor (or label/number) |
| `seats` | `Int` | Default guest count when opening order (`pos_restaurant.py:126`) |
| `parentTableId` | `string?` | Self-FK for merged/grouped tables; cycle-forbidden (`pos_restaurant.py:127,171`) |
| `parentSide` | `'LEFT' \| 'RIGHT' \| 'TOP' \| 'BOTTOM'?` | Visual docking side (`pos_restaurant.py:128`) |
| `qrIdentifier` | `string` | 8-char random token for static table QR URLs (`pos_self_order/models/pos_restaurant.py:12-21`) |
| `layoutConfig` | `Json` | `{ top, left, width, height, shape: 'square'\|'round', color }` |
| `active` | `boolean` | Cannot remove with `DRAFT` orders or open session (`pos_restaurant.py:145-160`) |

#### `CourseTemplate` & `OrderCourse` (cf. `pos_restaurant/models/pos_course.py:4-30`, `pos_restaurant/models/restaurant_order_course.py:7-44`)
- `CourseTemplate`: `id`, `organizationId`, `locationId`, `name` (e.g., `"Entradas"`, `"Platos Fuertes"`, `"Postres"`), `sequence`, linked `categoryIds`.
- `OrderCourse`: `id`, `organizationId`, `orderId`, `courseTemplateId?`, `uuid` (unique), `name`, `index` (`Int`), `fired` (`boolean`), `firedAt` (`DateTime?`).

---

### 1.5 Catalog, Combos, Modifiers, Pricelists & Snooze

#### `MenuCategory` (cf. `point_of_sale/models/pos_category.py:11-59`, `pos_restaurant/models/pos_category.py:4-11`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId?` | `string` | |
| `name`, `parentId?`, `sequence`, `color`, `imageUrl?` | | Hierarchical category tree (cycle-checked, `pos_category.py:18-21`) |
| `availableFromHour`, `availableUntilHour` | `Float` | `0.0..24.0` daypart filter for self-order (`pos_category.py:37-38,117-125`) |
| `defaultCourseTemplateId` | `string?` | Auto-course mapping (`pos_restaurant/models/pos_category.py:7`) |

#### `MenuItem` & `MenuItemVariant` (cf. `point_of_sale/models/product_template.py:11-51`, `product_product.py:5-82`)
| Field | Type | Notes |
|---|---|---|
| `MenuItem`: `id`, `organizationId`, `locationId?` | `string` | |
| `name`, `description?`, `sku?`, `barcode?` | `string` | |
| `itemType` | `'CONSUMABLE' \| 'SERVICE' \| 'COMBO'` | `'COMBO'` uses `ComboGroup` slots |
| `basePriceCents` | `Int` | Default list price |
| `costCents` | `Int` | Standard cost for margin analytics |
| `toWeigh` | `boolean` | Requires scale/weight entry (`product_template.py:24-28`) |
| `availableInPos`, `availableInSelfOrder` | `boolean` | |
| `isFavorite`, `sequence`, `color` | | Ordering & pin-to-top |
| `categoryIds`, `taxIds`, `upsellItemIds` | `string[]` | `upsellItemIds` (`pos_optional_product_ids`, `product_template.py:37-43`) |
| `MenuItemVariant`: `id`, `menuItemId`, `barcode?`, `priceCents`, `attributeValueIds` | | Materialized variants (e.g., Size: Grande/Chico) |

#### `ModifierGroup` / `ModifierOption` (cf. `point_of_sale/models/product_attribute.py:5-72`)
| Field | Type | Notes |
|---|---|---|
| `ModifierGroup`: `id`, `organizationId`, `name` | `string` | e.g., `"Término"`, `"Salsas"`, `"Extras"` |
| `selectionType` | `'SINGLE' \| 'PILLS' \| 'MULTI' \| 'COLOR'` | cf. `display_type` |
| `createsVariant` | `boolean` | `'always'` (inventory SKU) vs `'no_variant'` (kitchen modifier, `product_attribute.py:11`) |
| `ModifierOption`: `id`, `modifierGroupId`, `menuItemId` | `string` | |
| `name`, `priceExtraCents` (`Int`), `isCustomText` (`boolean`), `excludedOptionIds` (`string[]`) | | Supports free-text notes & incompatible option exclusions (`product_template.py:224-235`, `pos_self_order/models/pos_order.py:171-183`) |

#### `ComboGroup` & `ComboItem` (cf. `point_of_sale/models/product_combo.py:7-57`, `product_combo_item.py:6-24`)
| Field | Type | Notes |
|---|---|---|
| `ComboGroup`: `id`, `organizationId`, `name`, `sequence` | | e.g., `"Elige tu Bebida"`, `"Agranda tu Combo"` |
| `basePriceCents` | `Int` | Reference weight for proportional combo price split |
| `qtyFree` | `Int` | Included choices (`>=1`, or `0` when `isUpsell = true`, `product_combo.py:46-51`) |
| `qtyMax` | `Int` | Max selectable (`>= qtyFree` and `>= 1`, `product_combo.py:41-56`) |
| `isUpsell` | `boolean` | Optional add-on step (`qtyFree = 0`) |
| `ComboItem`: `id`, `comboGroupId`, `menuItemId`, `extraPriceCents` (`Int`) | | Upcharge (e.g., +$20 MXN for milkshake) |

#### `Pricelist` & `PricelistRule` (cf. `point_of_sale/models/product_pricelist.py:7-72`)
- `Pricelist`: `id`, `organizationId`, `name`, `currencyCode`, `active`.
- `PricelistRule`: `id`, `pricelistId`, `scope` (`'ALL' \| 'CATEGORY' \| 'ITEM' \| 'VARIANT'`), `targetId?`, `minQty` (`Decimal`), `startsAt?`, `endsAt?`, `computeType` (`'FIXED' \| 'PERCENT_DISCOUNT' \| 'FORMULA'`), `fixedPriceCents?`, `discountBps?`, `surchargeCents?`, `roundingCents?`.

#### `ItemSnooze` (cf. `point_of_sale/models/pos_snooze.py:5-64`)
- `id`, `organizationId`, `locationId`, `terminalConfigId`, `menuItemId?`, `snoozeType` (`'ITEM' \| 'SELF_ORDER'`), `startsAt`, `endsAt?`. Auto-cleared on expiration or session close (`pos_config.py:1058-1070`).

---

### 1.6 Taxes & Fiscal Positions (Mexico-Adapted)

#### `Tax` (cf. `point_of_sale/models/account_tax.py:6-63`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId?` | `string` | |
| `name`, `receiptLabel` | `string` | e.g., `"IVA 16%"`, `"IVA 8% Frontera"`, `"IEPS 8%"`, `"IVA 0%"` |
| `taxCategory` | `'IVA' \| 'IEPS' \| 'ISH' \| 'OTHER'` | Mexico tax classification |
| `amountType` | `'PERCENT' \| 'FIXED'` | |
| `rateBps` / `fixedCents` | `Int` | e.g., `1600` (16%), `800` (8%), `0` (0%) |
| `priceInclude` | `boolean` | `true` = price already includes tax (standard Mexican retail/restaurant menu pricing) |
| `includeBaseAmount` | `boolean` | `true` on IEPS so subsequent IVA computes on `(base + IEPS)` |
| `isBaseAffected` | `boolean` | `true` on IVA so it picks up base increased by IEPS |
| `sequence` | `Int` | Determines cascading order (IEPS sequence 10 -> IVA sequence 20) |
| `active` | `boolean` | Cannot mutate tax math while open POS sessions/draft orders reference it (`account_tax.py:27-46`) |

#### `FiscalPosition` & `FiscalPositionTaxMap` (cf. `point_of_sale/models/account_fiscal_position.py:4-25`)
| Field | Type | Notes |
|---|---|---|
| `FiscalPosition`: `id`, `organizationId`, `name` | | e.g., `"Régimen General (IVA 16%)"`, `"Región Fronteriza (IVA 8%)"`, `"Para Llevar / Tasa 0%"` |
| `FiscalPositionTaxMap`: `fiscalPositionId`, `sourceTaxId`, `destTaxId?` | | Maps source tax -> dest tax (or exempt/null if deleted) |

#### `CashRoundingRule` (cf. `point_of_sale/models/account_cash_rounding.py:5-28`)
- `id`, `organizationId`, `name`, `roundingIncrementCents` (e.g., `50` for $0.50 MXN or `100` for $1 MXN), `roundingMethod` (`'HALF_UP' \| 'UP' \| 'DOWN'`). Immutable while used in open session (`account_cash_rounding.py:14-19`).

---

### 1.7 Order Presets (Service Modes & Time Slots)

#### `OrderPreset` (cf. `point_of_sale/models/pos_preset.py:8-144`, `pos_restaurant/models/pos_preset.py:5-23`, `pos_self_order/models/pos_preset.py:10-188`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId?` | `string` | |
| `name` | `string` | `"Comer Aquí"`, `"Para Llevar"`, `"Domicilio"` |
| `serviceAt` | `'TABLE' \| 'COUNTER' \| 'DELIVERY'` | |
| `pricelistId?`, `fiscalPositionId?` | `string?` | Overrides config defaults when preset selected (`pos_order.js:208-216`) |
| `identificationMode` | `'NONE' \| 'NAME' \| 'ADDRESS'` | Prompts for guest name or delivery address |
| `requireGuestCount` | `boolean` | cf. `use_guest` (`pos_restaurant/models/pos_preset.py:8`) |
| `isReturnMode` | `boolean` | Forces negative quantities |
| `serviceFeeEnabled` | `boolean` | Auto-adds service charge line |
| `serviceFeeType` | `'FIXED' \| 'PERCENT'` | |
| `serviceFeeValue` | `Int` | Cents or basis points |
| `serviceFeeBasedOn` | `'PRE_DISCOUNT' \| 'POST_DISCOUNT'` | |
| `deliveryFeeCents`, `freeDeliveryMinCents`, `maxDeliveryRadiusKm` | | Delivery preset rules |
| `useTiming`, `slotsPerInterval`, `intervalMinutes`, `scheduleJson` | | Slot capacity throttling (`pos_preset.py:44-57,93-117`) |
| `availableInSelfOrder` | `boolean` | |

---

### 1.8 Orders, Order Lines, Kitchen Prep & Payments

#### `Order` (cf. `point_of_sale/models/pos_order.py:31-407`, `pos_restaurant/models/pos_order.py:6-13`, `pos_self_order/models/pos_order.py:14-23`, `pos_hr/models/pos_order.py:6-11`, `pos_loyalty/models/pos_order.py:11-19`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId` | `string` | |
| `uuid` | `string` | **Unique** client-generated UUID for offline idempotent upsert (`pos_order.py:387,407`) |
| `accessToken` | `string` | Secret token for QR self-order & receipt/invoice lookup |
| `sessionId`, `terminalConfigId` | `string` | |
| `orderNumber` | `string` | Final sequential ref (`POS-000123`, assigned when paid, `pos_order.py:594-596`) |
| `posReference` | `string` | Client/device receipt reference (`YYdevice-cfg-seq`) |
| `trackingNumber` | `string` | Daily pickup/kitchen call number (`pos_order.py:284-315`) |
| `ticketCode` | `string` | 5-char alphanumeric code for customer self-invoicing (CFDI portal) (`pos_order.py:385`) |
| `state` | `OrderState` | `'DRAFT' \| 'PAID' \| 'POSTED' \| 'CANCELLED'` |
| `source` | `'POS' \| 'MOBILE_QR' \| 'KIOSK'` | (`pos_self_order/models/pos_order.py:19-22`) |
| `tableId?`, `selfOrderingTableId?` | `string?` | Active floor table vs self-order reference |
| `tableStandNumber?`, `floatingOrderName?` | `string?` | Kiosk tent number or tab name (`"Juan - Barra"`) |
| `customerCount` | `Int` | Guests at table (`pos_restaurant/models/pos_order.py:10`) |
| `employeeId?`, `cashierName?` | `string?` | Cashier/waiter (`pos_hr`) |
| `customerId?`, `customerEmail?`, `customerPhone?` | `string?` | Required for customer-account (`PAY_LATER`) or CFDI invoice |
| `presetId?`, `presetTime?` | `string?`, `DateTime?` | Service type & scheduled pickup/delivery slot |
| `pricelistId?`, `fiscalPositionId?` | `string?` | Active pricing/tax context |
| `toInvoice` | `boolean` | Customer requested CFDI / invoice |
| `isRefund`, `refundedOrderId?` | `boolean`, `string?` | Links refund order to original order |
| `amountSubtotalCents`, `amountTaxCents`, `amountTotalCents` | `Int` | Always authoritative on server (`pos_order.py:519-531`) |
| `amountPaidCents`, `amountReturnCents`, `amountDiffCents` | `Int` | |
| `isTipped`, `tipAmountCents` | `boolean`, `Int` | |
| `generalCustomerNote?`, `internalNote?` | `string?` | |
| `printCount`, `printHistoryJson?` | `Int`, `Json?` | `printCount > 0` blocks modifying payments (`pos_order.py:618-619`) |
| `isEdited`, `hasDeletedLine` | `boolean` | Audit flags when qty lowered or lines deleted (`pos_order.py:390-391`) |
| `appliedPromoCodes`, `activeRewardIds`, `disabledProgramIds` | `Json` | Loyalty state (`pos_loyalty/models/pos_order.py:14-18`) |
| `dateOrder` | `DateTime` | Server-stamped when validated |

#### `OrderLine` (cf. `point_of_sale/models/pos_order_line.py:13-75`, `pos_restaurant/models/pos_order_line.py:6-8`, `pos_loyalty/models/pos_order_line.py:7-23`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `orderId` | `string` | |
| `uuid` | `string` | **Unique** client-generated UUID (`pos_order_line.py:62,73`) |
| `menuItemId`, `variantId?` | `string` | |
| `fullProductName` | `string` | Snapshot incl. attributes |
| `qty` | `Decimal(9,4)` | Negative on refund lines (`pos_order_line.py:29,115`) |
| `priceUnitCents` | `Int` | Before line discount |
| `priceExtraCents` | `Int` | Sum of `no_variant` modifier extras |
| `priceType` | `'ORIGINAL' \| 'MANUAL' \| 'AUTOMATIC'` | (`pos_order_line.py:35-39`) |
| `discountBps` | `Int` | Line discount in basis points (`0..10000`) |
| `subtotalExclCents`, `subtotalInclCents` | `Int` | Server-verified line totals |
| `totalCostCents` | `Int` | Snapshot for margin |
| `taxIds` | `string[]` | Effective tax IDs after fiscal position |
| `extraTaxData` | `Json?` | Stamps service fee / global discount metadata |
| `selectedOptionIds` | `string[]` | Selected `ModifierOption` IDs |
| `customModifierValues` | `Json?` | `{ optionId, uuid, customText }[]` |
| `comboParentLineId?`, `comboItemId?` | `string?` | Combo tree hierarchy (`pos_order_line.py:65-68`) |
| `orderCourseId?` | `string?` | Course assignment (`pos_restaurant/models/pos_order_line.py:8`) |
| `refundedOrderLineId?` | `string?` | Tracks refunded origin line (`pos_order_line.py:60`) |
| `customerNote?`, `kitchenNote?` | `string?` | Separate customer-facing vs internal kitchen note |
| `isRewardLine`, `rewardId?`, `loyaltyCardId?`, `pointsCost?`, `giftCardPayload?` | | Loyalty reward / gift card issuance (`pos_loyalty/models/pos_order_line.py:10-23`) |
| `isEdited` | `boolean` | Flagged if qty decreased after save (`pos_order_line.py:140-147`) |

#### `PrepOrder` & `PrepLine` (cf. `point_of_sale/models/pos_prep_order.py:5-56`, `pos_prep_line.py:5-36`)
- `PrepOrder`: `id`, `organizationId`, `orderId`, `uuid` (unique), `createdAt` (one batch per kitchen/bar submission).
- `PrepLine`: `id`, `organizationId`, `prepOrderId`, `orderLineId?` (set null on order line delete so KDS/tickets know to print cancellation!), `menuItemId`, `selectedOptionIds`, `comboParentPrepLineId?`, `uuid` (unique), `qty` (`Decimal`), `cancelledQty` (`Decimal`).

#### `PaymentMethod` & `OrderPayment` (cf. `point_of_sale/models/pos_payment_method.py:8-101`, `pos_payment.py:8-62`)
- `PaymentMethod`: `id`, `organizationId`, `locationId`, `name`, `type` (`'CASH' \| 'CARD_BANK' \| 'PAY_LATER'`), `integrationType` (`'MANUAL' \| 'TERMINAL' \| 'QR_DYNAMIC'`), `provider?` (`'STRIPE' \| 'MERCADO_PAGO' \| ...`), `sequence`, `active`. Constraint: **max 1 `CASH` method per `PosTerminalConfig`**, and a `CASH` method belongs to a single terminal (`pos_payment_method.py:406-420`, `pos_config.py:565-570`).
- `OrderPayment`: `id`, `organizationId`, `orderId`, `sessionId`, `paymentMethodId`, `employeeId?`, `uuid` (unique), `amountCents` (signed; negative for change or refund), `isChange` (`boolean`), `status` (`'PENDING' \| 'WAITING' \| 'WAITING_CARD' \| 'WAITING_CANCEL' \| 'DONE' \| 'RETRY'`), `cardBrand?`, `cardLast4?`, `authCode?`, `externalTransactionId?`, `receiptTicketText?`, `paidAt`.

---

### 1.9 Employees & Role Permissions (`pos_hr`)

#### `Employee` & `TerminalEmployeeRole` (cf. `pos_hr/models/hr_employee.py:12-78`, `pos_hr/models/pos_config.py:6-39`)
- `Employee`: `id`, `organizationId`, `locationId?`, `userId?`, `name`, `pinHash` (bcrypt/argon2 or SHA-256 salted; Odoo uses SHA-1 in client cache—use salted hash + server verify or short-lived session hash), `badgeCodeHash?`, `active`.
- `TerminalEmployeeRole` (mutually exclusive per terminal+employee, `pos_hr/models/pos_config.py:73-87`):
  - `role`: `'SUPERVISED' | 'RESTRICTIVE' | 'CASHIER' | 'MANAGER'`
    - `SUPERVISED`: Take orders only; higher role must approve payment close (`pos_hr/models/pos_config.py:21`)
    - `RESTRICTIVE`: Take orders & settle payments; **blocked** from discounts, refunds, cancellations, price overrides, cash moves (`pos_hr/models/pos_config.py:25`, `access_right_plugin.js:126-243`)
    - `CASHIER`: Full register ops (discounts, refunds, cancel, loyalty, cash in/out, price edits)
    - `MANAGER`: All + open/close session, floor plan editing, reporting, settings (`access_right_plugin.js:103-108,233`)

---

### 1.10 Loyalty, Coupons, Gift Cards & eWallets (`loyalty` + `pos_loyalty`)

#### `LoyaltyProgram` (cf. `loyalty/models/loyalty_program.py:14-185`, `pos_loyalty/models/loyalty_program.py:7-45`)
| Field | Type | Notes |
|---|---|---|
| `id`, `organizationId`, `locationId?` | `string` | `terminalConfigIds` optional filter (empty = all branches, `pos_loyalty/models/pos_config.py:9-26`) |
| `name`, `programType` | | `'COUPONS' \| 'GIFT_CARD' \| 'LOYALTY' \| 'PROMOTION' \| 'EWALLET' \| 'PROMO_CODE' \| 'BUY_X_GET_Y' \| 'NEXT_ORDER_COUPON'` |
| `trigger` | `'AUTO' \| 'WITH_CODE'` | |
| `appliesOn` | `'CURRENT' \| 'FUTURE' \| 'BOTH'` | |
| `isNominative` | `boolean` | Requires identified `Customer` (`LOYALTY`, `EWALLET`, `loyalty_program.py:272-277`) |
| `isPaymentProgram` | `boolean` | `'GIFT_CARD' \| 'EWALLET'` (`loyalty_program.py:279-282`) |
| `startsAt?`, `endsAt?`, `limitUsage`, `maxUsage?`, `oncePerUser` | | |
| `pointsExpireAfterDays?`, `pointLabel` | | |
| `pricelistIds` | `string[]` | Restrict program to specific pricelists |

#### `LoyaltyRule`, `LoyaltyReward`, `LoyaltyCard`, `LoyaltyLedgerEntry`
- `LoyaltyRule` (`loyalty/models/loyalty_rule.py:10-103`): `programId`, `mode` (`'AUTO' | 'WITH_CODE'`), `code?` (unique across rules & cards!), `promoBarcode?`, `eligibleItemIds`, `eligibleCategoryIds`, `eligibleTagIds`, `minQty`, `minAmountCents`, `minAmountTaxMode` (`'INCL' | 'EXCL'`), `rewardPointAmount`, `rewardPointMode` (`'PER_ORDER' | 'PER_CURRENCY_UNIT' | 'PER_UNIT'`), `splitPerUnit`.
- `LoyaltyReward` (`loyalty/models/loyalty_reward.py:11-148`): `programId`, `rewardType` (`'DISCOUNT' | 'FREE_PRODUCT'`), `requiredPoints`, `clearWallet`, `discountMode` (`'PERCENT' | 'FIXED_ORDER' | 'PER_POINT'`), `discountValue`, `discountApplicability` (`'ORDER' | 'CHEAPEST' | 'SPECIFIC'`), `discountMaxCents?`, `targetItemIds`, `targetCategoryIds`, `freeItemId?`, `freeQty`.
- `LoyaltyCard` (`loyalty/models/loyalty_card.py:11-57`): `id`, `organizationId`, `programId`, `customerId?`, `code` (unique), `expiresAt?`, `sourceOrderId?`, `balancePoints` (computed from ledger, cached with row lock on update). Constraint: 1 active card per `(customerId, programId)` for `LOYALTY` (`loyalty_card.py:78-94`).
- `LoyaltyLedgerEntry` (`loyalty/models/loyalty_history.py:12-67`): `id`, `cardId`, `orderId?`, `description`, `issuedPoints` (`>=0`), `usedPoints` (`>=0`), `linkedAwardEntryId?` (FIFO expiration tracking), `expiresAt?`, `changedAt`. Check: `issuedPoints == 0 OR usedPoints == 0`.

---

## 2. State Machines

### 2.1 Order State Machine (`Order.state`)
Ref: `point_of_sale/models/pos_order.py:358-360,592-620,831-859,912-932,951-1005`; `point_of_sale/models/pos_session.py:544,1002`

| From State | Event / Trigger | Guard Conditions | To State | Side Effects / Notes |
|---|---|---|---|---|
| *(none)* | Add item / open table / QR submit | Active session exists (or future `presetTime` in self-order) | `DRAFT` | Assign `uuid`, `trackingNumber`, `posReference`; table becomes occupied |
| `DRAFT` | Edit lines, qty, notes, courses, split, transfer, merge | `state == 'DRAFT'` | `DRAFT` | Updates `PrepOrder`/`PrepLine` diffs when sent to kitchen; logs qty reductions (`isEdited`) & deletions |
| `DRAFT` | Cancel order (`cancel_order_from_pos` / delete) | Not future scheduled (`presetTime <= today`), user has `canCancelOrder` | `CANCELLED` | Sends cancellation ticket to kitchen (`pos_store.js:874-886`), frees table, notifies devices |
| `DRAFT` | Validate payment (`validateOrder` / `process_order` $0) | `amountPaidCents` within cash-rounding tolerance of `amountTotalCents`; `customerId` present if `toInvoice` or `PAY_LATER`; `printCount == 0` if editing payments | `PAID` | Stamps `dateOrder`, assigns final `orderNumber`, records cash change line if any, updates loyalty ledger (`_process_loyalty`), fires KDS/receipt, frees table |
| `PAID` | Tip adjustment (`TipScreen` post-payment) | `tipAfterPayment == true`, `printCount == 0`, not yet invoiced (`pos_order.py:990-991`, `tip_screen.js:133-146`) | `PAID` | Appends tip line & adjusts card payment amount atomically |
| `PAID` | Close session (`close_session_from_ui`) | Session closing accounting / Z-report finalized (`pos_session.py:544`) | `POSTED` (`done`) | Order becomes strictly immutable; only partial/full refunds via new `isRefund` order allowed |
| `PAID` / `POSTED` | Initiate Refund (`TicketScreen`) | `qty > refundedQty` on selected lines | *(new `DRAFT` order with `isRefund = true`)* | Original stays `PAID`/`POSTED`; new refund order tracks `refundedOrderId` |

### 2.2 Session State Machine (`PosSession.state`)
Ref: `point_of_sale/models/pos_session.py:51-64,306-318,375-382,489-546,684-729`; `opening_control_popup.js:53-79`; `closing_popup.js:207-246`

| From State | Event / Trigger | Guard Conditions | To State | Side Effects / Notes |
|---|---|---|---|---|
| *(none)* | Open UI / Kiosk wizard | No other session for `terminalConfigId` with `state != 'CLOSED'` (`pos_session.py:375-382`); valid payment methods | `OPENING_CONTROL` | Created with `name = '/'` |
| `OPENING_CONTROL` | Confirm opening float (`set_opening_control`) | Online (cannot open offline, `opening_control_popup.js:69-74`) | `OPENED` | Assigns session sequence code, sets `startAt`, records opening cash float & discrepancy if != prior close |
| `OPENING_CONTROL` | Cancel/discard opening | Zero orders in session (`pos_session.py:312-313`) | *(deleted)* | Unlinks unused opening record |
| `OPENED` | Initiate closing count UI | Cashier has `canCloseSession` (`MANAGER`) | `CLOSING_CONTROL` | Optional intermediate state while counting drawer; rejects new orders on this session (`pos_order.py:82-84` reroutes stray offline orders to next `OPENED` session) |
| `OPENED` / `CLOSING_CONTROL` | Confirm Close (`close_session_from_ui`) | **Zero `DRAFT` orders** for current day (`pos_session.py:495-501`); diff `<= maxClosingDiffCents` or user is `MANAGER` (`closing_popup.js:87-111`) | `CLOSED` | Unlinks open future `DRAFT` orders from session (`pos_session.py:512-517`), clears session snoozes, logs cash/card variances, marks `PAID` orders `POSTED`, broadcasts `CLOSING_SESSION` |

### 2.3 Payment State Machine (`OrderPayment.status`)
Ref: `point_of_sale/static/src/app/models/pos_payment.js:110-203`; `pos_order.js:452-454`; `order_payment_validation.js:116-125`

| From Status | Event / Trigger | Guard Conditions | To Status | Side Effects / Notes |
|---|---|---|---|---|
| *(none)* | Add cash / manual card / pay-later line | Method allowed on config; `customerId` set if `PAY_LATER` | `DONE` (null/done) | Immediately reduces `remainingDue` |
| *(none)* | Add terminal or dynamic QR line | Not a manual offline refund | `PENDING` | Not yet counted in `amountPaid` (`pos_payment.js:118-121`) |
| `PENDING` / `RETRY` | Send to payment terminal / QR gateway | Terminal ready | `WAITING` / `WAITING_CARD` / `WAITING_SCAN` | Blocks validation (`isProcessing()`) |
| `WAITING*` | Terminal webhook/poll success | Amount authorized | `DONE` | Auto-validates order if `autoValidateOrder` enabled (`pos_store.js:2947-2957`) |
| `WAITING*` | Manager Force Done | `isForceDoneAllowed()` | `DONE` | Stamps `cardLast4 = 'forced'` (`pos_payment.js:189-196`) |
| `WAITING*` | Payment failed / declined / aborted | | `RETRY` | Allows retry or line deletion |
| `WAITING*` | Cashier clicks Cancel | Terminal supports cancel | `WAITING_CANCEL` -> `RETRY` (on success) or reverts to `WAITING*` | Unblocks line |
| `PENDING` / `RETRY` | Order validated without resolving line | | *(removed)* | Stripped prior to validation (`order_payment_validation.js:116-125`) |

### 2.4 Table Occupancy & Grouping State Machine (Derived Runtime + `RestaurantTable.parentTableId`)
Ref: `pos_restaurant/static/src/app/models/restaurant_table.js:19-90`; `pos_restaurant/static/src/app/screens/floor_screen/floor_plan/floor_plan.js:167-212`; `pos_restaurant/static/src/app/services/pos_store.js:587-886`

| Logical Table State | Condition / Representation | Allowed Transitions | Behavior |
|---|---|---|---|
| `AVAILABLE` | No non-finalized `Order` linked to `tableId` and `parentTableId == null` | -> `OCCUPIED` (tap table, add item, or QR meal order) <br>-> `MERGED_CHILD` (drag onto target table) | Green badge; shows seat capacity |
| `OCCUPIED` | `>=1` `DRAFT` order (or `PAID` order in `TipScreen` awaiting tip, `restaurant_table.js:30`) | -> `IN_KITCHEN` (submit prep changes; `changeCount == 0`) <br>-> `PENDING_SEND` (`changeCount > 0`) <br>-> `AVAILABLE` (all orders paid & past `TipScreen`, or cancelled) <br>-> `TRANSFERRED` / `MERGED` | Shows active guest count, live duration (`1h15'`), order count, and orange badge for unsent kitchen item count (`computeTableCount`) |
| `MERGED_CHILD` | `parentTableId != null` (`parentSide` set) | -> `AVAILABLE` (unlink table) | Tapping child redirects to `rootTable` (`floor_plan.js:158-161`); active order & prep lines merged into root table (`floor_plan.js:184-203`) |

---

## 3. Business Rules & Edge Cases

### 3.1 Taxes (Inclusive vs. Exclusive & Mexico IVA / IEPS / Zona Fronteriza)
- **Single Engine Parity (Client + Server)**: Both frontend TS and backend Next.js/API must run the exact same deterministic integer/rational tax engine (`pos_order_accounting.js:401-437`, `pos_order.py:496-517`).
- **`round_globally` Strategy**: Compute unrounded tax per line (`base`, `taxDetails`), sum per tax group across the order, then round once per tax group at order level (prevents 1-centavo drift when multiplying unit prices by quantities). Reconcile any 1-centavo diff on final line totals.
- **Display vs. Stored Pricing**: `taxDisplayMode` (`TAX_INCLUDED` vs `TAX_EXCLUDED`) changes UI & receipt display (`pos_order_line_accounting.js:43-53`), while `Tax.priceInclude` defines whether the catalog `basePriceCents` already embeds that tax.
  - **Mexico Standard**: Menu prices are tax-included (`priceInclude = true`).
  - **Mexico IEPS + IVA Cascading**: For alcoholic beverages / high-calorie foods subject to IEPS (e.g., 26.5% / 8%) + IVA (16%): configure IEPS with `sequence = 10, includeBaseAmount = true` and IVA with `sequence = 20, isBaseAffected = true`. When extracting from a tax-included menu price $P$: $Base = P / ((1 + r_{IEPS})(1 + r_{IVA}))$.
  - **Mexico Zona Fronteriza (8% IVA)**: Model branch-level `defaultFiscalPositionId` (`"Frontera 8%"`) mapping `IVA 16% -> IVA 8%` (and `"Tasa 0% / Export"` if applicable). Notice Odoo's `_fix_tax_included_price_company` (`pos_order_line.py:191`) rule: if `Tax.priceInclude = true` on a shared org-wide catalog at 16%, fiscal position mapping adjusts the tax-included selling price unless branch overrides price explicitly—decide per tenant whether menu price stays fixed at $P$ (margin absorbs tax diff) or adjusts base!
  - **Mexico Self-Invoicing (CFDI)**: Preserve `ticketCode` (5 chars) + `orderNumber` + `taxBreakdown` per order so guests can request a CFDI invoice post-meal via portal (`pos_order.py:385`), and enforce RFC/customer validation when `toInvoice = true` (`order_payment_validation.js:388-390`).
  - **Service Fees Tax-Group Allocation**: If a preset charges a 10% or fixed service fee, split the fee proportionally across the order's active tax groups (`pos_order_accounting.js:303-357`, `pos_self_order/models/pos_order.py:462-526`) rather than hardcoding 1 tax rate.

### 3.2 Cash Rounding
- Supports `roundingIncrementCents` (e.g., `50` or `100` MXN centavos) with `onlyRoundCashMethod` (`pos_order_accounting.js:116-175`, `pos_order.py:796-806`).
- **Mixed-tender edge case**: If `onlyRoundCashMethod = true` and a guest pays $100.00 by card on a $100.40 bill, **only the $0.40 cash residual** is rounded (`pos_order.py:801-804`).
- **Validation guard**: Server rejects `PAID` transition if `|roundedTotal - paid| > tolerance` (`pos_order.py:842-855`); client enforces cash payment lines are multiples of `roundingIncrementCents` (`order_payment_validation.js:251-287`).

### 3.3 Refunds & Cancellations
- **Immutable Closed Orders**: Posted/printed orders cannot be edited (`pos_order.py:603-604,618-619`). Refunds create a **new order** with `isRefund = true`, `refundedOrderId`, and negative quantities (`qty < 0`) referencing `refundedOrderLineId` (`pos_order.py:1041-1105`, `ticket_screen.js:437-498`).
- **Over-Refund Prevention**: Both UI (`pos_order_line.js:191-212`) and server (`pos_order_line.py:196-203`) verify `sum(abs(non_cancelled_refund_lines.qty)) <= original_line.qty`.
- **Tax & Fiscal Position Lock**: Refund lines inherit the **exact `taxIds`, `priceUnitCents`, `discountBps`, and `fiscalPositionId`** of the original order (`ticket_screen.js:470-496`), even if current menu prices or branch tax settings changed.
- **Combo Refund Integrity**: Refunding a combo parent automatically cascades and relinks its combo child refund lines (`pos_order.py:1098-1100`, `ticket_screen.js:449-457`).
- **Kitchen Cancellation Tickets**: Deleting/cancelling an order or reducing qty after a `PrepOrder` was sent prints a negative-qty `"CANCELLED"` prep diff (`pos_order.js:850-876`, `pos_prep_order.py:43-55`).

### 3.4 Discounts & Promotions
- **Line Discount (`discountBps`)**: Applied to `(priceUnitCents + priceExtraCents) * qty` before tax (`pos_order_line.py:168`). Propagates from combo parent to combo children (`pos_store.js:1109-1114`).
- **Global / Loyalty Discounts**: Modeled as negative `OrderLine`s split across tax groups weighted by each group's share of discountable total (`loyalty_reward.js:115-150`).
- **Stacking Guard (`discountablePrice`)**: Sequential automatic discounts track remaining `lineDiscountablePrice` per line (`pos_loyalty/static/src/app/models/pos_order.js:315-320`, `loyalty_reward.js:132-133`) in fixed precedence: `cheapest -> order -> specific`, preventing stacked discounts from exceeding 100% or driving order total negative.

### 3.5 Combos (`COMBO` MenuItems)
- **Parent carries $0, Children carry proportional price** (`pos_self_order/models/pos_order.py:528-622`, `product_template_accounting.js:292-401`):
  - Parent `OrderLine` has `priceUnitCents = 0`.
  - Included items (`qtyFree`) split the combo's `parentPriceCents` proportionally by each `ComboGroup.basePriceCents` (with rounding remainder absorbed into the **last** child line so total equals `parentPriceCents` exactly!).
  - Extra items beyond `qtyFree` (`isUpsell` or extra picks) are priced at `ComboGroup.basePriceCents`.
  - Each child adds its own `ComboItem.extraPriceCents` + selected `ModifierOption.priceExtraCents`.
  - *Why this matters*: Allows combo items with different tax rates (e.g., 0% food + 16% soda) to compute accurate split taxes on the receipt and fiscal invoice.
- **Tamper Check (Self-Order)**: Server validates every combo child points to a valid combo parent in the same order, `ComboGroup` belongs to parent item, and `ComboItem.menuItemId == line.menuItemId` (`pos_self_order/models/pos_order.py:332-368`).
- **Sync Race Fix (`combo_parent_uuid`)**: Accept `comboParentUuid` on line payloads so parent+children created offline can resolve DB FKs in one pass (`pos_self_order/models/pos_order_line.py:21-27`).

### 3.6 Modifiers / Attributes
- Two behaviors:
  - `createsVariant = true` (`always`): Resolves a concrete `MenuItemVariant` (SKU/inventory tracked, e.g., Café Chico/Mediano/Grande).
  - `createsVariant = false` (`no_variant`): Attaches `selectedOptionIds` + `customModifierValues` to the line and sums `priceExtraCents` onto `priceUnitCents` (`pos_store.js:1085-1094`).
- **Exclusions & Single/Multi Validation**: Reject conflicting option pairs (`product_template.py:224-235`) and multi-selection on non-`MULTI` modifier groups (`pos_self_order/models/pos_order.py:171-183`).
- **Line Merging Rule**: Two lines merge only if same `menuItemId`, same `discountBps`, same `priceType`, same unit price, same `fullProductName` (same modifiers), same `customerNote`, same `kitchenNote`, same `orderCourseId`, and neither is part of a combo or refund (`pos_order_line.js:242-278`, `pos_restaurant/static/src/app/models/pos_order_line.js:21-31`).

### 3.7 Pricelists
- **4-Level Resolution Hierarchy** (`product_template_accounting.js:90-127`):
  1. Variant rule (`scope = 'VARIANT'`)
  2. MenuItem rule (`scope = 'ITEM'`)
  3. Category rule (`scope = 'CATEGORY'`, walking category ancestors)
  4. Global rule (`scope = 'ALL'`)
  - Within a tier, pick first active rule matching `qty >= minQty` and `startsAt <= now <= endsAt`.
- **Self-Order & Preset Override**: Selecting a `Customer` updates order pricelist/fiscal position *unless* the active `OrderPreset` defines a preset-level pricelist/fiscal position (e.g., Delivery markup pricelist overrides customer pricelist, `pos_order.js:638-644`).

### 3.8 Concurrency, Offline Sync & Security Edge Cases
- **Table Row Lock on Sync**: When two waiters/QR devices sync orders for the same `tableId`, serialize via DB row lock (`SELECT ... FOR UPDATE` or optimistic version/table lock `UPDATE restaurant_table SET updated_at = ...`) and lookup existing `DRAFT` order by `(tableId, state='DRAFT') OR uuid`, merging lines onto the table's active order instead of creating duplicate tabs (`pos_restaurant/models/pos_order.py:32-47`, `pos_restaurant/static/src/app/services/pos_store.js:85-100`).
- **Offline Paid Order Guard**: Persist paid orders immediately (bypass debounce!) in IndexedDB (`localUnsyncedPaidOrderUuids`) and block session closing or cache reset until all offline-paid orders sync (`pos_data_plugin.js:44,347-379`, `order_payment_validation.js:235-241`, `pos_store.js:472-488`).
- **Closed Session Fallback**: If an offline device submits a `PAID` order whose `sessionId` was already closed by a manager, auto-rebind it to the terminal's current `OPENED` session (`pos_order.py:41-60`).
- **Self-Order Server Reprice**: Never trust client totals/prices/taxes from QR/Kiosk endpoints—strip line amounts, re-evaluate prices, attributes, combos, delivery fees, and service fees server-side, and reject negative line subtotals (`pos_self_order/models/pos_order.py:119-204,391-434`, `controllers/orders.py:58-67`).

---

## 4. UX Flows Ranked by Value for Restaurant v1

### P0 — Must-Have for Restaurant v1 Launch
1. **Visual Floor Plan & Table Lifecycle** (`pos_restaurant/static/src/app/screens/floor_screen/`, `floor_plan.js`):
   - Multi-floor tabs, drag-and-drop canvas editor + responsive Kanban fallback on phones (`floor_plan_service.js:160-164`).
   - Live table tiles showing occupancy, guest count, elapsed timer (`orderDuration`), and unsent item badge (`changeCount`).
   - Drag table onto another table (`400ms` dwell) to merge/dock (`parentTableId`), or click Transfer (`startTransferOrder`) to move/merge orders cleanly.
2. **Kitchen Prep Diffing & Multi-Station Routing** (`pos_order.js:790-966`, `pos_ticket_printer_plugin.js:327-485`, `pos_prep_order.py`):
   - One-tap "Enviar a Cocina" prints/sends **only deltas** (`addedQuantity`, `removedQuantity` / cancellations, `noteUpdate`) per station (`Cocina`, `Barra`, `Postres`) filtered by `MenuCategory`, plus `splitPerProduct` option for expediter/label printers.
   - Tracks `PrepOrder`/`PrepLine` in DB so multiple tablets stay synchronized and never double-print the same ticket (`checkPreparationStateAndSentOrderInPreparation`, `pos_store.js:2184-2204`).
3. **Course Firing (`OrderCourse`)** (`pos_restaurant/static/src/app/services/pos_store.js:901-1007`, `pos_order.js:104-213`):
   - Auto-allocate items to courses by category (`Entradas`, `Fuertes`, `Postres`) or create manual courses (`Curso 1`, `Curso 2`).
   - Submitting order auto-fires Course 1; waiters tap "Marchar Curso 2" (`fireCourse`) later to trigger prep ticket for held courses, and can move lines between courses (`transferLinesToCourse`).
4. **Split Bill by Item/Quantity & Transfer** (`pos_restaurant/static/src/app/screens/split_bill_screen/split_bill_screen.js`):
   - Interactive line/unit picker (treats combo parent + children atomically) showing live split subtotal.
   - Supports "Pay Split Now" (creates child order `T5B`, `T5C`, ..., preserves proportional prep lines, discounts, and service fees, deducts guest count) or "Transfer Split to Another Table".
5. **Session Open/Close & Blind/Controlled Cash Drawer** (`opening_control_popup.js`, `closing_popup.js`, `pos_session.py:489-729`):
   - Opening float pre-filled from prior close + denomination counter (`MoneyDetailsPopup`).
   - Mid-shift Cash In / Cash Out (`try_cash_in_out`) with reason & cashier audit.
   - Closing Z-summary comparing expected vs counted cash & card totals, blocking close if open `DRAFT` orders remain for today, requiring `MANAGER` approval if variance `> maxClosingDiffCents`.
6. **Employee PIN / Badge Fast Switching & Role Gates** (`pos_hr/static/src/app/screens/login_screen/login_screen.js`, `access_right_plugin.js`):
   - PIN pad + optional NFC/barcode badge scan; idle timeout locks to Saver/PIN screen (never during active `PaymentScreen`, `pos_store.js:431-433`).
   - 4 granular capabilities (`SUPERVISED`, `RESTRICTIVE`, `CASHIER`, `MANAGER`) gating discounts, refunds, voids, price edits, cash drawer, and session close.
7. **Offline-First Order Capture & Payment Resilience** (`pos_data_plugin.js`, `pos_store.js:1792-1905`, `devices_synchronisation.js`):
   - IndexedDB local store + heartbeat ping (`10s` online / `3s` retry) + idempotent UUID queue (`sync_from_ui`) + WebSocket delta broadcast across POS terminals.
   - Cashiers keep taking orders, printing local ESC/POS receipts, and settling cash payments even if internet drops.

### P1 — High-Value Differentiators (v1.1 / Competitive Edge)
8. **QR Table Self-Ordering ("Order & Pay After Meal" or "Pay Each")** (`pos_self_order/controllers/orders.py`, `self_order_service.js`):
   - Static table QR (`?table_identifier=...`) or staff-generated per-check Dynamic QR (`get_dynamic_qr_url`) with per-order `accessToken`.
   - Menu respects category daypart hours (`availableFromHour..UntilHour`) and instant 86'd `ItemSnooze` WebSocket updates.
   - `MEAL` tab mode lets guests add rounds directly to the table's open `DRAFT` order & fire kitchen tickets; waiter sees updates live on POS.
9. **Tips & Post-Payment Tip Adjustment** (`tip_screen.js`, `order_payment_validation.js:40-56`):
   - Configurable tip % pills (`10% / 15% / 20%`) + custom amount + confirmation dialog if tip exceeds max preset % (`tip_screen.js:117-131`).
   - Supports tip capture both pre-payment and post-authorization (`TipScreen` between card auth and `FeedbackScreen`).
10. **86'd Product Snooze (`ItemSnooze`) & Modifiers/Combos** (`pos_snooze.py`, `product_combo.py`):
    - Two-tap out-of-stock toggle from POS product info popup with optional auto-unsnooze timestamp, synced via WebSocket to all POS tablets and QR menus.

### P2 — Growth & Retention (v1.2+)
11. **Loyalty, Promo Codes, Coupons & Gift Cards** (`loyalty/`, `pos_loyalty/`):
    - Immutable FIFO point ledger (`LoyaltyLedgerEntry`) + customer lookup / barcode coupon scan + eWallet & Gift Card payment/top-up + automatic refund reversal proportional to refunded amount (`pos_loyalty/models/pos_order.py:298-341`).
12. **Self-Service Kiosk Mode** (`pos_self_order` kiosk + stand tracker):
    - Idle timeout reset (`90s`, `self_order_service.js:690-703`), table tent / stand number prompt, payment terminal integration, barcode ticket tracking.

---

## 5. What to Skip as Over-Engineered (Do NOT Replicate in Dolphin v1)

| Odoo Concept | Where Found | Why Skip / What to Do Instead |
|---|---|---|
| **Full ERP Double-Entry Closing Accounting (`account.move`, `account.bank.statement`, partial reversal moves, `payment_term` reconciliation)** | `point_of_sale/models/pos_session.py:851-1348`, `pos_order.py:1292-1834`, `pos_payment_method.py:462-626` | Huge complexity (~900 LOC of journal/reconciliation mechanics). Dolphin should record clean immutable `Order`, `OrderPayment`, `CashMovement`, and `PosSession` Z-close snapshots, and export clean daily accounting summaries / CFDI XMLs (or integrate Contpaq/QuickBooks/Xero via webhook/CSV). |
| **Client-Side Generic ORM / Arbitrary Domain AST Evaluator (`related_models`, `Domain` JSON parsing in `pos_loyalty`)** | `pos_loyalty/models/loyalty_reward.py:77-118`, `point_of_sale/static/src/app/models/related_models/` | Building a generic relational ORM + Python-domain-to-JS interpreter in the browser creates massive sync bugs and security surface (`_replace_ilike_with_in`). Use explicit typed TypeScript schemas, TanStack Query/Zustand + Zod, and explicit relational filters (`categoryIds`, `itemIds`). |
| **`ir.sequence` Date-Range Auto-Creation + Autovacuum GC** | `pos_order.py:283-326`, `pos_config.py:730-762` | Use PostgreSQL `SERIAL` / atomic `UPDATE ... RETURNING` per `(locationId, businessDate)` for daily kitchen tracking numbers and per-organization sequences for order folios. |
| **Recursive Pricelist Chaining (`base = 'pricelist'` -> `base_pricelist_id`) & Margin Clamping** | `product_template_accounting.js:129-171`, `product_pricelist.py:15-19` | Restaurants need simple time-based Happy Hour / branch / delivery-channel prices (`FIXED` or `% OFF`), not recursive multi-currency wholesale margin formulas. |
| **Unified ERP `ProductTemplate` vs `ProductProduct` + `no_variant` / `always` Hybrid Exclusion Matrix** | `product_attribute.py:5-72`, `pos_self_order/models/pos_order.py:153-183` | For restaurants, a clean two-level model (`MenuItem` -> optional `Sizes/Variants` + `ModifierGroups` with min/max selection rules) is dramatically simpler for owners to configure than Odoo's manufacturing variant matrix + `ptav` exclusions. |
| **Hardware IoT Box / Cash Recycler Machines (`Glory`, `Cashdro`, `Cashmatic`) / Multi-Currency Cash Tenders** | `pos_payment_method.py:24-36,112-133`, `pos_payment.py:24-39,269-273` | Skip automated cash recyclers and foreign-currency cash change conversion in v1; support ESC/POS network/USB printers (via local bridge/WebUSB/PrintNode), KDS web screens, and card/QR terminal adapters (Stripe Terminal, Mercado Pago Point, Clip). |
| **Google Places Geocoding + Haversine Radius inside Core POS Presets** | `pos_self_order/models/pos_preset.py:71-165`, `controllers/orders.py:15-25,205-226` | Delivery zones in Mexico/LATAM are usually polygon/colonia/CP-based or handled by delivery aggregators; keep delivery fee flat or zone-table driven rather than coupling core POS config to Google Geocoding failures. |
| **`ir.ui.view` / QWeb Runtime Template Sync & `wkhtmltopdf` Receipt Rasterization** | `pos_session.py:177`, `pos_self_order/controllers/orders.py:289` | Render thermal tickets directly via structured JSON -> ESC/POS commands or React/Canvas print templates; avoid shipping HTML/XML templates over data sync or running `wkhtmltopdf`. |
| **Session Auto-Close Cron by Float-Hour Window** | `pos_session.py:438-488` | Restaurant shifts cross midnight (`23:00`–`02:00`); floating UTC hour comparisons cause edge-case bugs. Close shifts explicitly by manager or branch-timezone end-of-day job if opted in. |
