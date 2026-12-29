#!/usr/bin/env bash
# Actualiza Dolphin: respalda, baja la versión nueva y regresa a la anterior si no responde.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
exige_instalacion

"$RAIZ/deploy/respaldar.sh"
git -C "$RAIZ" pull --ff-only
docker tag dolphin-web:actual dolphin-web:anterior
docker tag dolphin-migrate:actual dolphin-migrate:anterior

echo "Construyendo la versión nueva; mientras tanto Dolphin sigue funcionando..."
compose build
if compose up -d && espera_salud; then
  "$RAIZ/deploy/programar.sh"
  docker image prune -f >/dev/null
  echo "Listo: $(git -C "$RAIZ" log -1 --format='%h %s')"
  exit 0
fi

echo "La versión nueva no respondió. Regresando a la anterior..."
docker tag dolphin-web:anterior dolphin-web:actual
docker tag dolphin-migrate:anterior dolphin-migrate:actual
compose up -d --no-build --no-deps --force-recreate web
espera_salud || falla "Tampoco respondió la anterior. Hay un respaldo de hace unos minutos en $CARPETA_RESPALDOS"
falla "Se regresó a la versión anterior. Revisa: docker logs dolphin-migrate-1"
