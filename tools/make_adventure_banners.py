"""Golf Adventure banners, its emblem and the menu scenery, in the Mode Select style. Built from the Mode Select art and the crew's own sprites.
python3 tools/make_adventure_banners.py Lilita.ttf"""
import colorsys, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); UI = f'{R}/ui/mode'; FONT = sys.argv[1]; INK = (23, 18, 31)
rgb = lambda f: Image.open(f'{UI}/{f}.webp').convert('RGB'); BASE, PRAC, ADV, TOUR, TOP = [rgb(f) for f in ('dash', 'prac', 'adv', 'tour', 'top')]; W, H = BASE.size; S = 4; rng = np.random.default_rng(7)
def mask(draw, w=W, h=H): m = Image.new('L', (w * S, h * S)); draw(ImageDraw.Draw(m)); return m.resize((w, h), Image.LANCZOS)
SL = [(292, 0), (290, 16), (212, 262), (211, H)]  # the slant between the panel and the picture
INNER = mask(lambda d: (d.rounded_rectangle([46 * S, 16 * S, 907 * S, 262 * S], 40 * S, fill=255), d.polygon([(0, 0)] + [(x * S, y * S) for x, y in SL] + [(0, H * S)], fill=0)))
PANEL = mask(lambda d: d.polygon([(x * S, y * S) for x, y in [(50, 28), (290, 16), (212, 262), (52, 256), (40, 240), (36, 60)]], fill=255))
def frame(col):
    a = np.asarray(BASE).astype(float) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]; xx = np.arange(W)[None]; red = (r >= g * 1.25) & (r >= b * 1.25) & (xx > 8) & (xx < 932); h, l0, s0 = colorsys.rgb_to_hls(*[c / 255 for c in col])
    lum = (a.max(-1) + a.min(-1)) / 2; k = lum / .42; c = np.array(col) / 255; o = np.where((k < 1)[..., None], c * k[..., None] ** .9, c + (1 - c) * np.clip((k - 1) / 1.3, 0, 1)[..., None]); a[red] = np.clip(o, 0, 1)[red]; return Image.fromarray((a * 255).astype('uint8'))
def panel(img, col):
    P = Image.new('RGB', (W, H)); d = ImageDraw.Draw(P); c = np.array(col) * .78
    for y in range(0, H, 3): d.rectangle([0, y, W, y + 3], fill=tuple(int(v * (1 - .34 * y / H)) for v in c))
    for i in range(12):
        for j in range(10):
            if (i + j) % 2: x, y = 40 + i * 26, j * 30; d.polygon([(x + 8, y), (x + 34, y), (x + 26, y + 30), (x, y + 30)], fill=tuple(int(v * .9) for v in P.getpixel((5, min(H - 1, y + 15)))))
    img.paste(P, (0, 0), PANEL)
def meadow(tone=None):  # the practice range without its signs and golfer
    o = Image.new('RGB', (W, H)); t = PRAC.crop((506, 16, 764, 142)); f = t.transpose(Image.FLIP_LEFT_RIGHT); x = 190
    for k in range(4): o.paste(f if k % 2 else t, (x, 10)); x += 258
    g = np.asarray(PRAC.crop((500, 200, 554, 228)))
    for y in range(134, H, 28):
        for x in range(150, W, 54): q = g[:, ::-1] if (x // 54 + y // 28) % 2 else g; o.paste(Image.fromarray(np.roll(q, int(rng.integers(0, 54)), 1)), (x, y))
    if tone: o = Image.fromarray(np.clip(np.asarray(o).astype(float) * np.array(tone[0]) + np.array(tone[1]), 0, 255).astype('uint8'))
    return o
def falls(): o = Image.new('RGB', (W, H)); t = ADV.crop((512, 14, 908, 266)); t.paste(ADV.crop((744, 14, 780, 50)), (180, 0)); o.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (116, 13)); o.paste(t, (512, 13)); return o
def stand():
    o = meadow(); t = TOUR.crop((660, 12, 746, 150)); f = t.transpose(Image.FLIP_LEFT_RIGHT); [o.paste(f if k % 2 else t, (200 + k * 86, 10)) for k in range(9)]; return o
