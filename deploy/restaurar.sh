#!/usr/bin/env bash
# Regresa la base a un respaldo. La base actual no se borra: queda guardada con otro nombre.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
exige_instalacion

archivo="${1:-}"
[ -f "$archivo" ] || falla "Indica el respaldo: deploy/restaurar.sh respaldos/dolphin-FECHA.dump.gpg"
usuario="$(lee_env POSTGRES_USER)"
base="$(lee_env POSTGRES_DB)"
marca="$(date +%Y%m%d_%H%M%S)"
nueva="${base}_restaurada_$marca"
anterior="${base}_antes_$marca"

echo "Se perderá de vista todo lo registrado después de ese respaldo: ventas, pedidos y cambios."
confirma="${DOLPHIN_CONFIRMA:-}"
[ -n "$confirma" ] || read -rp "Escribe RESTAURAR para continuar: " confirma
[ "$confirma" = "RESTAURAR" ] || falla "Cancelado. No se cambió nada."

sql() {
  compose exec -T postgres psql -U "$usuario" -d postgres -v ON_ERROR_STOP=1 -qAt "$@"
}

compose up -d --wait postgres
# Rol con el que la aplicación separa los datos de cada empresa; no viaja dentro del respaldo.
sql -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dolphin_app') THEN CREATE ROLE dolphin_app NOLOGIN NOBYPASSRLS; END IF; END \$\$;"
sql -c "CREATE DATABASE \"$nueva\""
if ! gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CLAVE_RESPALDO" --decrypt "$archivo" |
  compose exec -T postgres pg_restore -U "$usuario" -d "$nueva" --no-owner --exit-on-error; then
  sql -c "DROP DATABASE \"$nueva\""
  falla "El respaldo no se pudo abrir. Dolphin sigue como estaba."
fi

compose stop web
sql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$base'" >/dev/null
sql -c "ALTER DATABASE \"$base\" RENAME TO \"$anterior\""
sql -c "ALTER DATABASE \"$nueva\" RENAME TO \"$base\""
compose up -d
espera_salud || falla "La base se restauró, pero Dolphin no respondió. La base anterior es $anterior"
echo "Listo. La base anterior sigue guardada como $anterior"
