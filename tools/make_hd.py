"""Full-size golfer sheets (224 px cells, twice the course scale). usage: make_hd.py POWERUP_PACK PUTT_DIR REACT_DIR REPO
Back swings come from the Steady Grip and Soft Landing strips: both hold the same swing, so whatever differs between them is an effect and gets removed."""
import sys, os
import numpy as np
from PIL import Image
P, PUTT, REACT, G = sys.argv[1:5]; O = G + '/sprites/hd'; os.makedirs(O, exist_ok=True); IDS = 'big-jesse brandon eric jerald lil-jesse load matt max pablo weezy'.split()
def key(f, balls=False):
    a = np.array(Image.open(f).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]; bg = (r - g > 110) & (b - g > 110) & (abs(r - b) < 70) & (r > 150); p = np.dstack([a, np.where(bg, 0, 255)]).astype(np.uint8)
    if balls:
        from scipy import ndimage
        for i in range(4):
            c = p[:, i * 224:(i + 1) * 224]; lab, _ = ndimage.label(c[..., 3] > 0, np.ones((3, 3)))
            hit = False
            for j, o in enumerate(ndimage.find_objects(lab)):
                h, w = o[0].stop - o[0].start, o[1].stop - o[1].start
                if (lab[o] == j + 1).sum() < 130 and h < 14 and w < 14 and o[1].start > 150: c[lab == j + 1] = 0; hit = True
            if not hit: ys, xs = np.nonzero(c[..., 3]); x1 = xs.max(); yy = ys[xs > x1 - 3].mean(); Y, X = np.mgrid[:224, :224]; c[(X - x1 + 4) ** 2 + (Y - yy) ** 2 < 5.2 ** 2] = 0
    return p
for n in IDS:
    a, b = [np.array(Image.open(f'{P}/sheets/{n}-{k}-rear.png').convert('RGBA')).astype(int) for k in ('steady-grip', 'soft-landing')]; ref = np.array(Image.open(f'{G}/sprites/rear/{n}-swing.png').convert('RGBA')).astype(int); out = np.zeros((224, 1344, 4), np.uint8)
    for f in range(6):
        A, B = [q[16:240, f * 288 + 32:f * 288 + 256] for q in (a, b)]; R = np.kron(ref[:, f * 112:(f + 1) * 112], np.ones((2, 2, 1), int)); same = (A == B).all(2); clear = (A[..., 3] < 128) | (B[..., 3] < 128); nearA = np.abs(A[..., :3] - R[..., :3]).sum(2) <= np.abs(B[..., :3] - R[..., :3]).sum(2)
        o = np.where(nearA[..., None], A, B); o[clear & ~same] = 0; o[same] = A[same]; Rn = R[..., 3] > 40; pad = Rn.copy()
        for d in ((0, 2), (2, 0), (0, -2), (-2, 0)): pad |= np.roll(Rn, d, (0, 1))
        o[~pad] = 0; o[..., 3] = np.where(o[..., 3] > 127, 255, 0); out[:, f * 224:(f + 1) * 224] = o
    Image.fromarray(out).save(f'{O}/{n}-swing.png'); Image.fromarray(key(f'{PUTT}/{n}.png', True)).save(f'{O}/{n}-putt.png')
    for k, v in (('caddie-chip', 'caddie'), ('steady-grip', 'steady'), ('soft-landing', 'soft')): Image.open(f'{P}/sheets/{n}-{k}-rear.png').save(f'{G}/sprites/pow/{n}-{v}-rear.png')
    for k, v in (('turbo-battery', 'turbo'), ('sand-tires', 'sand')): Image.open(f'{P}/sheets/{n}-{k}-cart-right.png').save(f'{G}/sprites/pow/{n}-{v}-cart.png')
