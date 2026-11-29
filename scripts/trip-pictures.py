"""From Recraft's originals (design/illustrations/trips/originals, not in git) to the app's light pictures.

Paper cleaned to pure white (day) or pure black (night), so it melts into the page; edges faded.
Trips: 640 px for covers, 240 px for the list. The app's own five drawings: 660 px.
Run from the project: python3 scripts/trip-pictures.py
"""
import json
import os

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SRC = 'design/illustrations/trips/'
APP = {'welcome', 'no-trips', 'empty-trip', 'compare-empty', 'settled'}


def clean(path, night, name):
    a = Image.open(path).convert('RGB')
    w, h = a.size
    edge = [a.getpixel((x, y)) for x in range(0, w, 8) for y in (5, h - 6)]
    edge += [a.getpixel((x, y)) for y in range(0, h, 8) for x in (5, w - 6)]
    edge.sort(key=sum)
    paper = edge[int(len(edge) * (0.6 if night else 0.5))]
    out = []
    for i, band in enumerate(a.split()):
        if night:
            black = paper[i] + 6
            out.append(band.point(lambda v, b=black: max(0, min(255, int((v - b) * 262 / (255 - b))))))
        else:
            white = max(150, paper[i] - 9)
            # Two were made lighter on purpose: their charcoal needs its depth back.
            low = 70 if name == 'city' else 0
            white = 226 if name == 'city' else white
            out.append(band.point(lambda v, w=white, b=low: max(0, min(255, int((v - b) * 255 / (w - b))))))
    a = Image.merge('RGB', out)
    if not night:
        a = ImageEnhance.Color(a).enhance(1.75 if name == 'bay' else 0.95 if name == 'city' else 1.15)
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((w * 0.05, h * 0.05, w * 0.95, h * 0.95), w * 0.07, fill=255)
    m = m.filter(ImageFilter.GaussianBlur(w * 0.025))
    return Image.composite(a, Image.new('RGB', (w, h), 'black' if night else 'white'), m)


def save(im, width, path, quality):
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(path, quality=quality, method=6)


os.makedirs('public/illustrations/trips', exist_ok=True)
for name in json.load(open(SRC + 'originals.json')):
    for time in ('day', 'night'):
        im = clean(f'{SRC}originals/{name}-{time}.img', time == 'night', name)
        if name in APP:
            tail = '-night' if time == 'night' else ''
            save(im, 660, f'public/illustrations/sketch-{name}{tail}.webp', 74)
        else:
            # One shape for every trip, whatever the original's.
            w, h = im.size
            cut = min(h, round(w * 0.737))
            im = im.crop((0, (h - cut) // 2, w, (h - cut) // 2 + cut))
            save(im, 640, f'public/illustrations/trips/{name}-{time}.webp', 72)
            save(im, 240, f'public/illustrations/trips/{name}-{time}-s.webp', 72)
