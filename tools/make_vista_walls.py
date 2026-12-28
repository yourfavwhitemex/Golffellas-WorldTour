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
def clean(l):  # drop kinks: keep points at least 9 px apart
    o = [l[0]]
    for p in l[1:]:
        if math.dist(p, o[-1]) > 9: o.append(p)
    return o
out = [dict(k='b', h=1.95, l=[[round((x + OX) * YD, 1), round(-(y + OY) * YD, 1)] for x, y in clean(l)]) for l in W]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vista-walls.js'), 'w').write('/* Block walls round Rancho Vista, by tools/make_vista_walls.py. Traced from USGS National Map imagery (public domain). */\nif (window.VISTA_ALL) window.VISTA_ALL.walls = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print([len(w['l']) for w in out])
