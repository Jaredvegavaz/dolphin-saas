-- AlterTable
ALTER TABLE "StorefrontConfig" ADD COLUMN     "announcement" TEXT,
ADD COLUMN     "brandColor" TEXT,
ADD COLUMN     "coverUrl" TEXT,
ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "facebook" TEXT,
ADD COLUMN     "hoursText" TEXT,
ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "whatsapp" TEXT;

-- CreateTable
CREATE TABLE "StorefrontSlugAlias" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorefrontSlugAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadedImage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StorefrontSlugAlias_slug_key" ON "StorefrontSlugAlias"("slug");

-- CreateIndex
CREATE INDEX "StorefrontSlugAlias_organizationId_idx" ON "StorefrontSlugAlias"("organizationId");

-- CreateIndex
CREATE INDEX "StorefrontSlugAlias_locationId_idx" ON "StorefrontSlugAlias"("locationId");

-- CreateIndex
CREATE INDEX "UploadedImage_organizationId_createdAt_idx" ON "UploadedImage"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "StorefrontSlugAlias" ADD CONSTRAINT "StorefrontSlugAlias_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorefrontSlugAlias" ADD CONSTRAINT "StorefrontSlugAlias_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadedImage" ADD CONSTRAINT "UploadedImage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-Level Security: StorefrontSlugAlias
ALTER TABLE "StorefrontSlugAlias" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "storefront_slug_alias_tenant_isolation" ON "StorefrontSlugAlias"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

-- Row-Level Security: UploadedImage
ALTER TABLE "UploadedImage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "uploaded_image_tenant_isolation" ON "UploadedImage"
  FOR ALL
  USING (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true))
  WITH CHECK (NULLIF(current_setting('app.current_organization_id', true), '') IS NOT NULL AND "organizationId" = current_setting('app.current_organization_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON "StorefrontSlugAlias", "UploadedImage" TO dolphin_app;
