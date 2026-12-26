# Mascota de Dolphin (modelo 3D)

Modelo original, sin imágenes de terceros. `sculpt.py` define la forma y las
poses (`POSE`); `render.py` pone colores, luces y cámara, y también genera la
campana y los cubiertos.

```sh
uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 scikit-image numpy
# salida, tamaño, muestras, resolución de la malla, ángulo, figura
.venv/bin/python render.py "$PWD/delfin.png" 1400 48 .0085 38 dolphin
.venv/bin/python render.py "$PWD/campana.png" 700 48 .02 0 cloche
.venv/bin/python render.py "$PWD/cubiertos.png" 700 48 .008 0 cutlery
```

Las imágenes salen con fondo transparente y volteadas: hay que reflejarlas en
horizontal antes de usarlas. Las que usa la app están en `apps/web/public/mascota`.
