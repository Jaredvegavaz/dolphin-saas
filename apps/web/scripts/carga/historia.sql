-- Paid orders of past days, so the test runs on a database with history. Needs a superuser.
-- psql -v desde=0 -v partes=4 -v dias=90 -f historia.sql
SET session_replication_role = replica;
CREATE TEMP TABLE pedidos AS
SELECT 'h' || l.n || '-' || d || '-' || o AS id, l."organizationId", l.id AS "locationId", o,
  (date_trunc('day', now()) - make_interval(days => d) + make_interval(mins => 840 + (random() * 780)::int))::timestamp AS t,
  (15000 + random() * 40000)::int AS a
FROM (SELECT *, row_number() OVER (ORDER BY id) AS n FROM "Location") l,
  generate_series(1, :dias) d, generate_series(1, 100) o
WHERE l.n % :partes = :desde;
INSERT INTO "PosOrder" (id, "organizationId", "locationId", uuid, "orderNumber", "dailyFolio", "ticketCode", state,
  "subtotalExclCents", "taxCents", "totalCents", "paidCents", "paidAt", "createdAt", "updatedAt")
SELECT id, "organizationId", "locationId", id, id, o, 'H' || o, 'PAID', a, a * 16 / 100, a + a * 16 / 100,
  a + a * 16 / 100, t, t - interval '50 minutes', t FROM pedidos;
INSERT INTO "PosOrderLine" (id, "organizationId", "orderId", uuid, "menuItemId", "productNameSnapshot", qty,
  "completedQty", "deliveredQty", "unitPriceCents", "unitCostCents", "subtotalExclCents", "taxCents",
  "subtotalInclCents", "taxSnapshotJson", "kdsItemStatus", "createdAt", "updatedAt")
SELECT p.id || '-' || k, p."organizationId", p.id, p.id || '-' || k, m.ids[1 + (p.o + k * 7) % 40], 'Platillo', 1, 1, 1,
  p.a / 3, p.a / 9, p.a / 3, p.a / 19, p.a / 3 + p.a / 19, '[]', 'DELIVERED', p.t, p.t
FROM pedidos p
  JOIN (SELECT "organizationId", array_agg(id) AS ids FROM "MenuItem" GROUP BY 1) m USING ("organizationId"),
  generate_series(1, 3) k;
INSERT INTO "OrderPayment" (id, "organizationId", "locationId", "orderId", "paymentMethodId", uuid, "amountCents",
  "createdAt", "updatedAt")
SELECT p.id, p."organizationId", p."locationId", p.id, c.id, p.id, p.a + p.a * 16 / 100, p.t, p.t
FROM pedidos p JOIN "PaymentMethodConfig" c ON c."locationId" = p."locationId" AND c.bucket = 'CARD';
