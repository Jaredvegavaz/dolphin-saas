# Dolphin SaaS — Production & Launch Runbook (es-MX / EN)

Multi-tenant restaurant operations platform (POS, KDS, Inventory & Recipes, Storefront, Loyalty/CRM, CFDI 4.0 Invoicing, Accounting & HR) built for Mexico (`es-MX`, `MXN`, integer cents, basis-point tax rates).

---

## 1. Architecture Overview / Arquitectura (6 Workspaces)

Monorepo managed with **pnpm workspaces** + **Turborepo** on **Node 24** and **TypeScript strict**.

| Workspace | Package | Responsibility |
| --- | --- | --- |
| `apps/web` | `@dolphin/web` | Next.js 16 App Router + React 19 web app (POS, KDS, Backoffice `/app`, Storefront `/r/[slug]`, Self-invoicing `/factura`, Better Auth, API routes, `/api/health`) |
| `packages/db` | `@dolphin/db` | Prisma 6 PostgreSQL schema (`prisma/schema/*.prisma`), migrations, demo seed, RBAC matrix, tenant-scoped client (`getTenantDb`, `withTenantTransaction`) |
| `packages/domain` | `@dolphin/domain` | Pure TypeScript business logic (`decimal.js`, integer cents, CFDI/IVA/IEPS math, inventory/recipe BOM, offline sync) — 100% unit-tested with Vitest |
| `packages/ui` | `@dolphin/ui` | Shared design system (Tailwind v4 tokens, Radix primitives, `motion`, `lucide-react`, `sonner`) |
| `packages/printing` | `@dolphin/printing` | Pure ESC/POS & raster thermal ticket builder (58mm / 80mm kitchen & customer receipts) |
| `packages/i18n` | `@dolphin/i18n` | Localized message catalogs (`es-MX` default) |

---

## 2. Local Development / Desarrollo Local

Prerequisites: **Node >= 24**, **pnpm 12.26.0**, **PostgreSQL 16**.

```bash
cp .env.example .env
pnpm i
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Useful workspace checks:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

---

## 3. Demo Data & Credentials / Datos Demo (`Casa Marea Demo`)

Running `pnpm db:seed` provisions the idempotent demo tenant **`Casa Marea Demo`** (slug: `casa-marea-demo`, RFC `CME240101AB1`) with two branches:

- **Roma Norte** (`roma-norte`, `GENERAL_16` 16% IVA) — Public storefront: **`/r/casa-marea-roma`**
- **Tijuana Frontera** (`tijuana-frontera`, `BORDER_8` 8% IVA)

Seeded organization users & roles:

| Email | Name | Org Role | POS Role |
| --- | --- | --- | --- |
| `sofia@casamarea.mx` | Sofía Mendoza | `owner` | — |
| `diego@casamarea.mx` | Diego Navarro | `admin` | — |
| `carlos@casamarea.mx` | Carlos Herrera | `manager` | `MANAGER` (`CM-MGR-01`) |
| `valeria@casamarea.mx` | Valeria Cruz | `cashier` | `CASHIER` (`CM-CSH-01`) |
| `mateo@casamarea.mx` | Mateo Ruiz | `waiter` | `SUPERVISED` (`CM-WTR-01`) |
| `elena@casamarea.mx` | Elena Morales | `kitchen` | `KITCHEN` (`CM-KIT-01`) |

> Note: Seeded users represent organization memberships and employee profiles without hardcoded passwords; create credentials via `/registro` or configure Better Auth accounts in your environment.

---

## 4. Production Environment Variables / Variables de Entorno

### Required (Core)

| Variable | Description | Example |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (pooled/direct) | `postgresql://dolphin:secret@db.internal:5432/dolphin?sslmode=require` |
| `BETTER_AUTH_SECRET` | 64-char hex secret (`openssl rand -hex 32`) | `replace-with-64-char-hex-secret` |
| `BETTER_AUTH_URL` | Canonical server base URL for Better Auth | `https://app.tudominio.mx` |
| `NEXT_PUBLIC_APP_URL` | Public web origin used in client links & QR codes | `https://app.tudominio.mx` |

### Optional Integrations / Integraciones Opcionales

- **Facturama PAC (CFDI 4.0 Timbrado):** Configured per-organization in `FiscalConfig` (`/app/facturacion` — PAC sandbox/production credentials & CSD `.cer`/`.key` stored server-side). Optional env overrides if using a global sandbox key: `FACTURAMA_USER`, `FACTURAMA_PASSWORD`, `FACTURAMA_SANDBOX=true`.
- **Resend (Transactional Email / Envío de Facturas y Recibos):** `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (e.g. `facturacion@tudominio.mx`).
- **Supabase Realtime (Multi-terminal KDS / POS Push):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (when not configured, KDS/POS falls back to built-in SSE `/api/realtime/events`).

---

## 5. Vercel Deployment / Despliegue en Vercel

1. Connect the repository in Vercel and set **Root Directory** to `apps/web` (or keep monorepo root with **Install Command**: `pnpm i` and **Build Command**: `pnpm --filter @dolphin/db db:generate && pnpm --filter @dolphin/web build`).
2. Ensure **Node.js Version** is **24.x**.
3. Configure `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `NEXT_PUBLIC_APP_URL` in Vercel Environment Variables.
4. Run Prisma migrations against your production Postgres before promoting traffic:
   ```bash
   DATABASE_URL="<prod-url>" pnpm --filter @dolphin/db exec prisma migrate deploy
   ```
5. Verify `/api/health` returns HTTP `200` (`{"ok":true,"status":"healthy"}`).

---

## 6. Docker VPS Deployment / Despliegue en VPS con Docker

The repository includes a multi-stage `Dockerfile` (`output: "standalone"`, Node 24 Alpine, non-root `nodejs` user, port `3000`, `HEALTHCHECK` on `/api/health`) and `docker-compose.prod.yml` (`postgres:16-alpine` + `web`).

```bash
# 1. Create production env file
cat << 'EOF' > .env.prod
POSTGRES_USER=dolphin
POSTGRES_PASSWORD=change-this-strong-password
POSTGRES_DB=dolphin
DATABASE_URL=postgresql://dolphin:change-this-strong-password@postgres:5432/dolphin
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BETTER_AUTH_URL=https://app.tudominio.mx
NEXT_PUBLIC_APP_URL=https://app.tudominio.mx
EOF

# 2. Build and start services
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# 3. Apply migrations (and optionally seed demo data in staging)
DATABASE_URL="postgresql://dolphin:change-this-strong-password@localhost:5432/dolphin" \
  pnpm --filter @dolphin/db exec prisma migrate deploy

# 4. Verify health
curl -fsS http://127.0.0.1:3000/api/health
```

Place Caddy or Nginx in front of port `3000` for TLS termination (`https://app.tudominio.mx`).

---

## 7. PostgreSQL Backup & Restore / Respaldo y Restauración

### Backup (`pg_dump`)

```bash
# Docker Compose deployment
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U dolphin -d dolphin --format=custom --no-owner --no-acl \
  > "dolphin_backup_$(date +%Y%m%d_%H%M%S).dump"

# Direct Postgres host
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl \
  -f "dolphin_backup_$(date +%Y%m%d_%H%M%S).dump"
```

### Restore (`pg_restore`)

```bash
# Stop web traffic before restoring into a clean target database
docker compose -f docker-compose.prod.yml stop web

cat dolphin_backup_YYYYMMDD_HHMMSS.dump | \
  docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U dolphin -d dolphin --clean --if-exists --no-owner --no-acl

docker compose -f docker-compose.prod.yml start web
```
