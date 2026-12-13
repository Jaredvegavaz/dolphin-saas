-- CreateEnum
CREATE TYPE "CustomerVisitSource" AS ENUM ('POS_DINE_IN', 'POS_TAKEOUT', 'STOREFRONT_PICKUP', 'STOREFRONT_DELIVERY', 'QR_TABLE');

-- CreateEnum
CREATE TYPE "CouponDiscountType" AS ENUM ('PERCENT', 'FIXED_CENTS');

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "preferredLocationId" TEXT,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "phoneE164" TEXT,
    "birthday" TIMESTAMP(3),
    "loyaltyCardCode" TEXT,
    "pointsBalance" INTEGER NOT NULL DEFAULT 0,
    "totalVisits" INTEGER NOT NULL DEFAULT 0,
    "totalSpendCents" INTEGER NOT NULL DEFAULT 0,
    "lastVisitAt" TIMESTAMP(3),
    "tags" TEXT[],
    "notes" TEXT,
    "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerVisit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "source" "CustomerVisitSource" NOT NULL,
    "posOrderId" TEXT,
    "spentCents" INTEGER NOT NULL,
    "pointsEarned" INTEGER NOT NULL DEFAULT 0,
    "pointsRedeemed" INTEGER NOT NULL DEFAULT 0,
    "visitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyProgram" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "earnCentsPerPoint" INTEGER NOT NULL DEFAULT 1000,
    "redeemCentsPerPoint" INTEGER NOT NULL DEFAULT 100,
    "minRedeemPoints" INTEGER NOT NULL DEFAULT 50,
    "pointsExpiryDays" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyCoupon" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "programId" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "discountType" "CouponDiscountType" NOT NULL,
    "discountValue" INTEGER NOT NULL,
    "minOrderCents" INTEGER NOT NULL DEFAULT 0,
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyLedgerEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "posOrderId" TEXT,
    "deltaPoints" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorefrontConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "tagline" TEXT,
    "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
    "qrSelfOrderEnabled" BOOLEAN NOT NULL DEFAULT true,
    "prepTimeMinutesDefault" INTEGER NOT NULL DEFAULT 25,
    "operatingHoursJson" JSONB,
    "deliveryWebhookSecret" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StorefrontConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryZone" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "postalCodes" TEXT[],
    "feeCents" INTEGER NOT NULL,
    "freeDeliveryOverCents" INTEGER,
    "minOrderCents" INTEGER NOT NULL DEFAULT 0,
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 40,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicOrderTrackingToken" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "posOrderId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicOrderTrackingToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Customer_organizationId_idx" ON "Customer"("organizationId");

-- CreateIndex
CREATE INDEX "Customer_organizationId_phoneE164_idx" ON "Customer"("organizationId", "phoneE164");

-- CreateIndex
CREATE INDEX "Customer_organizationId_email_idx" ON "Customer"("organizationId", "email");

