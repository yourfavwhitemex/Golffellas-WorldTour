"""Pack the pixelfx effects the game uses (github.com/patch-gg/pixelfx, MIT) into small sheets in sprites/fx.
In a pixelfx checkout run:  node tools/sheets.mjs ui/confetti ui/countdown explosions/firework-burst explosions/firework-rocket water/splash critters/bird weather/aurora weather/cherry-blossoms weather/falling-leaves
then here:                  python3 tools/make_pixelfx.py /path/to/pixelfx/sheets
"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sprites', 'fx'); os.makedirs(OUT, exist_ok=True)
def frames(name):
    j = json.load(open(f'{SRC}/{name}.json')); im = Image.open(f'{SRC}/{name}.png').convert('RGBA'); f = j['frames']; f = list(f.values()) if isinstance(f, dict) else f
    return [im.crop((q['frame']['x'], q['frame']['y'], q['frame']['x'] + q['frame']['w'], q['frame']['y'] + q['frame']['h'])) for q in f], j['meta']['pixelfx']
def sheet(key, name, step, loop=False, box=None, clean=True, lossy=False):
    F, m = frames(name); F = F[::step]; px, py = m['pivot'] if isinstance(m['pivot'], list) else (m['pivot']['x'], m['pivot']['y'])
    if clean:  # drop the faint dark halo: it reads as a smudge over a bright course
        for i, f in enumerate(F):
            a = np.array(f); lum = a[..., :3].max(-1).astype(int); a[..., 3] = np.where((lum < 60) & (a[..., 3] < (255 if 'firework' in name else 70)) | (lum < 110) & (a[..., 3] < 90), 0, a[..., 3]); F[i] = Image.fromarray(a)
    if not box:
        B = [f.getbbox() for f in F if f.getbbox()]; box = (min(b[0] for b in B), min(b[1] for b in B), max(b[2] for b in B), max(b[3] for b in B))
    while len(F) > 1 and not F[-1].getbbox(): F.pop()
    w, h = box[2] - box[0], box[3] - box[1]; S = Image.new('RGBA', (w * 8, h * math.ceil(len(F) / 8)))
    for i, f in enumerate(F): S.paste(f.crop(box), (i % 8 * w, i // 8 * h))
    S.save(f'{OUT}/{key}.webp', method=6, **(dict(quality=55, alpha_quality=60) if lossy else dict(lossless=True, quality=90))); print(key, S.size, len(F), os.path.getsize(f'{OUT}/{key}.webp') // 1024, 'KB')
    return dict(w=w, h=h, px=px - box[0], py=py - box[1], frames=len(F), ms=round(1000 / m['fps'] * step), loop=loop, file=f'sprites/fx/{key}.webp')
def bits(key, name, lo, hi, n):  # cut single petals and leaves out of the falling scene; the game moves them with the real wind
    F, _ = frames(name); got, seen = [], set()
    for f in F[::9]:
        a = np.array(f.crop((0, 0, 320, 150))); lab, k = ndimage.label((a[..., 3] > 200) & (a[..., :3].max(-1) > 110), np.ones((3, 3)))
        for i, s in enumerate(ndimage.find_objects(lab)):
            h, w = s[0].stop - s[0].start, s[1].stop - s[1].start; ar = int((lab[s] == i + 1).sum())
            if not (lo <= max(w, h) <= hi and ar >= w * h * .42 and s[1].start > 0 and s[0].start > 0 and s[1].stop < 320 and s[0].stop < 150): continue
            c = a[s].copy(); c[..., 3] = np.where(lab[s] == i + 1, 255, 0); sig = (w, h, ar)
            if sig in seen: continue
            seen.add(sig); got.append(c)
    got.sort(key=lambda c: -(c[..., 3] > 0).sum()); got = got[::max(1, len(got) // n)][:n]; S = Image.new('RGBA', (hi * len(got), hi))
    for i, c in enumerate(got): S.paste(Image.fromarray(c), (i * hi + (hi - c.shape[1]) // 2, (hi - c.shape[0]) // 2))
    S.save(f'{OUT}/{key}.webp', lossless=True); print(key, S.size, len(got)); return dict(s=hi, n=len(got), file=f'sprites/fx/{key}.webp')
J = dict(source='pixelfx by Patch and Hugo Duprez, MIT (github.com/patch-gg/pixelfx). Grid sheets: 8 columns, row-major.', fx=dict(
    pfxSplash=sheet('splash', 'water/splash', 2), fireA=sheet('firework-a', 'explosions/firework-burst', 3), fireB=sheet('firework-b', 'explosions/firework-rocket', 3),
    confetti=sheet('confetti', 'ui/confetti', 2), count=sheet('countdown', 'ui/countdown', 2), bird=sheet('bird', 'critters/bird', 3, True), aurora=sheet('aurora', 'weather/aurora', 9, True, (0, 0, 320, 130), False, True)),
    bits=dict(petal=bits('petals', 'weather/cherry-blossoms', 3, 11, 14), leaf=bits('leaves', 'weather/falling-leaves', 5, 13, 14)))
json.dump(J, open(f'{OUT}/fx.json', 'w'), indent=1)
