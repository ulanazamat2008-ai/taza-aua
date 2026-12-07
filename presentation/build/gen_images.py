"""ТазаАуа презентациясына фон суреттерін жасау (Pillow)."""
import os
import random
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "img")
os.makedirs(OUT, exist_ok=True)


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vgrad(w, h, stops):
    """Тік градиент: stops = [(0..1, '#hex'), ...]"""
    img = Image.new("RGB", (w, h))
    px = img.load()
    stops = [(p, hex2rgb(c)) for p, c in stops]
    for y in range(h):
        t = y / (h - 1)
        for k in range(len(stops) - 1):
            if stops[k][0] <= t <= stops[k + 1][0]:
                a, b = stops[k], stops[k + 1]
                c = mix(a[1], b[1], (t - a[0]) / max(1e-6, b[0] - a[0]))
                break
        for x in range(w):
            px[x, y] = c
    return img


def ridge(w, base, amp, rough, seed, n=9):
    rnd = random.Random(seed)
    size = 2 ** n + 1
    hts = [0.0] * size
    hts[0], hts[-1] = rnd.uniform(-1, 1), rnd.uniform(-1, 1)
    step, scale = size - 1, 1.0
    while step > 1:
        half = step // 2
        for i in range(half, size, step):
            hts[i] = (hts[i - half] + hts[i + half]) / 2 + rnd.uniform(-1, 1) * scale
        step, scale = half, scale * rough
    m = max(abs(v) for v in hts) or 1
    pts = []
    for i in range(size):
        x = i / (size - 1) * w
        pts.append((x, base - hts[i] / m * amp))
    return pts


def add_layer(img, pts, color, alpha=255):
    w, h = img.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.polygon(pts + [(w, h), (0, h)], fill=hex2rgb(color) + (alpha,))
    img.alpha_composite(layer)


def glow(img, cx, cy, r, color, alpha, blur):
    w, h = img.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hex2rgb(color) + (alpha,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def band(img, y0, y1, color, alpha, blur):
    w, h = img.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rectangle((-200, y0, w + 200, y1), fill=hex2rgb(color) + (alpha,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def hshade(img, color, a0, a1, until):
    """Сол жақтан оңға қарай күңгірттеу (мәтін оқылуы үшін)."""
    w, h = img.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = layer.load()
    c = hex2rgb(color)
    for x in range(w):
        t = min(1.0, x / (w * until))
        a = int(a0 + (a1 - a0) * t)
        for y in range(h):
            px[x, y] = c + (a,)
    img.alpha_composite(layer)


def skyline(img, base, seed, color, hmin, hmax, windows=True):
    rnd = random.Random(seed)
    w, h = img.size
    d = ImageDraw.Draw(img)
    x = -10
    while x < w:
        bw = rnd.randint(28, 90)
        bh = rnd.randint(hmin, hmax)
        d.rectangle((x, base - bh, x + bw, h), fill=hex2rgb(color) + (255,))
        if windows:
            for wy in range(base - bh + 12, base - 8, 18):
                for wx in range(x + 8, x + bw - 8, 14):
                    if rnd.random() < 0.13:
                        d.rectangle((wx, wy, wx + 5, wy + 7), fill=(226, 188, 120, 200))
        x += bw + rnd.randint(0, 6)


def scene(name, w, h, sky, sun, ridges, smog=None, city=None, shade=True):
    img = vgrad(w, h, sky).convert("RGBA")
    cx, cy, r, scol = sun
    glow(img, cx, cy, r * 5, scol, 90, r * 2.2)
    glow(img, cx, cy, r * 2.2, scol, 110, r * 0.9)
    d = ImageDraw.Draw(img)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hex2rgb(scol) + (240,))
    for k, (base, amp, rough, seed, col, haze) in enumerate(ridges):
        add_layer(img, ridge(w, base * h, amp * h, rough, seed), col)
        if haze:
            band(img, int(base * h - amp * h * 0.2), h, haze[0], haze[1], 40)
    if smog:
        band(img, int(smog[0] * h), int(smog[1] * h), smog[2], smog[3], 60)
    if city:
        skyline(img, int(city[0] * h), city[1], city[2], int(city[3] * h), int(city[4] * h))
    if shade:
        hshade(img, "#0F1416", 235, 0, 0.62)
    img.convert("RGB").save(os.path.join(OUT, name), quality=92)
    print("saved", name)


W, H = 2000, 1125

# 1. Мұқаба: таң, таулар, қала үстіндегі түтін
scene("cover.jpg", W, H,
      sky=[(0, "#121a1f"), (0.5, "#2a3036"), (0.78, "#7a6550"), (1, "#3a3330")],
      sun=(1420, 520, 70, "#f1d39a"),
      ridges=[(0.62, 0.17, 0.55, 11, "#4a5257", ("#c9a472", 40)),
              (0.74, 0.12, 0.55, 23, "#2c3439", None),
              (0.86, 0.07, 0.6, 37, "#1a2024", None)],
      smog=(0.70, 0.95, "#8a7a68", 120),
      city=(1.0, 5, "#101518", 0.05, 0.16))

# 2. Шешім: таза аспан, суық әрі мөлдір
scene("clean.jpg", W, H,
      sky=[(0, "#0f171c"), (0.55, "#243845"), (0.85, "#a7a18c"), (1, "#3f4a4c")],
      sun=(1500, 330, 60, "#f6e2b4"),
      ridges=[(0.58, 0.2, 0.55, 5, "#5d6b72", ("#dfe7ea", 35)),
              (0.72, 0.14, 0.55, 17, "#34434a", None),
              (0.86, 0.08, 0.6, 29, "#1b2429", None)])

# 3. Қорытынды: күн шығуы
scene("sunrise.jpg", W, H,
      sky=[(0, "#141b20"), (0.45, "#3b3a3a"), (0.78, "#c08a52"), (1, "#5a4436")],
      sun=(1450, 610, 95, "#ffe1a6"),
      ridges=[(0.66, 0.16, 0.55, 41, "#59585a", ("#f0c98a", 45)),
              (0.78, 0.1, 0.55, 53, "#2f3438", None),
              (0.9, 0.06, 0.6, 67, "#171c1f", None)])

# 4. Мәселе слайдындағы тік сурет: түтінге оранған қала
w2, h2 = 940, 1125
img = vgrad(w2, h2, [(0, "#5c5a55"), (0.5, "#8f8475"), (1, "#5a5149")]).convert("RGBA")
glow(img, 610, 330, 60, "#e8c890", 80, 50)
glow(img, 610, 330, 34, "#ecce96", 170, 6)
add_layer(img, ridge(w2, 0.55 * h2, 0.08 * h2, 0.55, 3), "#7c766d")
band(img, int(0.45 * h2), int(0.75 * h2), "#a69a89", 140, 50)
skyline(img, int(0.98 * h2), 9, "#3d3a36", int(0.12 * h2), int(0.32 * h2), windows=False)
band(img, int(0.62 * h2), int(0.9 * h2), "#a39684", 110, 45)
skyline(img, int(1.0 * h2), 13, "#1d1c1b", int(0.06 * h2), int(0.2 * h2))
# мұржалардан түтін
rnd = random.Random(4)
for cx, top in ((150, 0.8), (430, 0.76), (780, 0.82)):
    for k in range(22):
        glow(img, cx + k * 14 + rnd.randint(-6, 6), int(top * h2) - k * 16, 14 + k * 3, "#5f584f", 34, 14 + k)
img.convert("RGB").save(os.path.join(OUT, "smog_city.jpg"), quality=92)
print("saved smog_city.jpg")