def crew(who, sheet, fr, k=2.0, flip=False):
    a = Image.open(f'{R}/sprites/{sheet}').convert('RGBA'); c = a.crop((fr * 224, 0, fr * 224 + 224, 224)); c = c.crop(c.getbbox()); c = c.resize((round(c.width * k), round(c.height * k)), Image.NEAREST); return c.transpose(Image.FLIP_LEFT_RIGHT) if flip else c
def put(o, s, cx, top, dim=1.0):
    if dim < 1: a = np.asarray(s).copy(); a[..., :3] = (a[..., :3] * dim).astype('uint8'); s = Image.fromarray(a)
    o.paste(s, (round(cx - s.width / 2), top), s)
react = lambda n, f, **q: crew(n, f'react/{n}.png', f, **q); putt = lambda n, f=0, **q: crew(n, f'hd/{n}-putt.png', f, **q); swing = lambda n, f=0, **q: crew(n, f'frontswing/{n}-swing.png', f, **q)
def low(w, h, draw, k=3): i = Image.new('RGBA', (w, h)); draw(ImageDraw.Draw(i)); return i.resize((w * k, h * k), Image.NEAREST)
def ball(k=3, col=(255, 255, 255), r=7):
    dk = tuple(int(c * .72) for c in col)
    return low(r * 2 + 3, r * 2 + 3, lambda d: (d.ellipse([0, 0, r * 2 + 2, r * 2 + 2], fill=INK), d.ellipse([1, 1, r * 2 + 1, r * 2 + 1], fill=dk), d.ellipse([1, 1, r * 2 - 1, r * 2 - 1], fill=col), [d.point((x, y), fill=dk) for x, y in ((r - 2, r - 1), (r + 1, r - 2), (r, r + 2), (r - 4, r + 1), (r + 3, r + 1))]), k)
def ring(w, h, k=3, col=(255, 206, 58)):
    return low(w, h, lambda d: (d.ellipse([0, 0, w - 1, h - 1], outline=INK, width=6), d.ellipse([1, 1, w - 2, h - 2], outline=col, width=4), d.arc([1, 1, w - 2, h - 2], 190, 280, fill=(255, 246, 190), width=2)), k)
def club(L, kind, k=3):
    def dr(d):
        d.line([(9, 2), (9, L)], fill=INK, width=5); d.line([(9, 3), (9, L - 1)], fill=(206, 214, 228), width=2); d.rectangle([7, 1, 11, 13], fill=INK); d.rectangle([8, 2, 10, 12], fill=(52, 60, 84)); y = L - 3
        if kind == 'w': d.ellipse([5, y - 3, 21, y + 9], fill=INK); d.ellipse([6, y - 2, 20, y + 8], fill=(74, 84, 112)); d.arc([7, y - 1, 18, y + 6], 180, 290, fill=(168, 182, 214))
        elif kind == 'i': d.polygon([(6, y - 2), (12, y - 2), (21, y + 5), (19, y + 10), (6, y + 9)], fill=INK); d.polygon([(8, y), (11, y), (19, y + 5), (18, y + 8), (8, y + 7)], fill=(224, 230, 240)); [d.line([(10, y + 2 + q), (16, y + 5 + q)], fill=(150, 160, 180)) for q in (0, 2)]
        else: d.rectangle([4, y, 23, y + 8], fill=INK); d.rectangle([5, y + 1, 22, y + 7], fill=(224, 230, 240)); d.line([(6, y + 4), (21, y + 4)], fill=(214, 44, 40))
    return low(25, L + 9, dr, k)
