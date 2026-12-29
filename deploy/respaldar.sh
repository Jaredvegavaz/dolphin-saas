#!/usr/bin/env bash
# Guarda una copia cifrada de la base y comprueba que se pueda abrir. Se ejecuta cada hora.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
exige_instalacion
[ -s "$CLAVE_RESPALDO" ] || falla "Falta la clave de respaldos: $CLAVE_RESPALDO"

HORAS="${DOLPHIN_HORAS_RESPALDO:-48}"
DIAS="${DOLPHIN_DIAS_RESPALDO:-14}"
usuario="$(lee_env POSTGRES_USER)"
base="$(lee_env POSTGRES_DB)"
umask 077
mkdir -p "$CARPETA_RESPALDOS"

# Si el de la hora anterior no ha terminado, espera un poco en vez de empalmarse.
exec 9>"$CARPETA_RESPALDOS/.en-curso"
flock -w 600 9 || falla "Otro respaldo sigue en curso desde hace más de 10 minutos."

fecha="$(date +%Y%m%d-%H%M%S)"
destino="$CARPETA_RESPALDOS/dolphin-$fecha.dump.gpg"
parcial="$destino.parcial"
trap 'rm -f "$parcial"' EXIT

# Conserva los permisos: sin ellos la aplicación no podría leer la base restaurada.
# Con "nice" cede el procesador a los restaurantes: también corre en plena hora pico.
compose exec -T postgres nice -n 19 pg_dump -U "$usuario" -d "$base" --format=custom \
  --compress=zstd:3 --no-owner |
  nice -n 19 gpg --batch --quiet --yes --pinentry-mode loopback --passphrase-file "$CLAVE_RESPALDO" \
    --symmetric --cipher-algo AES256 --compress-algo none --output "$parcial"

# Lee la copia completa, no solo su índice: así se nota si quedó cortada o dañada.
tablas="$(nice -n 19 gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CLAVE_RESPALDO" --decrypt "$parcial" |
  compose exec -T postgres nice -n 19 pg_restore --file=- | grep -c '^COPY ')" ||
  falla "El respaldo salió vacío o dañado y no se guardó."

mv "$parcial" "$destino"
echo "$(date '+%F %T') Respaldo listo: $destino ($(du -h "$destino" | cut -f1), $tablas tablas)"

# Solo se borran respaldos viejos después de tener uno nuevo y comprobado: se quedan todos los
# de las últimas horas y, de los días anteriores, el último de cada día.
find "$CARPETA_RESPALDOS" -maxdepth 1 -name 'dolphin-*.dump.gpg' -mtime "+$DIAS" -delete
dia_guardado=""
while IFS= read -r viejo; do
  nombre="${viejo##*/dolphin-}"
  dia="${nombre%%-*}"
  if [ "$dia" = "$dia_guardado" ]; then
    find "$viejo" -mmin "+$((HORAS * 60))" -delete
  fi
  dia_guardado="$dia"
done < <(find "$CARPETA_RESPALDOS" -maxdepth 1 -name 'dolphin-*.dump.gpg' | sort -r)

# Copia fuera de este equipo (opcional, ver LEEME.md). Ocupa siempre lo mismo: una por cada hora
# del día, que se reemplaza al día siguiente, y una por cada día del mes.
remoto="$(lee_env RESPALDO_REMOTO)"
if [ -n "$remoto" ]; then
  command -v rclone >/dev/null || falla "Falta instalar rclone para la copia externa. El respaldo local sí quedó."
  for lugar in "por-hora/hora-$(date +%H)" "por-dia/dia-$(date +%d)"; do
    rclone copyto "$destino" "${remoto%/}/$lugar.dump.gpg" ||
      falla "No se pudo hacer la copia externa. El respaldo local sí quedó."
  done
  echo "Copia externa lista: $remoto"
fi

# Avisa que todo salió bien; si una hora no llega este aviso, el servicio externo te escribe.
aviso="$(lee_env RESPALDO_AVISO_URL)"
if [ -n "$aviso" ]; then
  curl -fsS -m 20 --retry 3 -o /dev/null "$aviso" || echo "AVISO: no se pudo avisar que el respaldo terminó."
fi
