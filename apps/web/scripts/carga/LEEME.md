# Prueba de carga

Simula restaurantes en su hora pico: 5 pantallas cada uno (caja, 2 meseros, 2 cocina), 8 mesas con cuenta abierta y
cuentas nuevas que se abren, se mandan a cocina y se cobran. Usa las mismas acciones que las pantallas.

Solo corre sobre una base local llamada `dolphin_carga`. **Nunca la apuntes a la base real.** Desde `apps/web`:

```bash
export DATABASE_URL=postgresql://dolphin:dolphin@localhost:5432/dolphin_carga BETTER_AUTH_SECRET=...
tsx --tsconfig tsconfig.json scripts/carga/preparar.ts 100 /tmp/restaurantes.json
psql -1 -d dolphin_carga -v desde=0 -v partes=1 -v dias=90 -f scripts/carga/historia.sql   # superusuario
psql -d dolphin_carga -c 'VACUUM ANALYZE'
# Levanta la versión compilada con esa misma base y ese mismo secreto, y en otra terminal:
node scripts/carga/medir.mjs /tmp/restaurantes.json 100 --llenar      # una sola vez
node scripts/carga/medir.mjs /tmp/restaurantes.json 100 1 40 PID_WEB,PID_POSTGRES
```

Los números son: restaurantes, veces la hora pico y segundos. Usa **Node 24**, el de producción: con Node 22 la misma
prueba dio 3 veces menos capacidad.

## Resultados del 29 de diciembre de 2026

Dolphin y PostgreSQL limitados a 2 núcleos, 900,000 pedidos guardados (1.7 GB). Hora pico = 12.5 cuentas por hora por
restaurante. Tiempos del servidor, sin internet.

| Restaurantes | Carga | Procesador usado | 95 de cada 100 respuestas |
| --- | --- | --- | --- |
| 5 | pico | 9% | 0.15 s |
| 50 | pico | 21% | 0.15 s |
| 100 | pico | 42% | 0.22 s |
| 100 | pico × 2 | 65% | 0.41 s |
| 100 | pico × 3 | 92% | 1.7 s |
| 100 | pico × 4 | 95% | 4.3 s |

Con el respaldo corriendo en el pico de 100: 0.44 s. Al reiniciar con 500 pantallas conectadas, todas regresaron solas.
Restaurar un respaldo de ese tamaño tomó 41 s.
