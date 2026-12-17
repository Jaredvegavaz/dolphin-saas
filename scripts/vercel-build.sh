#!/usr/bin/env sh
# Vercel build (Root Directory = apps/web). See README section 5.
set -eu

pnpm --filter @dolphin/db db:generate

# Apply pending Prisma migrations on production deploys only, so preview
# builds never touch the production database. Migrations need a session
# (non-transaction-pooled) connection: DIRECT_URL when set.
if [ "${VERCEL_ENV:-}" = "production" ]; then
  DATABASE_URL="${DIRECT_URL:-$DATABASE_URL}" pnpm --filter @dolphin/db exec prisma migrate deploy
fi

pnpm --filter @dolphin/web build
