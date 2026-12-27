#!/usr/bin/env sh
# Vercel build (Root Directory = apps/web). See README section 5.
set -eu

pnpm --filter @dolphin/db db:generate

# Migrations need a session (non-transaction-pooled) connection: DIRECT_URL when set.
if [ "${VERCEL_ENV:-}" = "production" ]; then
  DATABASE_URL="${DIRECT_URL:-$DATABASE_URL}" pnpm --filter @dolphin/db exec prisma migrate deploy
# Previews only touch a database marked as a demo one, never the production database.
elif [ "${VERCEL_ENV:-}" = "preview" ] && [ "${DEMO_DATABASE:-}" = "1" ]; then
  DATABASE_URL="${DIRECT_URL:-$DATABASE_URL}" pnpm --filter @dolphin/db exec prisma migrate deploy
  DATABASE_URL="${DIRECT_URL:-$DATABASE_URL}" pnpm --filter @dolphin/db db:seed --if-empty
fi

pnpm --filter @dolphin/web build