-- CreateIndex
CREATE INDEX "Customer_preferredLocationId_idx" ON "Customer"("preferredLocationId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_organizationId_loyaltyCardCode_key" ON "Customer"("organizationId", "loyaltyCardCode");

-- CreateIndex
CREATE INDEX "CustomerVisit_organizationId_idx" ON "CustomerVisit"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerVisit_organizationId_locationId_visitedAt_idx" ON "CustomerVisit"("organizationId", "locationId", "visitedAt");

-- CreateIndex
CREATE INDEX "CustomerVisit_customerId_visitedAt_idx" ON "CustomerVisit"("customerId", "visitedAt");

-- CreateIndex
CREATE INDEX "CustomerVisit_posOrderId_idx" ON "CustomerVisit"("posOrderId");

-- CreateIndex
CREATE INDEX "LoyaltyProgram_organizationId_idx" ON "LoyaltyProgram"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyProgram_organizationId_name_key" ON "LoyaltyProgram"("organizationId", "name");

-- CreateIndex
CREATE INDEX "LoyaltyCoupon_organizationId_idx" ON "LoyaltyCoupon"("organizationId");

-- CreateIndex
CREATE INDEX "LoyaltyCoupon_organizationId_isActive_idx" ON "LoyaltyCoupon"("organizationId", "isActive");

-- CreateIndex
CREATE INDEX "LoyaltyCoupon_programId_idx" ON "LoyaltyCoupon"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyCoupon_organizationId_code_key" ON "LoyaltyCoupon"("organizationId", "code");

-- CreateIndex
CREATE INDEX "LoyaltyLedgerEntry_organizationId_idx" ON "LoyaltyLedgerEntry"("organizationId");

-- CreateIndex
CREATE INDEX "LoyaltyLedgerEntry_organizationId_locationId_idx" ON "LoyaltyLedgerEntry"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "LoyaltyLedgerEntry_customerId_createdAt_idx" ON "LoyaltyLedgerEntry"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "LoyaltyLedgerEntry_programId_idx" ON "LoyaltyLedgerEntry"("programId");

-- CreateIndex
CREATE INDEX "LoyaltyLedgerEntry_posOrderId_idx" ON "LoyaltyLedgerEntry"("posOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "StorefrontConfig_locationId_key" ON "StorefrontConfig"("locationId");

-- CreateIndex
CREATE UNIQUE INDEX "StorefrontConfig_slug_key" ON "StorefrontConfig"("slug");

-- CreateIndex
CREATE INDEX "StorefrontConfig_organizationId_idx" ON "StorefrontConfig"("organizationId");

-- CreateIndex
CREATE INDEX "DeliveryZone_organizationId_idx" ON "DeliveryZone"("organizationId");

-- CreateIndex
CREATE INDEX "DeliveryZone_organizationId_locationId_isActive_idx" ON "DeliveryZone"("organizationId", "locationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryZone_organizationId_locationId_name_key" ON "DeliveryZone"("organizationId", "locationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PublicOrderTrackingToken_posOrderId_key" ON "PublicOrderTrackingToken"("posOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicOrderTrackingToken_tokenHash_key" ON "PublicOrderTrackingToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PublicOrderTrackingToken_organizationId_idx" ON "PublicOrderTrackingToken"("organizationId");

-- CreateIndex
CREATE INDEX "PublicOrderTrackingToken_organizationId_locationId_idx" ON "PublicOrderTrackingToken"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "PublicOrderTrackingToken_expiresAt_idx" ON "PublicOrderTrackingToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_preferredLocationId_fkey" FOREIGN KEY ("preferredLocationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerVisit" ADD CONSTRAINT "CustomerVisit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerVisit" ADD CONSTRAINT "CustomerVisit_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerVisit" ADD CONSTRAINT "CustomerVisit_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerVisit" ADD CONSTRAINT "CustomerVisit_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyProgram" ADD CONSTRAINT "LoyaltyProgram_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyCoupon" ADD CONSTRAINT "LoyaltyCoupon_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyCoupon" ADD CONSTRAINT "LoyaltyCoupon_programId_fkey" FOREIGN KEY ("programId") REFERENCES "LoyaltyProgram"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedgerEntry" ADD CONSTRAINT "LoyaltyLedgerEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedgerEntry" ADD CONSTRAINT "LoyaltyLedgerEntry_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedgerEntry" ADD CONSTRAINT "LoyaltyLedgerEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedgerEntry" ADD CONSTRAINT "LoyaltyLedgerEntry_programId_fkey" FOREIGN KEY ("programId") REFERENCES "LoyaltyProgram"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedgerEntry" ADD CONSTRAINT "LoyaltyLedgerEntry_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorefrontConfig" ADD CONSTRAINT "StorefrontConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorefrontConfig" ADD CONSTRAINT "StorefrontConfig_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryZone" ADD CONSTRAINT "DeliveryZone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryZone" ADD CONSTRAINT "DeliveryZone_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicOrderTrackingToken" ADD CONSTRAINT "PublicOrderTrackingToken_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicOrderTrackingToken" ADD CONSTRAINT "PublicOrderTrackingToken_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicOrderTrackingToken" ADD CONSTRAINT "PublicOrderTrackingToken_posOrderId_fkey" FOREIGN KEY ("posOrderId") REFERENCES "PosOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ensure dolphin_app has CRUD grants on all newly created tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dolphin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dolphin_app;

-- Row-Level Security: Customer
ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" FORCE ROW LEVEL SECURITY;
CREATE POLICY "customer_tenant_isolation" ON "Customer"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: CustomerVisit
ALTER TABLE "CustomerVisit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerVisit" FORCE ROW LEVEL SECURITY;
CREATE POLICY "customer_visit_tenant_isolation" ON "CustomerVisit"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: LoyaltyProgram
ALTER TABLE "LoyaltyProgram" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoyaltyProgram" FORCE ROW LEVEL SECURITY;
CREATE POLICY "loyalty_program_tenant_isolation" ON "LoyaltyProgram"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: LoyaltyCoupon
ALTER TABLE "LoyaltyCoupon" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoyaltyCoupon" FORCE ROW LEVEL SECURITY;
CREATE POLICY "loyalty_coupon_tenant_isolation" ON "LoyaltyCoupon"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: LoyaltyLedgerEntry
ALTER TABLE "LoyaltyLedgerEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoyaltyLedgerEntry" FORCE ROW LEVEL SECURITY;
CREATE POLICY "loyalty_ledger_entry_tenant_isolation" ON "LoyaltyLedgerEntry"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: StorefrontConfig
ALTER TABLE "StorefrontConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StorefrontConfig" FORCE ROW LEVEL SECURITY;
CREATE POLICY "storefront_config_tenant_isolation" ON "StorefrontConfig"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: DeliveryZone
ALTER TABLE "DeliveryZone" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DeliveryZone" FORCE ROW LEVEL SECURITY;
CREATE POLICY "delivery_zone_tenant_isolation" ON "DeliveryZone"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: PublicOrderTrackingToken
ALTER TABLE "PublicOrderTrackingToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicOrderTrackingToken" FORCE ROW LEVEL SECURITY;
CREATE POLICY "public_order_tracking_token_tenant_isolation" ON "PublicOrderTrackingToken"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));
