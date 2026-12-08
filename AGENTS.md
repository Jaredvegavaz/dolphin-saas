# Dolphin — Architecture & Conventions (source of truth for all contributors/agents)

Multi-tenant restaurant SaaS (Mexico first, es-MX). Clean-room reimplementation of Odoo concepts:
NEVER copy code from `.reference/odoo` (LGPLv3). Read it only for concepts. Specs live in
`docs/specs/*.md`. Legacy app (read-only reference): `/home/daniel/Documentos/nav`.

## Stack
- pnpm workspaces + Turborepo. Node 24. TypeScript strict (`noUncheckedIndexedAccess`).
- `apps/web`: Next.js 16 App Router + React 19. Next 16 has breaking changes vs. older docs:
  read `node_modules/next/dist/docs/` before using an API (`proxy.ts` replaces `middleware.ts`).
- `packages/domain`: pure TS business logic, zero runtime deps except `decimal.js`; 100% unit-tested (Vitest).
- `packages/db`: Prisma + PostgreSQL. Local dev DB: `postgresql://dolphin:dolphin@localhost:5432/dolphin`.
- `packages/ui`: design system (Tailwind v4 tokens, Radix primitives, `motion`, `lucide-react`, `sonner`).
- `packages/printing`: ESC/POS + raster ticket generation (pure).
- `packages/i18n`: message catalogs (`es-MX` default).
- Validation: `zod` at every boundary. Auth: Better Auth (+ organization plugin). Employee PIN: argon2.

## Data rules
- Money: integer cents (`Int`), never floats. Rates: basis points (`Int`, 1600 = 16%).
- Quantities / UoM factors: `Decimal` (Prisma `@db.Decimal(14,4)` / `(18,8)`), `decimal.js` in domain.
- IDs: `cuid2` strings. Timestamps: `createdAt`, `updatedAt` on every table.
- Tenancy: every tenant table has `organizationId`; branch-scoped tables also `locationId`.
  All queries go through the tenant-scoped Prisma client (`getTenantDb(ctx)`), plus Postgres RLS.
- Offline-created records carry a client `uuid` (unique) for idempotent upserts.
- Server is authoritative for prices, taxes, totals. Never trust client amounts.

## Code rules
- No file > 400 lines; split components. No `any`. No `window.confirm`/`alert`.
- Server Actions / route handlers: `zod` parse -> authorize (role + tenant) -> domain -> db.
- UI: only design-system tokens (no raw hex/font in app code). Every interactive element has
  `:focus-visible`; every animation honours `prefers-reduced-motion`; touch targets >= 44px.
- Copy in Spanish (México) via `packages/i18n`; code identifiers in English.
- Tests: domain = Vitest unit; app = Playwright e2e for critical flows.
- Commits: Conventional Commits.

## Commands
`pnpm i` · `pnpm dev` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build` · `pnpm db:migrate` · `pnpm db:seed`
