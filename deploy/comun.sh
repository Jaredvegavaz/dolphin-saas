# Funciones compartidas por los programas de esta carpeta. No se ejecuta solo.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$RAIZ/.env.prod"
CLAVE_RESPALDO="$RAIZ/deploy/secretos/clave-respaldo"
CARPETA_RESPALDOS="${DOLPHIN_RESPALDOS:-$RAIZ/respaldos}"

falla() {
  echo "ERROR: $*" >&2
  exit 1
}

compose() {
  docker compose --project-directory "$RAIZ" --env-file "$ENV_FILE" \
    -f "$RAIZ/docker-compose.prod.yml" "$@"
}

exige_instalacion() {
  [ -f "$ENV_FILE" ] || falla "Dolphin no está instalado aquí. Ejecuta primero deploy/instalar.sh"
}

lee_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1
}

espera_salud() {
  local puerto intento
  puerto="$(lee_env WEB_PORT)"
  for intento in $(seq 60); do
    if curl -fsS -o /dev/null "http://127.0.0.1:${puerto:-3000}/api/health" 2>/dev/null; then
      return 0
    fi
    sleep 2
  done
  return 1
}
