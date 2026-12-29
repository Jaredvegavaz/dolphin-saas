#!/usr/bin/env bash
# Programa el respaldo de cada hora. Se puede repetir: cambia el horario anterior por este.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

if ! command -v crontab >/dev/null; then
  echo "AVISO: no hay cron en este equipo; los respaldos NO quedaron programados."
  exit 0
fi
programa="\"$RAIZ/deploy/respaldar.sh\""
registro="\"$RAIZ/respaldos/registro.log\""
mkdir -p "$CARPETA_RESPALDOS" "$RAIZ/respaldos"
otras="$(crontab -l 2>/dev/null | grep -Fv "$RAIZ/deploy/respaldar.sh" || true)"
printf '%s\n%s\n' "$otras" "7 * * * * $programa >>$registro 2>&1" | sed '/^$/d' | crontab -
echo "Respaldo programado cada hora."
