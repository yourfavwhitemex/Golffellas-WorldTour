"""Adds one golfer from a "Golffellas-NN" pack (224 px cells). usage: add_golfer.py PACK ID NAME TAG ["note"]
TAG is what the pack's files are called: 11 for Golffellas-11.png with player-11 strips, Christian for Golffellas-Christian.png with christian strips."""
import sys, json, os
import numpy as np
from PIL import Image
P, ID, NAME, NO = sys.argv[1:5]; NOTE = sys.argv[5] if len(sys.argv) > 5 else ''; STRIP = f'player-{NO}' if NO.isdigit() else NO.lower(); S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sprites'); C = 224
def load(f, hard=True):
    a = np.array(Image.open(f'{P}/{f}').convert('RGBA'))
    if hard: a[..., 3] = np.where(a[..., 3] > 127, 255, 0); a[a[..., 3] == 0] = 0
    return a
def save(a, f): Image.fromarray(a).save(f'{S}/{f}')
def fit(a, w, h):  # area average with the transparent part left out, hard edge
    q = a.astype(np.float32); al = q[..., 3:] / 255; W = lambda x: np.stack([np.array(Image.fromarray(x[..., i]).resize((w, h), Image.BOX)) for i in range(x.shape[2])], -1); A = W(al); c = W(q[..., :3] * al) / np.maximum(A, 1e-6); return np.dstack([np.clip(c, 0, 255).round(), np.where(A[..., 0] >= .5, 255, 0)]).astype(np.uint8)
at = load(f'Golffellas-{NO}.png'); cell = lambda r, c: at[r * C:(r + 1) * C, c * C:(c + 1) * C]; J = lambda f: json.load(open(f'{S}/{f}'))
def keep(f, j, i=None): json.dump(j, open(f'{S}/{f}', 'w'), indent=i, separators=None if i else (',', ':'), ensure_ascii=False)
idle = cell(0, 0); front = idle[16:208, 48:176]; save(front, f'front/{ID}.png'); save(np.array(Image.fromarray(front).resize((70, 106), Image.NEAREST)), f'{ID}.png')
save(at[5 * C:6 * C], f'frontswing/{ID}-swing.png'); hd = at[6 * C:7 * C]; save(hd, f'hd/{ID}-swing.png'); save(fit(hd, 672, 112), f'rear/{ID}-swing.png')
save(load(f'putter-only-{STRIP}.png'), f'hd/{ID}-putt.png'); save(load(f'reactions-{STRIP}.png'), f'react/{ID}.png')
seats = [cell(0, i) for i in (1, 2, 3, 4)]; ys = np.nonzero(np.any([s[..., 3] > 0 for s in seats], 0))[0]; y0, y1 = ys.min(), ys.max() + 1; half = max(max(112 - np.nonzero(s[..., 3])[1].min(), np.nonzero(s[..., 3])[1].max() - 111) for s in seats); k = 80 / (y1 - y0); cw = int(np.ceil(half * 2 * k))
save(np.hstack([fit(s[y0:y1, 112 - half:112 + half], cw, 80) for s in seats]), f'seated/{ID}.png')
rows = [np.hstack([fit(cell(r, c)[16:214, 24:200], 47, 53) for c in range(4)]) for r in (1, 2, 3, 4)]; save(np.vstack(rows), f'walk/{ID}.png')
for a, b in (('caddie-chip', 'caddie'), ('steady-grip', 'steady'), ('soft-landing', 'soft')):
    for v in ('front', 'rear'): save(load(f'power-ups/sheets/{STRIP}-{a}-{v}.png'), f'pow/{ID}-{b}-{v}.png')
for a, b in (('turbo-battery', 'turbo'), ('sand-tires', 'sand')): save(load(f'power-ups/sheets/{STRIP}-{a}-cart-right.png', False), f'pow/{ID}-{b}-cart.png')
def head(img):  # right end of the club at impact
    a = img[:, 3 * C:4 * C, 3] > 0; ys, xs = np.nonzero(a); x = xs.max(); return x, float(ys[xs > x - 5].mean())
ref = np.array(Image.open(f'{S}/hd/big-jesse-swing.png').convert('RGBA')); rj = J('rear-swing.json'); bj = next(g for g in rj['golfers'] if g['id'] == 'big-jesse'); (ax, ay), (bx, by) = head(hd), head(ref)
print('club head', (ax, ay), 'crew reference', (bx, by), bj['ballContactPx']); ball = {'x': bj['ballContactPx']['x'] + (ax - bx) / 2, 'y': round(bj['ballContactPx']['y'] + (ay - by) / 2, 1)}
g = json.loads(json.dumps(bj)); g.update(id=ID, name=NAME, sheet=f'rear/{ID}-swing.png', ballContactPx=ball); rj['golfers'] = [q for q in rj['golfers'] if q['id'] != ID] + [g]; keep('rear-swing.json', rj, 1)
fj = J('front-swing.json'); g = json.loads(json.dumps(next(q for q in fj['golfers'] if q['id'] == 'big-jesse'))); g.update(id=ID, name=NAME, sheet=f'frontswing/{ID}-swing.png'); fj['golfers'] = [q for q in fj['golfers'] if q['id'] != ID] + [g]; keep('front-swing.json', fj, 1)
j = J('atlas.json'); j['sprites'][NAME] = dict(file=f'{ID}.png', full=f'front/{ID}.png', w=70, h=106, anchorX=35, anchorY=101, grip=[35, 59], notes=NOTE); keep('atlas.json', j, 1)
b = json.load(open(f'{P}/Golffellas-{NO}.json'))['putting']['ballCenter']; j = J('moods.json'); j['golfers'][NAME] = dict(id=ID, contact=[b[0] / 2, b[1] / 2]); keep('moods.json', j, 1)
j = J('seated/seated.json'); j['golfers'][NAME] = dict(file=f'seated/{ID}.png', cw=cw, ch=80); keep('seated/seated.json', j, 1)
j = J('lot/lot.json'); w = json.loads(json.dumps(j['walk']['Big Jesse'])); w['file'] = f'walk/{ID}.png'; j['walk'][NAME] = w; keep('lot/lot.json', j)
