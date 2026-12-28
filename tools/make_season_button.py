"""Season button for Mode Select, built from the game's own art: the Cart Dash frame in gold, the world map and the tour jet.  python3 tools/make_season_button.py Lilita.ttf"""
import colorsys, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = Image.open(f'{R}/ui/mode/dash.webp').convert('RGB'); W, H = A.size
# recolour the red frame and panel to gold
a = np.asarray(A).astype(float) / 255; mx, mn = a.max(-1), a.min(-1); red = (a[..., 0] == mx) & (a[..., 0] > a[..., 1] * 1.35) & (a[..., 0] > a[..., 2] * 1.35)
xx, yy = np.meshgrid(np.arange(W), np.arange(H)); box = (xx > 14) & (xx < 926); red &= box
g = a.copy(); v = a[..., 0]; g[red] = np.stack([np.clip(v * 1.18 + .06, 0, 1), np.clip(v * .72 + a[..., 1] * .35, 0, 1), np.clip(a[..., 2] * .25 + .02, 0, 1)], -1)[red]
O = Image.fromarray((g * 255).astype('uint8'))
# left panel: plain gold with a soft checker, over the old flags and lettering
S = 4; pan = [(50, 28), (290, 16), (212, 262), (52, 256), (40, 240), (36, 60)]
m = Image.new('L', (W * S, H * S)); ImageDraw.Draw(m).polygon([(x * S, y * S) for x, y in pan], fill=255); m = m.resize((W, H), Image.LANCZOS)
P = Image.new('RGB', (W, H)); d = ImageDraw.Draw(P)
for y in range(0, H, 3):
    k = y / H; d.rectangle([0, y, W, y + 3], fill=(int(214 - 60 * k), int(134 - 50 * k), int(18 - 6 * k)))
for i in range(12):
    for j in range(9):
        if (i + j) % 2: d.polygon([(40 + i * 26 + 8, j * 30), (66 + i * 26 + 8, j * 30), (66 + i * 26, j * 30 + 30), (40 + i * 26, j * 30 + 30)], fill=tuple(int(c * .93) for c in P.getpixel((5, min(H - 1, j * 30 + 15)))))
O.paste(P, (0, 0), m)
# picture: the world map from California to Europe, with the season's route
wm = Image.open(f'{R}/ui/map/world.png').convert('RGB').crop((500, 130, 500 + 1404, 130 + 512)).resize((702, 256), Image.BOX); pic = Image.new('RGB', (W, H)); pic.paste(wm, (212, 11)); q = ImageDraw.Draw(pic)
stops = [(268, 190), (364, 116), (470, 178), (838, 204), (866, 88)]
def curve(a, b, n=26): c = ((a[0] + b[0]) / 2, min(a[1], b[1]) - (110 if abs(a[0] - b[0]) > 250 else 26)); return [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]) for t in np.linspace(0, 1, n)]
for a_, b_ in zip(stops, stops[1:]):
    for i, (x, y) in enumerate(curve(a_, b_)):
        if i % 2 == 0: q.rectangle([x - 4, y - 3, x + 4, y + 3], fill=(23, 18, 31)); q.rectangle([x - 3, y - 2, x + 2, y + 1], fill=(255, 255, 255))
for i, (x, y) in enumerate(stops):
    last, col = i == len(stops) - 1, (232, 52, 44) if i < 4 else (255, 206, 58); k = 1.35 if last else 1
    q.ellipse([x - 17 * k, y - 7 * k, x + 17 * k, y + 8 * k], fill=(23, 18, 31)); q.ellipse([x - 13 * k, y - 4 * k, x + 13 * k, y + 5 * k], fill=(94, 196, 66)); q.rectangle([x - 4, y - 48 * k, x + 3, y + 2], fill=(23, 18, 31)); q.rectangle([x - 1, y - 46 * k, x + 1, y], fill=(255, 255, 255))
    q.polygon([(x + 1, y - 52 * k), (x + 34 * k, y - 38 * k), (x + 1, y - 23 * k)], fill=(23, 18, 31)); q.polygon([(x + 4, y - 46 * k), (x + 26 * k, y - 38 * k), (x + 4, y - 30 * k)], fill=col)
pl = Image.open(f'{R}/ui/map/plane.png').convert('RGBA'); fr = pl.crop((72 * 7 * 0 + 72 * 7, 72 * 3, 72 * 8, 72 * 4)).resize((180, 180), Image.NEAREST); sh = Image.new('RGBA', fr.size, (10, 16, 40, 0)); sh.putalpha(fr.getchannel('A').point(lambda v: int(v * .38)))
pic.paste(sh, (588, 96), sh); pic.paste(fr, (568, 26), fr)
# clip to the frame's inside, right of the slant
inn = Image.new('L', (W * S, H * S)); e = ImageDraw.Draw(inn); e.rounded_rectangle([46 * S, 16 * S, 907 * S, 262 * S], 40 * S, fill=255); e.polygon([(0, 0), (292 * S, 0), (290 * S, 16 * S), (212 * S, 262 * S), (211 * S, H * S), (0, H * S)], fill=0); inn = inn.resize((W, H), Image.LANCZOS); O.paste(pic, (0, 0), inn)
z = ImageDraw.Draw(O); z.line([(291, 16), (213, 262)], fill=(255, 226, 120), width=4)
# icon: a calendar with a flag on it; lettering slanted like the other buttons
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
I = layer(); c = ImageDraw.Draw(I); c.rounded_rectangle([102, 34, 202, 134], 12, fill=(23, 18, 31)); c.rounded_rectangle([108, 40, 196, 128], 8, fill=(250, 246, 232)); c.rounded_rectangle([108, 40, 196, 66], 8, fill=(214, 44, 40)); c.rectangle([108, 56, 196, 66], fill=(214, 44, 40))
for x in (128, 176): c.rounded_rectangle([x - 7, 26, x + 7, 54], 6, fill=(23, 18, 31)); c.rounded_rectangle([x - 3, 30, x + 3, 50], 3, fill=(230, 232, 240))
for i in range(4):
    for j in range(3):
        x, y = 116 + i * 20, 74 + j * 17
        if (i, j) != (3, 2): c.rectangle([x, y, x + 13, y + 10], fill=(94, 178, 74) if j * 4 + i < 5 else (196, 190, 172))
c.rectangle([174, 88, 180, 136], fill=(23, 18, 31)); c.rectangle([176, 90, 178, 134], fill=(255, 255, 255)); c.polygon([(180, 84), (218, 99), (180, 114)], fill=(23, 18, 31)); c.polygon([(183, 90), (208, 99), (183, 108)], fill=(255, 206, 58)); O.paste(I, (0, 0), I)
f = ImageFont.truetype(sys.argv[1], 53); t = layer(); c = ImageDraw.Draw(t); tw = c.textlength('SEASON', font=f); X = 136 - tw / 2; c.text((X + 3, 155), 'SEASON', font=f, fill=(23, 18, 31), stroke_width=8, stroke_fill=(23, 18, 31)); c.text((X, 150), 'SEASON', font=f, fill=(255, 255, 255), stroke_width=6, stroke_fill=(23, 18, 31)); c.text((X, 150), 'SEASON', font=f, fill=(255, 255, 255))
t = t.transform((W, H), Image.AFFINE, (1, .16, -.16 * 180, 0, 1, 0), Image.BICUBIC); O.paste(t, (0, 0), t); O.save(f'{R}/ui/mode/season.webp', quality=90, method=6); 
