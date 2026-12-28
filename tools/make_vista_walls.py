#!/usr/bin/env python3
"""Writes data/vista-walls.js: the block walls between Rancho Vista and the neighbourhood round it.
Back walls follow each row of houses 15 yards on the course side; the stretches along the outer roads are traced from the same USGS aerial photo as the holes (public domain). There are no walls between holes: the street between 1/9 and 2/8 stays open.
Coordinates below are photo pixels less (2509, 215).  python3 tools/make_vista_walls.py houses.json"""
import json, math, os, sys
YD = math.cos(math.radians(34.6210)) * 40075016.685578488 / 65536 / 1024 / .9144; OX, OY = 2509, 215; R = 1425  # R: where the right half of the tracing starts
H = [(x / YD - OX, -y / YD - OY) for x, y in json.load(open(sys.argv[1]))['houses']]
def row(a, b, side, d=28):  # the back wall of the run of houses from the one nearest a to the one nearest b; side: a point on the course side
    i, j = [min(range(len(H)), key=lambda k: math.dist(H[k], p)) for p in (a, b)]; left = set(range(len(H))); run = [H[i]]; left.discard(i)
    while run[-1] != H[j]:
        k = min(left, key=lambda k: math.dist(H[k], run[-1])); assert math.dist(H[k], run[-1]) < 62, (run[-1], H[k]); run.append(H[k]); left.discard(k)
    out = []; n = len(run)
    for k, p in enumerate(run):
        q, r = run[max(0, k - 2)], run[min(n - 1, k + 2)]; t = (r[0] - q[0], r[1] - q[1]); l = math.hypot(*t); N = (-t[1] / l, t[0] / l); m = run[n // 2]; tm = (run[-1][0] - run[0][0], run[-1][1] - run[0][1]); s = 1 if (side[0] - m[0]) * -tm[1] + (side[1] - m[1]) * tm[0] > 0 else -1; out.append((p[0] + N[0] * d * s, p[1] + N[1] * d * s))
    e = lambda a, b: (a[0] + (a[0] - b[0]) * .5, a[1] + (a[1] - b[1]) * .5); return [e(out[0], out[1])] + out + [e(out[-1], out[-2])]
r = lambda *p: [(x + R, y) for x, y in p]
W = [
    [(0, 75), (455, 73), (468, 105), (482, 142), (508, 183), (546, 226), (586, 246), (626, 245), (664, 224), (704, 206), (718, 165), (738, 88), (750, 58)],          # north of 1 and round the cul-de-sac
    row((906, 438), (726, 690), (700, 500)) + [(664, 738), (628, 778), (565, 802)] + row((523, 842), (371, 875), (440, 780)) + [(341, 884)],                                     # behind 9
    row((862, 52), (R + 1321, 8), (1200, 200)) + r((1372, 16), (1513, 5), (1513, 300), (1513, 541), (1392, 541)) + row((R + 1363, 571), (1456, 474), (R + 700, 380)) +            # hole 2's row, the far road, home behind 5 and 6
    [(1414, 470), (1412, 530), (1422, 590), (1418, 650), (1396, 693), (1318, 727), (1203, 728), (1172, 712)] + row((1134, 658), (978, 352), (1200, 420)),                          # round 7 and 8
]
w = lambda *p: [(x - OX, y - OY) for x, y in p]  # the back nine, traced in plain photo pixels
W += [
    w((2509, 290), (2450, 296), (2330, 316), (2265, 333), (2140, 332), (2000, 332), (1900, 317), (1800, 319), (1690, 336), (1645, 372), (1630, 392)),                             # north of 10, 11 and 12
    w((1582, 456), (1560, 434), (1480, 412), (1440, 399), (1390, 387), (1300, 378), (1235, 345), (1165, 326), (1105, 305), (1060, 291), (850, 291), (612, 291), (595, 305), (590, 340), (598, 402), (650, 448), (684, 503), (700, 512), (790, 516), (806, 550), (828, 580),
      (930, 594), (1000, 611), (1060, 628), (1100, 646), (1200, 655), (1330, 660), (1420, 655), (1480, 641), (1548, 634), (1568, 618)),                                              # round 13 and 14, across the street
    w((1630, 536), (1720, 556), (1800, 574), (1920, 576), (2000, 607), (2060, 632), (2100, 658), (2130, 664), (2180, 648), (2232, 640), (2275, 668), (2300, 712), (2298, 780), (2265, 820), (2130, 818), (2000, 800), (1900, 802), (1860, 826), (1810, 848), (1720, 868), (1620, 874),
      (1562, 914), (1526, 985), (1520, 1036), (1562, 1076), (1600, 1107), (1680, 1110), (1800, 1126), (1950, 1130), (2010, 1158), (2070, 1135), (2112, 1096), (2165, 1080), (2240, 1064), (2292, 1084)),   # 15, the cul-de-sac, round 17 and 18
]
def clean(l):  # drop kinks: keep points at least 9 px apart
    o = [l[0]]
    for p in l[1:]:
        if math.dist(p, o[-1]) > 9: o.append(p)
    return o
out = [dict(k='b', h=1.95, l=[[round((x + OX) * YD, 1), round(-(y + OY) * YD, 1)] for x, y in clean(l)]) for l in W]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vista-walls.js'), 'w').write('/* Block walls round Rancho Vista, by tools/make_vista_walls.py. Traced from USGS National Map imagery (public domain). */\nif (window.VISTA_ALL) window.VISTA_ALL.walls = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print([len(w['l']) for w in out])
