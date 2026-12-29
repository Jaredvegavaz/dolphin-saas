-- AlterTable
ALTER TABLE "KitchenStation" ADD COLUMN     "usesScreen" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "PosOrder" ADD COLUMN     "kitchenOnPaper" BOOLEAN NOT NULL DEFAULT false;

-- Restaurants that signed up before every branch was created with a register, ways to pay, taxes
-- and a kitchen could not charge. Only what is completely missing is added.
INSERT INTO "Tax" ("id", "organizationId", "code", "name", "receiptLabel", "taxCategory", "rateBps", "priceInclude", "includeBaseAmount", "isBaseAffected", "sequence", "satTaxCode", "satFactorType", "updatedAt")
SELECT gen_random_uuid()::text, o."id", t.code, t.name, t.label, t.category::"TaxCategory", t.rate, true, t.include_base, t.base_affected, t.seq, t.sat, 'TASA', CURRENT_TIMESTAMP
FROM "Organization" o
CROSS JOIN (VALUES
  ('IVA_16', 'IVA 16%', 'IVA 16%', 'IVA', 1600, false, true, 20, '002'),
  ('IVA_8', 'IVA 8% Frontera', 'IVA 8%', 'IVA', 800, false, true, 20, '002'),
  ('IEPS_8', 'IEPS 8%', 'IEPS 8%', 'IEPS', 800, true, false, 10, '003'),
  ('IVA_0', 'IVA 0%', 'IVA 0%', 'IVA', 0, false, true, 20, '002')
) AS t(code, name, label, category, rate, include_base, base_affected, seq, sat)
WHERE NOT EXISTS (SELECT 1 FROM "Tax" x WHERE x."organizationId" = o."id");

INSERT INTO "FiscalPosition" ("id", "organizationId", "name", "updatedAt")
SELECT gen_random_uuid()::text, o."id", 'Frontera 8%', CURRENT_TIMESTAMP
FROM "Organization" o
WHERE EXISTS (SELECT 1 FROM "Location" l WHERE l."organizationId" = o."id" AND l."taxZone" = 'BORDER_8')
  AND NOT EXISTS (SELECT 1 FROM "FiscalPosition" f WHERE f."organizationId" = o."id" AND f."name" = 'Frontera 8%');

INSERT INTO "FiscalPositionTaxMap" ("id", "organizationId", "fiscalPositionId", "sourceTaxId", "destTaxId", "updatedAt")
SELECT gen_random_uuid()::text, f."organizationId", f."id", s."id", d."id", CURRENT_TIMESTAMP
FROM "FiscalPosition" f
JOIN "Tax" s ON s."organizationId" = f."organizationId" AND s."code" = 'IVA_16'
JOIN "Tax" d ON d."organizationId" = f."organizationId" AND d."code" = 'IVA_8'
WHERE f."name" = 'Frontera 8%'
  AND NOT EXISTS (SELECT 1 FROM "FiscalPositionTaxMap" m WHERE m."fiscalPositionId" = f."id" AND m."sourceTaxId" = s."id");

INSERT INTO "PosTerminalConfig" ("id", "organizationId", "locationId", "name", "tipPresetBps", "defaultFiscalPositionId", "updatedAt")
SELECT gen_random_uuid()::text, l."organizationId", l."id", 'Caja principal', ARRAY[1000, 1500, 2000],
  CASE WHEN l."taxZone" = 'BORDER_8' THEN (
    SELECT f."id" FROM "FiscalPosition" f WHERE f."organizationId" = l."organizationId" AND f."name" = 'Frontera 8%'
  ) END,
  CURRENT_TIMESTAMP
FROM "Location" l
WHERE NOT EXISTS (SELECT 1 FROM "PosTerminalConfig" t WHERE t."locationId" = l."id");

INSERT INTO "PaymentMethodConfig" ("id", "organizationId", "locationId", "name", "bucket", "satFormaPagoCode", "opensCashDrawer", "sequence", "updatedAt")
SELECT gen_random_uuid()::text, l."organizationId", l."id", m.name, m.bucket::"PaymentMethodBucket", m.sat, m.drawer, m.seq, CURRENT_TIMESTAMP
FROM "Location" l
CROSS JOIN (VALUES
  ('Efectivo', 'CASH', '01', true, 10),
  ('Tarjeta', 'CARD', '04', false, 20),
  ('Transferencia', 'TRANSFER', '03', false, 30)
) AS m(name, bucket, sat, drawer, seq)
WHERE NOT EXISTS (SELECT 1 FROM "PaymentMethodConfig" p WHERE p."locationId" = l."id");

INSERT INTO "KitchenStation" ("id", "organizationId", "locationId", "name", "printerId", "updatedAt")
SELECT gen_random_uuid()::text, l."organizationId", l."id", 'Cocina', (
    SELECT p."id" FROM "KitchenPrinter" p
    WHERE p."locationId" = l."id" AND p."useType" = 'PREPARATION' AND p."isActive"
    ORDER BY p."createdAt" LIMIT 1
  ), CURRENT_TIMESTAMP
FROM "Location" l
WHERE NOT EXISTS (SELECT 1 FROM "KitchenStation" k WHERE k."locationId" = l."id");