def marker(col, k=5): return low(9, 22, lambda d: (d.rounded_rectangle([0, 0, 8, 21], 2, fill=INK), d.rectangle([1, 1, 7, 20], fill=col), d.rectangle([1, 7, 7, 11], fill=(255, 255, 255)), d.rectangle([1, 1, 2, 20], fill=tuple(min(255, c + 60) for c in col))), k)
def wolf(k=3):
    def dr(d):
        d.polygon([(2, 0), (11, 8), (21, 8), (30, 0), (31, 17), (26, 25), (18, 32), (14, 32), (6, 25), (1, 17)], fill=INK); d.polygon([(4, 3), (11, 10), (21, 10), (28, 3), (29, 16), (24, 24), (17, 30), (15, 30), (8, 24), (3, 16)], fill=(126, 136, 168)); d.polygon([(5, 6), (9, 10), (6, 14)], fill=(226, 150, 160)); d.polygon([(27, 6), (23, 10), (26, 14)], fill=(226, 150, 160))
        d.polygon([(4, 17), (12, 19), (16, 14), (20, 19), (28, 17), (24, 24), (17, 30), (15, 30), (8, 24)], fill=(238, 240, 248)); d.polygon([(8, 14), (13, 17), (9, 18)], fill=(255, 206, 58)); d.polygon([(24, 14), (19, 17), (23, 18)], fill=(255, 206, 58)); d.rectangle([13, 25, 19, 28], fill=INK)
    return low(33, 34, dr, k)
def skull(k=3):
    def dr(d):
        d.ellipse([1, 0, 29, 24], fill=INK); d.rectangle([7, 18, 23, 30], fill=INK); d.ellipse([3, 2, 27, 22], fill=(240, 246, 226)); d.rectangle([9, 18, 21, 28], fill=(240, 246, 226)); d.ellipse([7, 9, 13, 16], fill=INK); d.ellipse([17, 9, 23, 16], fill=INK); d.polygon([(15, 16), (13, 20), (17, 20)], fill=INK); [d.line([(x, 23), (x, 28)], fill=INK) for x in (12, 15, 18)]
    return low(31, 31, dr, k)
def shine(o, x, y, r=9, c=(255, 255, 255)): d = ImageDraw.Draw(o); d.polygon([(x, y - r), (x + r * .28, y - r * .28), (x + r, y), (x + r * .28, y + r * .28), (x, y + r), (x - r * .28, y + r * .28), (x - r, y), (x - r * .28, y - r * .28)], fill=c)
def confetti(o, n=26):
    d = ImageDraw.Draw(o)
    for _ in range(n): x, y, s = int(rng.integers(235, 890)), int(rng.integers(18, 150)), int(rng.integers(5, 10)); d.polygon([(x, y), (x + s * 2, y - s), (x + s * 2 + 4, y + 2), (x + 4, y + s + 2)], fill=[(255, 206, 58), (255, 238, 150), (240, 80, 70), (90, 190, 255)][int(rng.integers(0, 4))], outline=INK)
def label(o, lines):
    size = 53 if len(lines) == 1 else 44 if len(lines) == 2 else 36
    while max(ImageFont.truetype(FONT, size).getlength(t) for t in lines) > (170 if len(lines) > 1 else 178): size -= 1
    f = ImageFont.truetype(FONT, size); lh = size * .92; y0 = 204 - lh * len(lines) / 2 - (8 if len(lines) == 3 else 0); t = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(t)
    for dx, dy, fill, sw in ((3, 5, INK, 8), (0, 0, INK, 6), (0, 0, (255, 255, 255), 0)):
        for i, s in enumerate(lines): d.text((136 - f.getlength(s) / 2 + dx, y0 + i * lh + dy - size * .12), s, font=f, fill=fill, stroke_width=sw, stroke_fill=INK)
    a = np.asarray(t).copy(); wht = (a[..., 0] > 250) & (a[..., 3] > 200); yy = np.arange(H)[:, None] * np.ones((1, W)); half = ((yy - y0) % lh) > lh * .55; a[wht & half] = [214, 222, 238, 255]; t = Image.fromarray(a).transform((W, H), Image.AFFINE, (1, .16, -.16 * 180, 0, 1, 0), Image.BICUBIC); o.paste(t, (0, 0), t)
