"""Cuts course scenery and the mode cards out of MexGaming's own mockups. usage: make_scene.py HUD.png MODES.png COVER_DESKTOP.png COVER_PLATE.png REPO"""
import cv2, numpy as np, sys, os
HUD, MODES, COVER, PLATE, G = sys.argv[1:6]; H, M, D, P = [cv2.imread(f) for f in (HUD, MODES, COVER, PLATE)]; S = G + '/sprites/scene'; os.makedirs(S, exist_ok=True); os.makedirs(G + '/ui/mode', exist_ok=True)
def cut(im, box, poly, tall, name, kill=None, soft=9):
    x0, y0, x1, y1 = box; c = im[y0:y1, x0:x1]; m = np.zeros(c.shape[:2], np.uint8); q = np.array(poly, np.float32); q = np.round(q).astype(np.int32); cv2.fillPoly(m, [q], 1)
    gc = np.where(m > 0, cv2.GC_PR_FGD, cv2.GC_BGD).astype(np.uint8); core = cv2.erode(m, np.ones((soft * 2 + 1,) * 2, np.uint8)); gc[core > 0] = cv2.GC_FGD
    if kill is not None: gc[(kill(c.astype(int)) & (m > 0))] = cv2.GC_BGD
    cv2.grabCut(c, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK); a = ((gc == 1) | (gc == 3)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(a, connectivity=8); keep = 1 + np.argmax(st[1:, 4]); a = (lab == keep).astype(np.float32); ys, xs = np.nonzero(a); c = c[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.float32); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    w = max(1, round(c.shape[1] * tall / c.shape[0])); A = cv2.resize(a, (w, tall), interpolation=cv2.INTER_AREA); C = cv2.resize(c * a[..., None], (w, tall), interpolation=cv2.INTER_AREA) / np.maximum(A, 1e-3)[..., None]; out = np.dstack([np.clip(C, 0, 255), np.where(A > .5, 255, 0)]).astype(np.uint8); cv2.imwrite(f'{S}/{name}.png', out); print(name, out.shape); return out
blue = lambda c: (c[..., 0] > c[..., 1] + 12) & (c[..., 0] > 120)
s = 264 / 260; f = lambda L, ox, oy, k: [((x - ox) * k, (y - oy) * k) for x, y in L]
lawn = lambda c: blue(c) | ((np.mgrid[:c.shape[0], :c.shape[1]][0] > 176) & (c[..., 1] > 120) & (c[..., 1] > c[..., 2] + 12))
cut(H, (52, 342, 258, 606), f([(78, 28), (100, 31), (120, 48), (142, 56), (164, 73), (164, 95), (182, 103), (193, 128), (199, 150), (187, 182), (150, 192), (122, 202), (107, 217), (106, 268), (70, 268), (70, 217), (48, 202), (18, 187), (4, 167), (6, 130), (4, 108), (23, 93), (33, 68), (53, 58), (63, 38)], 2, 22, s), 78, 'oak', lawn)
k = 209 / 260; cut(H, (676, 366, 941, 575), f([(480, 164), (590, 74), (718, 80), (718, 32), (786, 32), (786, 86), (808, 86), (808, 281), (479, 281), (479, 186)], 478, 22, k), 92, 'lodge', None, 3)
k = 130 / 260; cut(D, (1000, 476, 1160, 606), f([(1568, 26), (1620, 34), (1650, 62), (1700, 62), (1745, 110), (1744, 150), (1690, 172), (1640, 170), (1616, 212), (1580, 212), (1574, 190), (1500, 192), (1436, 180), (1432, 130), (1470, 110), (1488, 60)], 1430, 22, k), 56, 'monterey', blue, 3)
k = 208 / 260; cut(M, (872, 136, 941, 344), f([(538, 314), (547, 338), (557, 388), (563, 440), (563, 506), (520, 506), (519, 430), (527, 380)], 478, 308, k), 76, 'cypress', blue, 2)
k = 62 / 260; cut(H, (355, 600, 625, 662), f([(1122, 470), (1130, 400), (1180, 345), (1230, 330), (1340, 345), (1400, 390), (1424, 470), (1410, 520), (1130, 522)], 954, 308, k), 26, 'rock1', None, 2)
k = 140 / 260; cut(H, (735, 585, 941, 725), f([(1430, 350), (1470, 340), (1510, 312), (1580, 312), (1622, 330), (1600, 400), (1588, 418), (1430, 420)], 1430, 308, k), 34, 'rock2', None, 3)
c = H[664:748, 0:186]; h, w = c.shape[:2]; yy, xx = np.mgrid[:h, :w]; rng = np.random.default_rng(3); e = ((xx - 92) / 92.) ** 2 + ((yy - 52) / 46.) ** 2 + np.kron(rng.random((h // 7 + 1, w // 7 + 1)), np.ones((7, 7)))[:h, :w] * .34; a = (e < 1.1).astype(np.float32); W_ = 54; tl = round(h * W_ / w); A = cv2.resize(a, (W_, tl), interpolation=cv2.INTER_AREA); C = cv2.resize(c, (W_, tl), interpolation=cv2.INTER_AREA); cv2.imwrite(S + '/flowers.png', np.dstack([C, np.where(A > .5, 255, 0).astype(np.uint8)]))
q = [cv2.IMWRITE_WEBP_QUALITY, 88]
for n, a, b in (('top', 0, 340), ('dash', 340, 619), ('tour', 619, 908), ('adv', 908, 1194), ('prac', 1194, 1497), ('foot', 1497, 1672)): cv2.imwrite(f'{G}/ui/mode/{n}.webp', M[a:b], q)
b = P[:610].astype(np.float32); n = np.kron(np.random.default_rng(1).normal(0, 1, (275, 236)), np.ones((4, 4)))[:1100, :941, None]; T = np.array([38, 132, 62], np.float32) * np.linspace(1.12, .62, 1100)[:, None, None] * (1 + n * .035); o = np.vstack([b, np.zeros((1000, 941, 3), np.float32)]); m = np.r_[np.linspace(0, 1, 100), np.ones(1000)][:, None, None]; o[510:1610] = o[510:1610] * (1 - m) + T * m; cv2.imwrite(G + '/ui/scene.webp', np.clip(o, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
