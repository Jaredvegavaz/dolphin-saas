-- CreateTable
CREATE TABLE "KitchenStation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "printerId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KitchenStation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitchenStationRoute" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "categoryId" TEXT,
    "menuItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KitchenStationRoute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KitchenStation_organizationId_locationId_idx" ON "KitchenStation"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "KitchenStation_printerId_idx" ON "KitchenStation"("printerId");

-- CreateIndex
CREATE UNIQUE INDEX "KitchenStation_locationId_name_key" ON "KitchenStation"("locationId", "name");

-- CreateIndex
CREATE INDEX "KitchenStationRoute_organizationId_locationId_idx" ON "KitchenStationRoute"("organizationId", "locationId");

-- CreateIndex
CREATE INDEX "KitchenStationRoute_stationId_idx" ON "KitchenStationRoute"("stationId");

-- CreateIndex
CREATE UNIQUE INDEX "KitchenStationRoute_locationId_categoryId_key" ON "KitchenStationRoute"("locationId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "KitchenStationRoute_locationId_menuItemId_key" ON "KitchenStationRoute"("locationId", "menuItemId");

-- AddForeignKey
ALTER TABLE "KitchenStation" ADD CONSTRAINT "KitchenStation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStation" ADD CONSTRAINT "KitchenStation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStation" ADD CONSTRAINT "KitchenStation_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "KitchenPrinter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "KitchenStation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "MenuCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A route points to a category or to one dish, never both.
ALTER TABLE "KitchenStationRoute" ADD CONSTRAINT "KitchenStationRoute_one_target_check"
  CHECK (("categoryId" IS NULL) <> ("menuItemId" IS NULL));

GRANT SELECT, INSERT, UPDATE, DELETE ON "KitchenStation", "KitchenStationRoute" TO dolphin_app;

-- Row-Level Security: KitchenStation
ALTER TABLE "KitchenStation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kitchen_station_tenant_isolation" ON "KitchenStation"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: KitchenStationRoute
ALTER TABLE "KitchenStationRoute" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kitchen_station_route_tenant_isolation" ON "KitchenStationRoute"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Until now each active preparation printer acted as a kitchen, so each one becomes a kitchen.
INSERT INTO "KitchenStation" ("id", "organizationId", "locationId", "name", "printerId", "createdAt", "updatedAt")
SELECT
  'ks_' || p."id",
  p."organizationId",
  p."locationId",
  CASE WHEN p.n = 1 THEN p."name" ELSE p."name" || ' (' || p.n || ')' END,
  p."id",
  p."createdAt",
  CURRENT_TIMESTAMP
FROM (
  SELECT kp.*, row_number() OVER (PARTITION BY kp."locationId", kp."name" ORDER BY kp."createdAt", kp."id") AS n
  FROM "KitchenPrinter" kp
  WHERE kp."useType" = 'PREPARATION' AND kp."isActive"
) p;

-- A category listed on several printers went to the oldest one; that stays the same.
INSERT INTO "KitchenStationRoute" ("id", "organizationId", "locationId", "stationId", "categoryId", "updatedAt")
SELECT DISTINCT ON (p."locationId", c."id")
  'kr_' || p."id" || '_' || c."id",
  p."organizationId",
  p."locationId",
  'ks_' || p."id",
  c."id",
  CURRENT_TIMESTAMP
FROM "KitchenPrinter" p
CROSS JOIN LATERAL unnest(p."routedCategoryIds") AS routed("categoryId")
JOIN "MenuCategory" c ON c."id" = routed."categoryId" AND c."organizationId" = p."organizationId"
WHERE p."useType" = 'PREPARATION' AND p."isActive"
ORDER BY p."locationId", c."id", p."createdAt", p."id";