def banner(name, lines, col, pic, icon, iy=26):
    o = frame(col); panel(o, col); o.paste(pic, (0, 0), INNER); d = ImageDraw.Draw(o); hi = tuple(int(c + (255 - c) * .6) for c in col); d.line([(291, 16), (213, 262)], fill=hi, width=4); o.paste(icon, (150 - icon.width // 2, iy), icon); label(o, lines); o.save(f'{UI}/g-{name}.webp', quality=90, method=6); return o
out = []
# Ring Shots
p = falls(); put(p, ring(30, 44), 560, 34); put(p, ring(22, 33), 720, 26); d = ImageDraw.Draw(p); [d.line([(420 + i, 178 - i * .32), (770 + i, 60 - i * .1)], fill=(150, 230, 255) if i % 2 else (235, 252, 255), width=2) for i in range(5)]; put(p, ball(2), 792, 40); put(p, swing('max', 5), 372, 22); shine(p, 640, 60); shine(p, 850, 90, 7)
i = Image.new('RGBA', (120, 120)); r_ = ring(26, 34); i.paste(r_, (18, 8), r_); b_ = ball(3, r=6); i.paste(b_, (62, 38), b_); out.append(banner('rings', ['RING', 'SHOTS'], (236, 126, 24), p, i))
# Bingo Bango Bongo
p = stand(); confetti(p); put(p, react('pablo', 1), 372, 34); put(p, react('weezy', 1), 575, 20); put(p, react('lil-jesse', 1), 775, 34)
i = Image.new('RGBA', (130, 92)); [i.paste(b, xy, b) for b, xy in ((ball(3, (255, 214, 70)), (0, 34)), (ball(3, (120, 210, 255)), (78, 34)), (ball(3), (39, 0)))]; out.append(banner('bbb', ['BINGO', 'BANGO', 'BONGO'], (0, 158, 168), p, i, 20))
# Wolf
p = meadow(((.36, .4, .74), (22, 12, 52))); d = ImageDraw.Draw(p); d.ellipse([700, 22, 780, 102], fill=(255, 244, 200)); d.ellipse([722, 40, 738, 56], fill=(232, 216, 164)); d.ellipse([748, 66, 760, 78], fill=(232, 216, 164))
for _ in range(34): x, y = int(rng.integers(230, 900)), int(rng.integers(16, 70)); d.rectangle([x, y, x + 2, y + 2], fill=(230, 226, 255))
put(p, react('matt', 0, k=1.6), 520, 78, .62); put(p, react('eric', 0, k=1.6), 660, 78, .62); put(p, react('max', 0, k=1.6), 800, 78, .62); put(p, react('brandon', 0), 366, 24); out.append(banner('wolf', ['WOLF'], (92, 74, 214), p, wolf(), 32))
# Three-Club Challenge
p = falls(); put(p, react('christian', 0), 366, 24)
for x, L, kind, a in ((560, 62, 'w', 14), (690, 62, 'i', 0), (815, 62, 'p', -14)): c = club(L, kind, 4).rotate(a, Image.NEAREST, expand=True); c = c.crop(c.getbbox()); put(p, c, x, max(14, 262 - c.height - 4)) if c.height < 246 else put(p, c, x, 260 - c.height)
[shine(p, *q) for q in ((610, 200, 10), (752, 214, 9), (868, 180, 10))]
i = Image.new('RGBA', (150, 118)); [i.paste(q, (x, y), q) for q, x, y in [(club(28, k_, 3).rotate(a, Image.NEAREST, expand=True), x, y) for k_, a, x, y in (('w', 20, 0, 0), ('p', -20, 46, 0), ('i', 0, 40, 2))]]; out.append(banner('three', ['THREE', 'CLUBS'], (84, 168, 34), p, i, 22))
# Worst Ball
p = meadow(); d = ImageDraw.Draw(p)
def blob(x0, y0, x1, y1, c, e, seed):
    q = np.random.default_rng(seed); cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; pts = [(round((cx + math.cos(t) * rx * (.92 + q.random() * .12)) / 4) * 4, round((cy + math.sin(t) * ry * (.92 + q.random() * .12)) / 4) * 4) for t in np.linspace(0, 6.28, 34)]; d.polygon(pts, fill=e); d.polygon([(x, y + 6) for x, y in pts], fill=c)
blob(610, 158, 884, 256, (238, 214, 150), (190, 156, 96), 2); [d.line([(650 + k * 9, 186 + k * 13), (842 - k * 8, 186 + k * 13)], fill=(216, 188, 122), width=2) for k in range(5)]; put(p, ball(4), 742, 174); put(p, ball(2), 560, 150); d.polygon([(552, 92), (576, 92), (576, 118), (588, 118), (564, 142), (540, 118), (552, 118)], fill=INK); d.polygon([(556, 96), (572, 96), (572, 122), (580, 122), (564, 137), (548, 122), (556, 122)], fill=(94, 214, 90))
X = low(20, 20, lambda q: (q.line([(3, 3), (16, 16)], fill=INK, width=6), q.line([(16, 3), (3, 16)], fill=INK, width=6), q.line([(3, 3), (16, 16)], fill=(240, 60, 50), width=3), q.line([(16, 3), (3, 16)], fill=(240, 60, 50), width=3)), 4); put(p, X, 742, 92); put(p, react('load', 2), 380, 24)
i = Image.new('RGBA', (130, 90)); b1, b2, x_ = ball(3), ball(4), low(20, 20, lambda q: (q.line([(3, 3), (16, 16)], fill=INK, width=6), q.line([(16, 3), (3, 16)], fill=INK, width=6), q.line([(3, 3), (16, 16)], fill=(255, 90, 70), width=3), q.line([(16, 3), (3, 16)], fill=(255, 90, 70), width=3)), 2); i.paste(b1, (4, 4), b1); i.paste(b2, (48, 16), b2); i.paste(x_, (84, 44), x_); out.append(banner('worst', ['WORST', 'BALL'], (206, 72, 30), p, i, 32))
# Tee-Box Croquet
p = meadow(); put(p, marker((63, 138, 255)), 566, 138); put(p, marker((240, 64, 52)), 862, 138); put(p, putt('big-jesse'), 390, 26); put(p, react('allen', 2, k=1.6), 744, 40); g = ball(4, (150, 236, 90)); put(p, g, 640, 192); d = ImageDraw.Draw(p); [d.line([(566 - k * 13, 214 + k * 11), (608, 214 + k * 11)], fill=(206, 255, 150), width=3) for k in range(3)]; put(p, ball(3), 822, 206)
out.append(banner('kill', ['TEE-BOX', 'CROQUET'], (196, 30, 74), p, skull(), 28))
sheet = Image.new('RGB', (W * 2, H * 3)); [sheet.paste(q, ((k % 2) * W, (k // 2) * H)) for k, q in enumerate(out)]; sheet.save('/tmp/banners.png')
# ---- the emblem, relettered ----
def emblem(l1, l2, name):
    o = TOP.copy(); d = ImageDraw.Draw(o); pts = [(270, 128), (284, 116), (318, 116), (332, 106), (608, 106), (622, 116), (656, 116), (670, 128), (676, 140), (684, 150), (684, 200), (676, 214), (668, 226), (652, 236), (288, 236), (272, 226), (264, 214), (256, 200), (256, 150), (264, 140)]
    m = Image.new('L', o.size); ImageDraw.Draw(m).polygon(pts, fill=255); fill = Image.new('RGB', o.size); e = ImageDraw.Draw(fill)
    for y in range(100, 244, 3): k = 1 - abs(y - 170) / 90; e.rectangle([0, y, 941, y + 3], fill=(int(12 + 8 * k), int(44 + 26 * k), int(100 + 36 * k)))
    o.paste(fill, (0, 0), m)
    for txt, y, mx, c0, c1 in ((l1, 106, 74, (255, 255, 255), (188, 198, 220)), (l2, 170, 74, (255, 232, 110), (240, 150, 20))):
        s = mx
        while ImageFont.truetype(FONT, s).getlength(txt) > 372: s -= 1
        f = ImageFont.truetype(FONT, s); t = Image.new('RGBA', o.size); q = ImageDraw.Draw(t); x = 474 - f.getlength(txt) / 2; y += (mx - s) * .5
        q.text((x + 3, y + 5), txt, font=f, fill=INK, stroke_width=7, stroke_fill=INK); q.text((x, y), txt, font=f, fill=INK, stroke_width=5, stroke_fill=INK); g = Image.new('L', o.size); ImageDraw.Draw(g).text((x, y), txt, font=f, fill=255); G = Image.new('RGBA', o.size); z = ImageDraw.Draw(G); mid = y + s * .62
        for yy in range(int(y), int(y + s * 1.2)): z.line([(0, yy), (941, yy)], fill=(c0 if yy < mid else c1) + (255,))
        t.paste(G, (0, 0), g); t = t.transform(o.size, Image.AFFINE, (1, .12, -.12 * (y + s / 2), 0, 1, 0), Image.BICUBIC); o.paste(t, (0, 0), t)
    o.save(f'{UI}/{name}.webp', quality=90, method=6); return o
e = emblem('GOLF', 'ADVENTURE', 'top-adv')
# ---- sky, tree line and grass, for behind the other menus ----
SH = 290; o = Image.new('RGB', (W, SH)); st = PRAC.crop((506, 22, 764, 142)); d = ImageDraw.Draw(o); end = np.asarray(st).astype(float)[:3].reshape(-1, 3); end = end[end[:, 0] < 150].mean(0)
for y in range(0, 176, 4): k = y / 172; d.rectangle([0, y, W, y + 4], fill=tuple(int(v) for v in np.array([30, 112, 224]) * (1 - k) + end * k))
f_ = st.transpose(Image.FLIP_LEFT_RIGHT); [o.paste(f_ if k % 2 else st, (-46 + k * 258, 170)) for k in range(4)]
src = np.asarray(TOP).astype(int)
def grab(x0, y0, x1, y1): q = src[y0:y1, x0:x1]; return Image.fromarray(np.dstack([q, (q.min(-1) > 150) * 255]).astype('uint8'), 'RGBA')
c1, c2 = grab(0, 0, 196, 92), grab(764, 40, 941, 140); F = lambda q: q.transpose(Image.FLIP_LEFT_RIGHT)
for c, xy in ((c1, (0, 6)), (c2, (740, 40)), (F(c2), (300, 60)), (c1, (560, 14)), (F(c1), (150, 100)), (c2, (560, 112)), (c1, (-60, 112)), (F(c1), (800, 128))): o.paste(c, xy, c)
o.save(f'{UI}/scenery.webp', quality=90, method=6)
g = np.asarray(PRAC.crop((500, 200, 554, 228))); T = np.vstack([np.hstack([g, g[:, ::-1]]), np.hstack([g[::-1, ::-1], g[::-1]])]); Image.fromarray(T).save(f'{UI}/grass.webp', quality=92, method=6)
v = Image.new('RGB', (941, 480)); v.paste(o, (0, 0)); [v.paste(Image.fromarray(T), (x, y)) for x in range(0, 941, 108) for y in range(SH, 480, 56)]; v.save('/tmp/emb.png')
