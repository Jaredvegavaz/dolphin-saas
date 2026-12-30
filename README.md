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

`pnpm test` needs a migrated test database (used by `packages/db` and the concurrency tests in `apps/web`):

```bash
createdb dolphin_test
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @dolphin/db exec prisma migrate deploy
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

- **Facturama PAC (CFDI 4.0 Timbrado):** próximamente, todavía no conectado. Las acciones de CFDI están bloqueadas en `apps/web/src/lib/cfdi-availability.ts` porque el único adaptador PAC es un simulador.
- **Resend (Transactional Email / Envío de Facturas y Recibos):** `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (e.g. `facturacion@tudominio.mx`).
- **Supabase Realtime broadcast (optional):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only). The web clients currently listen through the built-in SSE stream `/api/realtime/events` (Postgres `LISTEN/NOTIFY`: triggers announce each change and screens refresh only then). It needs a direct or session connection: set `DIRECT_URL` when `DATABASE_URL` goes through a transaction pooler. You do not need Supabase for live updates.
- **Ready-order alerts on waiters' phones (Web Push):** nothing to configure. The signing keys are derived from `BETTER_AUTH_SECRET` (`apps/web/src/lib/ready-alerts/push-keys.ts`). A phone belongs to one address, so moving Dolphin to another domain means turning the alerts on again. Browsers require HTTPS, and iPhone also requires iOS 16.4 and Dolphin on the home screen.

---

## 5. Vercel Deployment / Despliegue en Vercel

### 5.1 Base de datos / Database

Usa un Postgres 16 administrado (Neon, Supabase o RDS), **en la misma región que tus funciones de Vercel** (por ejemplo `iad1` / `us-east-1`).

- El usuario con el que te conectas debe ser **dueño de la base y tener `CREATEROLE`**: la primera migración crea el rol `dolphin_app` (sin `BYPASSRLS`), que la app usa con `SET LOCAL ROLE` para aplicar RLS. El usuario por defecto de Neon y el `postgres` de Supabase ya cumplen esto.
- Necesitas **dos URLs**:
  - **Pooled** (PgBouncer / Supavisor, modo transacción) para la app → `DATABASE_URL`. Agrega `?pgbouncer=true&connection_limit=1` (y `sslmode=require`).
  - **Directa o de sesión** para las migraciones → `DIRECT_URL`. En Supabase usa el *Session pooler* (puerto `5432`): la conexión directa es solo IPv6 y Vercel no la alcanza.
- **Supabase:** su Data API expone el esquema `public` a las llaves `anon`/`authenticated`. Antes del primer deploy revoca esos permisos (la app no usa la Data API):
  ```sql
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  ```

### 5.2 Proyecto en Vercel

1. Importa el repositorio y pon **Root Directory = `apps/web`**. `apps/web/vercel.json` ya define el install y el build (`scripts/vercel-build.sh`: `prisma generate`, migraciones en producción y `next build`).
2. **Settings → General → Node.js Version: 24.x.**
3. Variables de entorno (Production):

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | URL **pooled** con `?pgbouncer=true&connection_limit=1&sslmode=require` |
| `DIRECT_URL` | URL directa o *session pooler*, para migraciones y avisos en tiempo real |
| `BETTER_AUTH_SECRET` | `openssl rand -hex 32` |
| `BETTER_AUTH_URL` | `https://app.tudominio.mx` (o `https://<proyecto>.vercel.app`) |
| `NEXT_PUBLIC_APP_URL` | igual que `BETTER_AUTH_URL` (se fija en el build: redeploy si cambia) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (para que Vercel use `pnpm@12.26.0` de `packageManager`) |

> **Versiones de prueba (Preview):** toman su dirección de Vercel, así que no definas ahí `BETTER_AUTH_URL` ni `NEXT_PUBLIC_APP_URL`. Dales una base de datos aparte con `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET` y `DEMO_DATABASE=1`, solo en *Preview*: cada build aplica las migraciones, carga Casa Marea Demo si la base está vacía y muestra los accesos de ejemplo. Nunca pongas `DEMO_DATABASE` junto a la base real. Mantén activa la protección de Vercel: las contraseñas de ejemplo son públicas.

### 5.3 Migraciones

Se aplican **solas en cada deploy de producción** (`VERCEL_ENV=production`) con `prisma migrate deploy` sobre `DIRECT_URL`; los previews solo migran una base marcada con `DEMO_DATABASE=1`. Para correrlas a mano:

```bash
DATABASE_URL="<url-directa>" pnpm --filter @dolphin/db exec prisma migrate deploy
# Opcional, solo en staging/demo:
DATABASE_URL="<url-directa>" pnpm --filter @dolphin/db db:seed
```

### 5.4 Verificación

`https://<tu-dominio>/api/health` debe responder `200` (`{"ok":true,"status":"healthy"}`).

### 5.5 Notas

- Tiempo real: `/api/realtime/events` es un stream SSE con `maxDuration = 300`; al cortarse, los clientes se reconectan solos.
- Impresión térmica: el print hub consulta `/api/print/jobs/claim` cuando la base avisa que hay un ticket nuevo, así que funciona igual en Vercel.

---

## 6. Self-hosted Deployment / Instalación en laptop o VPS

`docker-compose.prod.yml` runs `postgres`, one-shot `migrate`, `web` and an optional public entry: `caddy` (automatic HTTPS) or a Cloudflare tunnel. PostgreSQL is never published and `web` only listens on `127.0.0.1`.

```bash
bash deploy/instalar.sh     # creates strong secrets, builds, migrates, schedules hourly backups
bash deploy/actualizar.sh   # backs up, updates, and rolls back if the new version does not respond
```

Step-by-step guide in Spanish: [`deploy/LEEME.md`](deploy/LEEME.md).

---

## 7. PostgreSQL Backup & Restore / Respaldo y Restauración

```bash
bash deploy/respaldar.sh                                      # encrypted, verified copy in respaldos/
bash deploy/restaurar.sh respaldos/dolphin-FECHA.dump.gpg     # keeps the previous database under another name
```

Do not pass `--no-acl` to `pg_dump`: tenant isolation depends on the grants of the `dolphin_app` role.
