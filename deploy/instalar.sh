#!/usr/bin/env bash
# Instala Dolphin en este equipo. Se puede repetir: nunca reemplaza las claves ya creadas.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

for programa in docker curl gpg openssl git; do
  command -v "$programa" >/dev/null || falla "Falta instalar \"$programa\"."
done
docker compose version >/dev/null 2>&1 || falla "Falta Docker Compose."
docker info >/dev/null 2>&1 || falla "Docker no responde. Revisa que esté encendido y que tu usuario pueda usarlo."

if [ ! -f "$ENV_FILE" ]; then
  echo "¿Cómo se va a usar Dolphin en este equipo?"
  echo "  1) prueba   Solo desde este equipo, en http://localhost:3000"
  echo "  2) tunel    Desde cualquier lugar, con un túnel de Cloudflare (recomendado para una laptop)"
  echo "  3) dominio  Desde cualquier lugar, con tu dominio apuntando a este servidor (VPS)"
  modo="${DOLPHIN_MODO:-}"
  [ -n "$modo" ] || read -rp "Escribe prueba, tunel o dominio: " modo

  dominio="" token="" puerto="${WEB_PORT:-3000}"
  case "$modo" in
    prueba | 1) modo="" url="http://localhost:$puerto" ;;
    tunel | 2) modo="tunel" ;;
    dominio | 3) modo="dominio" ;;
    *) falla "Opción no válida: $modo" ;;
  esac
  if [ -n "$modo" ]; then
    dominio="${DOLPHIN_DOMINIO:-}"
    [ -n "$dominio" ] || read -rp "Dirección que usarán, por ejemplo app.turestaurante.mx: " dominio
    [[ "$dominio" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || falla "Escribe solo la dirección, sin https:// ni diagonales."
    url="https://$dominio"
  fi
  if [ "$modo" = "tunel" ]; then
    token="${TUNNEL_TOKEN:-}"
    [ -n "$token" ] || read -rsp "Token del túnel (no se muestra al pegarlo): " token
    echo
    [ -n "$token" ] || falla "El modo túnel necesita el token de Cloudflare."
  fi

  correo="${DOLPHIN_CORREO:-}"
  [ -n "$correo" ] || read -rp "Tu correo, para que tú administres Dolphin: " correo
  [[ "$correo" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || falla "Ese correo no es válido."

  umask 077
  cat >"$ENV_FILE" <<EOF
COMPOSE_PROFILES=$modo
WEB_PORT=$puerto
POSTGRES_USER=dolphin
POSTGRES_DB=dolphin
POSTGRES_PASSWORD=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BETTER_AUTH_URL=$url
NEXT_PUBLIC_APP_URL=$url
PLATFORM_ADMIN_EMAILS=$correo
DOLPHIN_DOMINIO=$dominio
TUNNEL_TOKEN=$token
RESPALDO_REMOTO=
RESPALDO_AVISO_URL=
EOF
  echo "Claves creadas en .env.prod (solo tu usuario puede leerlas)."
fi

if [ ! -f "$CLAVE_RESPALDO" ]; then
  mkdir -p "$(dirname "$CLAVE_RESPALDO")"
  (umask 077 && openssl rand -hex 32 >"$CLAVE_RESPALDO")
fi

echo "Construyendo Dolphin. La primera vez tarda varios minutos..."
compose build
compose up -d
espera_salud || falla "Dolphin no respondió. Revisa con: docker logs dolphin-web-1 y docker logs dolphin-migrate-1"

if command -v crontab >/dev/null; then
  linea="30 4 * * * \"$RAIZ/deploy/respaldar.sh\" >>\"$RAIZ/respaldos/registro.log\" 2>&1"
  mkdir -p "$CARPETA_RESPALDOS" "$RAIZ/respaldos"
  actual="$(crontab -l 2>/dev/null || true)"
  if ! grep -Fq "$RAIZ/deploy/respaldar.sh" <<<"$actual"; then
    printf '%s\n%s\n' "$actual" "$linea" | sed '/^$/d' | crontab -
  fi
  echo "Respaldo diario programado a las 4:30 de la mañana."
else
  echo "AVISO: no hay cron en este equipo; el respaldo diario NO quedó programado."
fi

echo
echo "Listo: $(lee_env NEXT_PUBLIC_APP_URL)"
echo "Para crear tu cuenta: bash deploy/invitar.sh $(lee_env PLATFORM_ADMIN_EMAILS)"
echo
echo "IMPORTANTE: guarda fuera de este equipo la clave de los respaldos, que está en"
echo "  $CLAVE_RESPALDO"
echo "Sin ella, los respaldos no se pueden abrir."
