"""Cart Dash power-up pack -> sprites/pow. usage: make_powerups.py PACK OUT. Back-view and cart strips are halved to course scale; front strips and icons stay full size."""
import sys, os, shutil
from PIL import Image; import numpy as np
SRC, OUT = sys.argv[1:3]; K = {'turbo-battery': 'turbo', 'sand-tires': 'sand', 'caddie-chip': 'caddie', 'steady-grip': 'steady', 'soft-landing': 'soft'}; os.makedirs(OUT, exist_ok=True)
def half(f):
    q = np.array(Image.open(f).convert('RGBA')).astype(float); al = q[..., 3:] / 255; s = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4; A = s(al); C = s(q[..., :3] * al) / np.maximum(A, 1e-6)
    return Image.fromarray(np.dstack([C.round(), np.where(A[..., 0] >= .3, 255, 0)]).astype(np.uint8))
for a, b in K.items():
    shutil.copy(f'{SRC}/icons/{a}.png', f'{OUT}/icon-{b}.png')
    for f in sorted(os.listdir(f'{SRC}/sheets')):
        if f'-{a}-' not in f: continue
        who, view = f[:-4].split(f'-{a}-')
        if view == 'front': shutil.copy(f'{SRC}/sheets/{f}', f'{OUT}/{who}-{b}-front.png')
        else: half(f'{SRC}/sheets/{f}').save(f'{OUT}/{who}-{b}-{"rear" if view == "rear" else "cart"}.png')
shutil.copy(f'{SRC}/effects/soft-landing-touchdown.png', f'{OUT}/touchdown.png')
