# Mascota de Dolphin (modelo 3D)

Modelo original, sin imágenes de terceros. `sculpt.py` define la forma y las
poses (`POSE`); `render.py` pone colores, luces y cámara, y también genera la
campana y los cubiertos.

```sh
uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 scikit-image numpy numba
# salida, tamaño, muestras, resolución de la malla, ángulo, figura, giro (0 a 1)
.venv/bin/python render.py "$PWD/derecha.png" 1400 48 .0085 36 dolphin 0
.venv/bin/python render.py "$PWD/izquierda.png" 1400 48 .0085 36 dolphin 1
.venv/bin/python render.py "$PWD/campana.png" 700 48 .02 0 cloche
.venv/bin/python render.py "$PWD/cubiertos.png" 700 48 .008 0 cutlery
```

Las imágenes salen con fondo transparente y volteadas: hay que reflejarlas en
horizontal antes de usarlas. Las que usa la app están en `apps/web/public/mascota`.

`delfin-giro.webp` es una tira vertical de 17 cuadros del giro (0/16 a 16/16),
todos con el mismo recorte que las dos poses fijas.
