#!/usr/bin/env bash
# Crea un código para que un correo pueda abrir su cuenta. Úsalo para tu primera cuenta;
# después se hace desde la pantalla "Socios Fundadores".
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
exige_instalacion

correo="$(tr '[:upper:]' '[:lower:]' <<<"${1:-}")"
[[ "$correo" =~ ^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$ ]] || falla "Escribe el correo. Ejemplo: bash deploy/invitar.sh ana@correo.com"

# Debe dar la misma huella que apps/web/src/lib/invitation-code.ts
codigo="$(LC_ALL=C tr -dc '23456789ABCDEFGHJKMNPQRSTVWXYZ' < <(openssl rand 4096) | cut -c1-10)"
[ "${#codigo}" -eq 10 ] || falla "No se pudo crear el código. Intenta de nuevo."
huella="$(printf '%s' "$codigo" | sha256sum | cut -d' ' -f1)"

compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -v correo="$correo" -v huella="$huella" \
  -U "$(lee_env POSTGRES_USER)" -d "$(lee_env POSTGRES_DB)" <<'SQL'
BEGIN;
DELETE FROM "RegistrationInvitation" WHERE "email" = :'correo' AND "usedAt" IS NULL;
INSERT INTO "RegistrationInvitation" ("id", "codeHash", "email", "expiresAt", "updatedAt")
VALUES (gen_random_uuid()::text, :'huella', :'correo', now() AT TIME ZONE 'UTC' + interval '14 days', now() AT TIME ZONE 'UTC');
COMMIT;
SQL

echo "Código para $correo: ${codigo:0:5}-${codigo:5}"
echo "Crea la cuenta en $(lee_env NEXT_PUBLIC_APP_URL)/registro con ese mismo correo. Vence en 14 días."
