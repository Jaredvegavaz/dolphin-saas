"""Builds the frame strips of the web from the renders.

python strips.py TURN_DIR COVER_DIR HELLO_DIR OUTPUT_DIR

TURN_DIR has 0.png to 16.png; the others, the files named in the README. Every
picture gets the crop of the turn, so swapping one for another never jumps.
"""
import sys
from PIL import Image, ImageOps

turn, cover, hello, out = sys.argv[1:5]
W, SIDES = 640, ('derecha', 'izquierda')
load = lambda path: ImageOps.mirror(Image.open(path).convert('RGBA'))
boxes = [load(f'{turn}/{n}.png').getbbox() for n in range(17)]
side = min(min(b[0] for b in boxes), W - max(b[2] for b in boxes)) - 4
crop = (side, min(b[1] for b in boxes) - 4, W - side, max(b[3] for b in boxes) + 4)


def strip(paths, name, w=520, quality=78):
    h = round((crop[3] - crop[1]) * w / (crop[2] - crop[0]))
    sheet = Image.new('RGBA', (w, h * len(paths)))
    for n, path in enumerate(paths):
        im = load(path); b = im.getbbox()
        if b[0] < crop[0] or b[1] < crop[1] or b[2] > crop[2] or b[3] > crop[3]: print('cut off:', path, b, crop)
        sheet.paste(im.crop(crop).resize((w, h), Image.LANCZOS), (0, n * h))
    sheet.save(f'{out}/{name}.webp', quality=quality, method=6)


for t, name in enumerate(SIDES):
    strip([f'{cover}/tapa-{t}-{n}.png' for n in range(1, 9)], f'delfin-tapa-{name}')
    strip([f'{hello}/saluda-{t}-{n}.png' for n in range(1, 8)], f'delfin-saluda-{name}')
    im = load(f'{cover}/{name}-tapado.png'); k = im.width / W
    im.crop([round(v * k) for v in crop]).resize((900, 691), Image.LANCZOS).save(f'{out}/delfin-{name}-tapado.webp', quality=88, method=6)
