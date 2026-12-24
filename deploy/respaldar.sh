#!/usr/bin/env bash
# Guarda una copia cifrada de la base y comprueba que se pueda abrir.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
exige_instalacion
[ -s "$CLAVE_RESPALDO" ] || falla "Falta la clave de respaldos: $CLAVE_RESPALDO"

DIAS="${DOLPHIN_DIAS_RESPALDO:-14}"
usuario="$(lee_env POSTGRES_USER)"
base="$(lee_env POSTGRES_DB)"
umask 077
mkdir -p "$CARPETA_RESPALDOS"
destino="$CARPETA_RESPALDOS/dolphin-$(date +%Y%m%d-%H%M%S).dump.gpg"
parcial="$destino.parcial"
trap 'rm -f "$parcial"' EXIT

# Conserva los permisos: sin ellos la aplicación no podría leer la base restaurada.
compose exec -T postgres pg_dump -U "$usuario" -d "$base" --format=custom --no-owner |
  gpg --batch --quiet --yes --pinentry-mode loopback --passphrase-file "$CLAVE_RESPALDO" \
    --symmetric --cipher-algo AES256 --output "$parcial"

tablas="$(gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CLAVE_RESPALDO" --decrypt "$parcial" |
  compose exec -T postgres pg_restore --list | grep -c 'TABLE DATA' || true)"
[ "${tablas:-0}" -gt 0 ] || falla "El respaldo salió vacío o dañado y no se guardó."

mv "$parcial" "$destino"
# Solo se borran respaldos viejos después de tener uno nuevo y comprobado.
find "$CARPETA_RESPALDOS" -maxdepth 1 -name 'dolphin-*.dump.gpg' -mtime "+$DIAS" -delete
echo "$(date '+%F %T') Respaldo listo: $destino ($(du -h "$destino" | cut -f1), $tablas tablas)"

# Copia fuera de este equipo (opcional, ver LEEME.md). "copy" nunca borra nada en el destino.
remoto="$(lee_env RESPALDO_REMOTO)"
if [ -n "$remoto" ]; then
  command -v rclone >/dev/null || falla "Falta instalar rclone para la copia externa. El respaldo local sí quedó."
  rclone copy "$destino" "$remoto" || falla "No se pudo hacer la copia externa. El respaldo local sí quedó."
  echo "Copia externa lista: $remoto"
fi

# Avisa que todo salió bien; si un día no llega este aviso, el servicio externo te escribe.
aviso="$(lee_env RESPALDO_AVISO_URL)"
if [ -n "$aviso" ]; then
  curl -fsS -m 20 --retry 3 -o /dev/null "$aviso" || echo "AVISO: no se pudo avisar que el respaldo terminó."
fi
