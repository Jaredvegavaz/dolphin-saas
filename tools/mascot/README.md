# Mascota de Dolphin (modelo 3D)

Modelo original, sin imágenes de terceros. `sculpt.py` define la forma y las
poses (`POSE`); `jade.json` guarda la figura, los colores y el acabado mate del
delfín actual; `render.py` los aplica y pone luces y cámara. Para probar otro
acabado sin tocar el actual: `LOOK=otro.json .venv/bin/python render.py …`.

```sh
uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 scikit-image numpy numba
# salida, tamaño, muestras, resolución de la malla, ángulo, figura, giro (0 a 1)
.venv/bin/python render.py "$PWD/derecha.png" 1400 48 .0085 36 dolphin 0
.venv/bin/python render.py "$PWD/izquierda.png" 1400 48 .0085 36 dolphin 1
```

Las imágenes salen con fondo transparente y volteadas: hay que reflejarlas en
horizontal antes de usarlas. Las que usa la app están en `apps/web/public/mascota`.

`jade-giro.webp` es una tira vertical de 17 cuadros del giro (0/16 a 16/16),
todos con el mismo recorte que las dos poses fijas. Si cambia la figura, cambia el
alto de las poses: hay que actualizarlo en `Mascot.tsx`.

## Gestos

`render.py` acepta dos gestos después del giro: cuánto se tapa los ojos (0 a 1), y
cuánto levanta la aleta para saludar (0 a 1) con su vaivén (0 a 1).

```bash
# taparse los ojos: tapa-GIRO-N.png, con N de 1 a 8 y gesto N/8; GIRO es 0 o 1
.venv/bin/python render.py "$PWD/tapa-0-4.png" 640 24 .012 36 dolphin 0 .5
# la pose final en grande: derecha-tapado.png e izquierda-tapado.png
.venv/bin/python render.py "$PWD/derecha-tapado.png" 1400 48 .0085 36 dolphin 0 1
# saludo: saluda-GIRO-N.png; 1 a 4 levantan (.25 .5 .75 1) y 5 a 7 mecen (.33 .67 1)
.venv/bin/python render.py "$PWD/saluda-0-6.png" 640 24 .012 36 dolphin 0 0 1 .67
```

`strips.py` recorta todo igual y arma las tiras que usa la web.

Si cambian los colores, cambia también el nombre de los archivos (`jade-…`): los navegadores
guardan las imágenes viejas varias horas y mezclarían dos delfines.
