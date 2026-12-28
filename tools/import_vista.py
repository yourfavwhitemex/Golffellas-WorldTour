#!/usr/bin/env python3
"""Builds data/vista.js: eighteen real holes traced into GOLFFELLAS terrain grids.
Inputs (not in the repo): mosaic.png = USGS imagery tiles z16 x11248-11253 y26042-26043 at 4x; elev.png = USGS 3DEP, 780-860 m as 0-255, over mosaic x 2500-5500, y 200-1200.
elev_west.png (optional) = the same for mosaic x 0-3000. Without it the ground west of x 2500 is an ESTIMATE: the measured edge carried west and eased flat.
Pars and lengths of 10-18 follow the club's published card; which tee and green belongs to which hole was read off the photo to match it.
Pond outlines: OpenStreetMap contributors (ODbL). All coordinates below are mosaic pixels (0.4915 m each)."""
import cv2, numpy as np, json, base64, math, sys, os
SRC = sys.argv[1]; OUT = sys.argv[2]
M = math.cos(math.radians(34.6210)) * 40075016.685578488 / 65536 / 1024   # ground metres per mosaic pixel
YD = M / .9144
DESERT, ROUGH, FAIR, GREEN, FRINGE, SAND, WASH, PATH, TEE, WATER = 0, 1, 2, 3, 4, 5, 6, 7, 8, 12
im = cv2.imread(SRC + '/mosaic.png')[:1300]; H, W = im.shape[:2]
P = lambda *a: np.array(a, np.int32)

# ---- the ground, by colour ----
sm = cv2.GaussianBlur(im, (0, 0), 3).astype(np.int16); b, g, r = sm[..., 0], sm[..., 1], sm[..., 2]; lum = (r + g + b) // 3
grass = ((g > r + 3) & (g > b + 6)).astype(np.uint8); tan = ((r > 146) & (r - b > 30) & (r > g + 6)).astype(np.uint8)
COURSE = [P((2640,900),(2740,850),(2830,775),(2870,745),(2985,735),(2990,640),(3030,580),(3120,508),(3225,478),(3255,392),(3400,392),(3405,560),(3320,640),(3308,705),(3170,850),(3110,945),(2950,972),(2870,1005),(2845,1060),(2690,1045),(2680,960)),
          P((3425,300),(3700,300),(3790,340),(3830,358),(4100,360),(4240,355),(4350,376),(4440,395),(4500,395),(4620,392),(4850,374),(4910,358),(5030,356),(5080,370),(5180,372),(5240,345),(5305,330),(5310,245),(5440,230),(5440,745),(5310,745),(5275,680),(5240,588),(5060,602),(4850,652),(4730,652),(4600,600),(4575,660),(4100,664),(3990,640),(3862,612),(3868,790),(3895,800),(3895,900),(3820,935),(3718,935),(3700,740),(3650,650),(3590,560),(3530,500),(3470,484),(3425,430))]
WEST = [P((605,308),(1060,306),(1110,335),(1160,350),(1250,378),(1300,406),(1400,408),(1450,430),(1500,450),(1555,480),(1578,520),(1566,570),(1545,625),(1480,628),(1400,630),(1300,642),(1180,637),(1050,607),(960,580),(830,567),(800,507),(700,492),(670,442),(612,400)),
        P((1638,522),(1638,400),(1680,355),(1900,332),(2050,366),(2150,347),(2260,357),(2330,322),(2480,300),(2860,300),(2860,480),(2810,560),(2740,600),(2700,680),(2690,800),(2660,900),(2600,925),(2560,960),(2490,1012),(2420,1022),(2340,1060),(2240,1046),(2120,1072),(2060,1122),(2020,1142),(1950,1112),(1800,1112),(1650,1092),(1600,1087),(1543,1032),(1543,980),(1580,915),(1620,893),(1800,880),(1860,850),(1900,824),(2000,820),(2100,835),(2280,850),(2322,800),(2322,700),(2280,650),(2230,612),(2130,650),(2080,632),(2000,602),(1900,566),(1800,560))]
inside = np.zeros((H, W), np.uint8); [cv2.fillPoly(inside, [c_], 1) for c_ in COURSE + WEST]
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
tan = cv2.morphologyEx(cv2.morphologyEx(tan, cv2.MORPH_CLOSE, k(27)), cv2.MORPH_OPEN, k(9))
dark = (lum < 74).astype(np.uint8)
gr = cv2.morphologyEx(((grass | dark) & (1 - tan)).astype(np.uint8), cv2.MORPH_CLOSE, k(17)); gr = cv2.morphologyEx(gr, cv2.MORPH_OPEN, k(15))
soft = lambda m, s=4: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s) > .5
G0 = np.full((H, W), DESERT, np.uint8); G0[soft(gr * inside)] = ROUGH; G0[soft(tan * inside)] = WASH
# the thin unclassified rim between turf and sand joins whichever is closer (only native scrub stays a penalty area)
dt_g = cv2.distanceTransform((G0 != ROUGH).astype(np.uint8), cv2.DIST_L2, 5); dt_w = cv2.distanceTransform((G0 != WASH).astype(np.uint8), cv2.DIST_L2, 5)
rim = (G0 == DESERT) & (inside > 0) & (np.minimum(dt_g, dt_w) < 20); G0[rim & (dt_w <= dt_g)] = WASH; G0[rim & (dt_w > dt_g)] = ROUGH

PONDS = [P((3478,455),(3500,447),(3530,443),(3552,445),(3570,460),(3582,490),(3597,520),(3604,545),(3620,560),(3640,580),(3665,612),(3690,630),(3695,650),(3730,665),(3760,690),(3770,715),(3790,722),(3812,730),(3818,745),(3805,757),(3780,762),(3760,768),(3730,765),(3710,755),(3703,735),(3695,700),(3680,670),(3655,645),(3635,620),(3615,590),(3598,565),(3580,545),(3555,520),(3525,495),(3495,480)),
         P((2572,606),(2590,585),(2625,560),(2660,572),(2725,582),(2722,610),(2700,632),(2665,664),(2648,640),(2620,625))]
if os.path.exists(SRC + '/ponds.json'): PONDS = [np.array(p, np.int32) for p in json.load(open(SRC + '/ponds.json'))]
PONDS += [P((2108,968),(2112,950),(2160,935),(2190,918),(2225,912),(2250,925),(2256,950),(2235,965),(2190,975),(2150,984),(2120,986)), P((1808,1010),(1830,995),(1850,970),(1864,966),(1862,985),(1846,1010),(1825,1024))]
pond = np.zeros((H, W), np.uint8); cv2.fillPoly(pond, PONDS, 1)
PATHS = [P((2640,935),(2690,930),(2718,905),(2750,870),(2775,845),(2810,815),(2840,780),(2875,752),(2920,745),(2970,740),(2990,715),(2995,680),(3000,640),(3030,590),(3080,550),(3120,515),(3160,500),(3215,485),(3240,455),(3250,420),(3262,398)),
         P((2845,1085),(2860,1010),(2890,985),(2940,968),(3000,955),(3050,945),(3090,945),(3115,930),(3150,880),(3165,850),(3200,800),(3240,765),(3260,740),(3300,700),(3310,660),(3330,620),(3370,590),(3390,555),(3398,520),(3395,470),(3390,420),(3350,405),(3290,395)),
         P((3425,360),(3425,330),(3440,312),(3480,303),(3550,303),(3620,305),(3690,318),(3760,335),(3820,362),(3900,364),(3980,370),(4040,362),(4100,366),(4190,372),(4230,360),(4290,365),(4350,382),(4380,405),(4410,435),(4430,460),(4450,462),(4465,452)),
         P((4470,438),(4485,420),(4505,405),(4540,403),(4610,396),(4700,385),(4800,385),(4860,378),(4910,363),(5020,362),(5060,380),(5095,410),(5115,445),(5130,465),(5170,485),(5215,490),(5260,480),(5290,470),(5320,440),(5350,425),(5370,395),(5378,372)),
         P((5432,335),(5430,380),(5424,430)),
         P((5240,583),(5200,583),(5150,592),(5080,590),(5050,598),(5020,612),(4960,617),(4910,622),(4880,640),(4850,645),(4820,655),(4750,655),(4730,645),(4700,622),(4650,612),(4620,600),(4605,588),(4580,588),(4568,605),(4565,640)),
         P((4560,655),(4500,655),(4430,645),(4370,636),(4250,640),(4160,645),(4110,658),(4080,655),(4050,643),(4000,640),(3970,622),(3900,610),(3870,605),(3850,590),(3835,578),(3825,585),(3845,620)),
         P((3900,865),(3895,880),(3880,900),(3860,912),(3820,925),(3800,915),(3785,890),(3760,868),(3715,866)),
         P((3720,920),(3712,866),(3705,800),(3700,750),(3690,690),(3660,650),(3630,610),(3605,580),(3590,560),(3560,520),(3530,497),(3480,487),(3450,455),(3425,440))]
PATHS += [P((608,305),(840,306),(1060,302),(1100,325),(1160,345),(1230,365),(1295,402),(1390,404),(1440,420),(1480,440),(1540,455),(1580,495)),
          P((612,405),(670,440),(700,488),(800,497),(818,530),(840,568),(930,572),(1000,592),(1060,610),(1100,628),(1200,637),(1330,642),(1400,635),(1460,602),(1520,594),(1560,570),(1578,545)),
          P((1636,520),(1720,540),(1800,558),(1920,558),(2000,588),(2060,612),(2100,642),(2130,648),(2180,628),(2235,600),(2270,540),(2300,502),(2380,502),(2410,480),(2440,456),(2470,452),(2478,470),(2462,510),(2442,550),(2452,600),(2440,620),(2400,632),(2360,650),(2335,700),(2330,790),(2345,805),(2390,830),(2430,865),(2470,860)),
          P((1645,400),(1680,360),(1800,340),(1890,332),(1950,350),(2060,366),(2150,348),(2250,356),(2300,392),(2360,430),(2410,448),(2470,425),(2510,392),(2560,370),(2640,358),(2700,352)),
          P((2578,480),(2578,580),(2560,610),(2520,640),(2500,760),(2492,830)), P((2470,860),(2540,852)),
          P((1580,935),(1545,990),(1540,1030),(1580,1060),(1610,1090),(1680,1092),(1800,1108),(1950,1112),(2010,1140),(2060,1118),(2100,1080),(2160,1062),(2240,1046),(2300,1066),(2350,1062),(2410,1025),(2470,1018),(2530,970)),
          P((1620,892),(1720,885),(1820,868),(1870,840),(1900,822),(2000,820),(2100,834),(2240,840),(2300,855),(2345,805))]
SANDS = [(2778,400,19,7,-32),(2799,343,9,5,5),(2712,488,8,20,30),(2610,672,14,7,35),(2357,389,7,7,0),(2434,362,6,7,0),(2449,395,6,5,0),(2422,422,8,9,20),(1665,430,8,7,0),(1721,433,21,7,-14),(677,351,8,16,-38),(1484,480,12,16,20),(2370,582,20,6,-22),(2378,729,16,8,-42),(1646,991,18,9,10),(2428,930,20,6,-12),(2476,985,15,6,-36),
         (3310,492,15,9,0),(2788,965,16,7,-10),(2737,995,6,12,10),(3516,374,21,10,20),(3685,490,8,13,-20),(4413,532,12,6,35),(4478,512,7,5,0),(5323,300,7,20,0),(5362,655,17,9,50),(5287,647,9,10,0),(5308,702,10,8,40),(4567,515,19,8,8),(3935,527,31,9,3),(3866,824,8,8,0),(3812,853,7,11,-40)]
HOLES = [ # name, par, tee, green (cx, cy, rx, ry), fairway line, fairway half-width in yards, card yards (back tee estimate), blurb, hazard
 dict(n=1, name='JOSHUA ROW', par=4, tee=(2728,925), green=(3322,446,27,30), fw=[(2860,832),(2950,787),(3034,690),(3072,612),(3150,545),(3240,498)], w=17, blurb='Slides right around the trees. Bunker guards the front.', hz=('THE TREES',3120,665)),
 dict(n=2, name='LONG WAY EAST', par=5, tee=(3500,325), green=(4442,520,28,26), fw=[(3745,395),(3900,412),(4080,418),(4250,425),(4375,470)], w=17, blurb='Out across the sand, then a long green runway.', hz=('WASTE AREA',4150,490)),
 dict(n=3, name='BACK FENCE', par=5, tee=(4436,408), green=(5368,300,24,38), fw=[(4760,465),(4900,445),(5050,430),(5200,435),(5305,395),(5350,350)], w=17, blurb='Big carry, then uphill left to a tucked green.', hz=('WASTE AREA',4620,450)),
 dict(n=4, name='DUST DEVIL', par=3, tee=(5388,392), green=(5335,690,22,34), fw=[(5342,628),(5338,650)], w=9, blurb='All carry over the dust. Three bunkers wait.', hz=('THE DUST',5350,530)),
 dict(n=5, name='BACKYARD CLASSIC', par=4, tee=(5285,535), green=(4550,554,34,22), fw=[(5045,572),(4900,568),(4790,598),(4680,575),(4615,556)], w=15, blurb='Houses left, sand right. Keep it off the patios.', hz=('WASTE AREA',4690,520)),
 dict(n=6, name='THE NECK', par=4, tee=(4495,604), green=(3888,554,30,20), fw=[(4300,622),(4200,592),(4080,580),(3975,572)], w=14, blurb='Short but skinny. Thread the neck or lay back.', hz=('THE NECK',4320,570)),
 dict(n=7, name='DRY LAKE', par=3, tee=(3805,508), green=(3838,842,19,28), fw=[(3830,800),(3834,815)], w=9, blurb='Long par 3 over the dry lake. Water short right.', hz=('THE POND',3770,740)),
 dict(n=8, name='AQUEDUCT', par=4, tee=(3752,918), green=(3500,411,30,20), fw=[(3692,590),(3650,525),(3590,450),(3545,424)], w=14, blurb='Water all down the left. Drive it if you dare.', hz=('THE POND',3650,620)),
 dict(n=9, name='LAST CALL', par=4, tee=(3364,500), green=(2773,1002,27,22), fw=[(3290,625),(3225,725),(3130,820),(3000,900),(2875,960)], w=17, blurb='Downhill home to the clubhouse. Cart path left.', hz=('THE TREES',2880,850)),
 dict(n=10, name='BACK AT IT', par=4, tee=(2545,895), green=(2742,366,21,23), fw=[(2610,520),(2650,470),(2690,420)], w=13, blurb='Short, over the pond, then bends right.', hz=('THE POND',2640,610)),
 dict(n=11, name='SANDBOX', par=3, tee=(2715,325), green=(2398,384,26,19), fw=[(2455,378),(2440,379)], w=9, blurb='Over the waste sand to a green with four bunkers.', hz=('WASTE AREA',2540,360)),
 dict(n=12, name='HIGH STREET', par=4, tee=(2340,440), green=(1690,396,26,18), fw=[(2140,410),(2000,415),(1880,405),(1790,400)], w=16, blurb='Straight shot west to the street. Bunker front left.', hz=('WASTE AREA',1960,490)),
 dict(n=13, name='THE FAR SIDE', par=5, tee=(1525,572), green=(643,362,19,28), fw=[(1240,545),(1100,550),(960,535),(860,470),(750,420)], w=17, blurb='Cross the street, carry the sand, bend right for home.', hz=('WASTE AREA',1340,560)),
 dict(n=14, name='TWO SANDS', par=4, tee=(750,325), green=(1526,502,23,20), fw=[(1150,402),(1250,425),(1350,455),(1430,485)], w=16, blurb='Long one. Clear the first sand, stay left of the second.', hz=('WASTE AREA',1050,390)),
 dict(n=15, name='FENCE LINE', par=4, tee=(1670,518), green=(2343,551,24,18), fw=[(1970,565),(2100,585),(2235,572)], w=15, blurb='Carry the sand, houses all down the right.', hz=('WASTE AREA',1890,520)),
 dict(n=16, name='LITTLE DROP', par=3, tee=(2490,455), green=(2402,766,19,25), fw=[(2408,735),(2406,745)], w=9, blurb='Short iron over the sand. Bunker front right.', hz=('WASTE AREA',2420,670)),
 dict(n=17, name='THE GAUNTLET', par=4, tee=(2405,878), green=(1611,962,24,20), fw=[(2180,868),(2000,882),(1850,905),(1730,932)], w=16, blurb='The hard one. Pond left off the tee, all par 4.', hz=('THE POND',2180,950)),
 dict(n=18, name='LAST ORDERS', par=5, tee=(1585,1058), green=(2456,957,23,15), fw=[(1800,1066),(1950,1062),(2080,1035),(2220,1012),(2340,985)], w=16, blurb='Two ponds left, then the clubhouse. Go for it.', hz=('THE POND',2190,950))]
# ---- real trees and shrubs: dark blobs in the photo ----
d2 = ((lum < 90) & (pond == 0)).astype(np.uint8) * cv2.erode(inside, k(5)); d2 = cv2.morphologyEx(d2, cv2.MORPH_OPEN, k(5))
near = cv2.dilate(pond, k(23)); trees = []; shrubs = []
n, lab, st, cen = cv2.connectedComponentsWithStats(d2)
for i in sorted(range(1, n), key=lambda i: cen[i][0] < 2600):  # the front nine first, so its trees stay put
    a = st[i, 4]; cx, cy = cen[i]
    if near[int(cy), int(cx)]: continue
    if G0[int(cy), int(cx)] == WASH or a < 60: shrubs.append((cx, cy)); continue
    m = (lab[st[i,1]:st[i,1]+st[i,3], st[i,0]:st[i,0]+st[i,2]] == i).astype(np.uint8); ys, xs = np.nonzero(m); c = max(1, min(9, round(a / 330)))
    if c == 1: trees.append((cx, cy, math.sqrt(a / math.pi))); continue
    _, _, ce = cv2.kmeans(np.float32(np.c_[xs, ys]), c, None, (3, 20, .5), 3, cv2.KMEANS_PP_CENTERS)
    for q in ce: trees.append((q[0] + st[i,0], q[1] + st[i,1], 9.5))
HOUSES = [P((3372,268),(3600,268),(3700,275),(3850,312),(4096,308),(4296,334),(4500,348),(4800,345),(5000,312),(5110,290),(5210,250),(5300,195)), P((3965,690),(4100,722),(4200,692),(4400,694),(4700,700),(4900,690),(5000,678),(5120,694),(5210,740),(5300,788)),
          P((3488,566),(3545,628),(3590,705),(3622,790),(3645,880)), P((3235,905),(3290,800),(3350,740),(3425,640)), P((2995,300),(3035,372),(3105,440),(3185,392)), P((2880,1090),(2960,1075),(3060,1050)),
          P((612,272),(850,274),(1075,276),(1130,290),(1200,308),(1300,330),(1400,358),(1480,378),(1560,398)), P((690,560),(740,582),(850,600),(910,625),(1000,642),(1090,672),(1200,680),(1400,688)),
          P((1900,286),(2000,306),(2130,308),(2245,304),(2350,288),(2450,268),(2600,262),(2830,268)), P((1645,592),(1735,594),(1800,622),(1880,642),(1950,662),(2050,688),(2150,692),(2225,684),(2262,712),(2262,762),(2225,794),(2130,790),(2000,768),(1900,768),(1810,804),(1720,836),(1620,836),(1570,815)), P((1530,872),(1508,960),(1492,1030))]
houses = []
for ln in HOUSES:
    pts = ln.astype(float); carry = 0
    for a, c in zip(pts, pts[1:]):
        L = np.hypot(*(c - a)); t = carry
        while t < L: houses.append(tuple(a + (c - a) * t / L)); t += 39
        carry = t - L
el = cv2.imread(SRC + '/elev.png', 0).astype(np.float32); el = cv2.GaussianBlur(el, (0, 0), 3) * 80 / 255 + 780   # 1500x500 over mosaic x 2500-5500, y 200-1200
NW = 1250; wp_ = SRC + '/elev_west.png'
if os.path.exists(wp_): ew = cv2.GaussianBlur(cv2.imread(wp_, 0).astype(np.float32), (0, 0), 3)[:, :NW] * 80 / 255 + 780
else:
    e0 = el[:, :1]; sl0 = (el[:, 12:13] - e0) / 12; t = np.arange(NW, 0, -1, dtype=np.float32)[None]; m0 = float(e0.mean())
    ew = m0 + (e0 - m0) * np.exp(-(t / 420) ** 2) - sl0 * t * np.exp(-t / 45)   # estimate, see the top: leaves the measured edge at its own height and slope
el = np.hstack([ew.astype(np.float32), el])   # now over mosaic x 0-5500
pondlvl = []
def elev(x, y): return float(cv2.remap(el, np.float32([[x / 2]]), np.float32([[(y - 200) / 2]]), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0, 0])
out = []; prev = []; ALLFW = np.zeros((H, W), bool); ALLGR = ALLFW.copy(); ALLFR = ALLFW.copy(); ALLTE = ALLFW.copy()
for h in HOLES:
    G = G0.copy(); cx, cy, rx, ry = h['green']; tx, ty = h['tee']; F = np.array([cx - tx, cy - ty], float); D = np.hypot(*F); F /= D; R = np.array([-F[1], F[0]])
    toL = lambda x, y: ((np.array([x - tx, y - ty]) @ R) * YD, (np.array([x - tx, y - ty]) @ F) * YD)
    yy, xx = np.mgrid[0:H, 0:W]
    fw = np.zeros((H, W), np.uint8); cv2.polylines(fw, [P(*h['fw'])], False, 1, 1); fd = cv2.distanceTransform(1 - fw, cv2.DIST_L2, 5) * YD
    wob = h['w'] + 1.6 * np.sin(xx / 37.) + 1.4 * np.sin(yy / 29.)
    G[(fd < wob) & (G0 == ROUGH)] = FAIR; core = fd < (h['w'] * .55 if h['par'] == 3 else 6); G[core & (G0 == DESERT)] = FAIR
    # painted by hand: ponds, paths, tee, green complex, bunkers
    G[pond > 0] = WATER
    pm = np.zeros((H, W), np.uint8); cv2.polylines(pm, PATHS, False, 1, 5); G[(pm > 0) & (pond == 0)] = PATH
    lx = ((xx - tx) * R[0] + (yy - ty) * R[1]) * YD; ly = ((xx - tx) * F[0] + (yy - ty) * F[1]) * YD
    near_t = (np.abs(lx) < 11) & (ly > -9) & (ly < 10); G[near_t & (G != PATH) & (G != WATER)] = ROUGH; G[(np.abs(lx) < 6.5) & (np.abs(ly) < 5.5)] = TEE
    ge = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2); gd = (ge - 1) * min(rx, ry) * YD
    G[(gd < 9) & (G != PATH) & (G != WATER) & (G != FAIR)] = ROUGH; G[gd < 2.2] = FRINGE; G[gd < 0] = GREEN
    for a, c, p, q, an in SANDS:
        s = np.zeros((H, W), np.uint8); cv2.ellipse(s, (a, c), (p, q), an, 0, 360, 1, -1); G[(s > 0)] = SAND
    pin = toL(cx, cy); fl = [toL(*q) for q in h['fw']]; pts = [(0, 0), pin] + fl
    x0 = int(min(p[0] for p in pts) - 62); x1 = int(max(p[0] for p in pts) + 62); y0 = -26; y1 = int(max(p[1] for p in pts) + 42)
    # resample to 2 texels per yard in hole space
    tw, th = (x1 - x0) * 2, (y1 - y0) * 2; jj, ii = np.mgrid[0:th, 0:tw]; X = x0 + (ii + .5) / 2; Y = y0 + (jj + .5) / 2
    mx = np.float32(tx + (R[0] * X + F[0] * Y) / YD); my = np.float32(ty + (R[1] * X + F[1] * Y) / YD)
    grid = cv2.remap(G, mx, my, cv2.INTER_NEAREST, borderValue=DESERT)
    rl = bytearray(); fl_ = grid.ravel(); cut = np.flatnonzero(np.diff(fl_)) + 1; st_ = np.r_[0, cut]; en = np.r_[cut, fl_.size]
    for s, e in zip(st_, en):
        n_ = int(e - s)
        while n_ > 0: q = min(n_, 4095); rl += bytes([int(fl_[s]) << 4 | q >> 8, q & 255]); n_ -= q
    # heights every 5 yards, in yards, relative to the rim of the hole
    gw, gh = (x1 - x0) // 5 + 2, (y1 - y0) // 5 + 2; hj, hi = np.mgrid[0:gh, 0:gw]; HX = x0 + hi * 5; HY = y0 + hj * 5
    ex = np.float32((tx + (R[0] * HX + F[0] * HY) / YD) / 2); ey = np.float32((ty + (R[1] * HX + F[1] * HY) / YD - 200) / 2)
    hz = cv2.remap(el, ex, ey, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) / .9144; base = float(np.median(np.r_[hz[0], hz[-1], hz[:, 0], hz[:, -1]])); hz = np.round((hz - base) * 10).astype(int)
    gz = elev(cx, cy) / .9144 - base; e = 9 / YD
    sl = [(elev(cx + R[0]*e, cy + R[1]*e) - elev(cx - R[0]*e, cy - R[1]*e)) / .9144 / 18, (elev(cx + F[0]*e, cy + F[1]*e) - elev(cx - F[0]*e, cy - F[1]*e)) / .9144 / 18]; m = np.hypot(*sl); sl = [v * min(1, .02 / (m + 1e-9)) for v in sl]
    vis = lambda L, pad=0: [(p, toL(p[0], p[1])) for p in L if x0 + pad < toL(p[0], p[1])[0] < x1 - pad and y0 + pad < toL(p[0], p[1])[1] < y1 - pad]
    gt = lambda X_, Y_: grid[min(th - 1, max(0, int((Y_ - y0) * 2))), min(tw - 1, max(0, int((X_ - x0) * 2)))]
    r1 = lambda v: round(float(v), 1)
    T_ = [[r1(q[0]), r1(q[1]), r1(max(1.6, min(3.6, p[2] * YD * .55)))] for p, q in vis(trees, 2) if gt(*q) in (ROUGH, FAIR, DESERT) and np.hypot(*q) > 13 and np.hypot(q[0] - pin[0], q[1] - pin[1]) > 19 and min(np.hypot(q[0] - a[0] - (c[0] - a[0]) * t, q[1] - a[1] - (c[1] - a[1]) * t) for a, c in zip(fl, fl[1:]) for t in np.linspace(0, 1, 12)) > h['w'] * .62]
    # keep the first 60 yards off the tee clear along the aim line
    along = 0; aim = None; seq = [(0, 0)] + fl + [pin]; want = 218
    for a, c in zip(seq, seq[1:]):
        L = math.hypot(c[0] - a[0], c[1] - a[1])
        if along + L >= want: t = (want - along) / L; aim = (a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t); break
        along += L
    if h['par'] == 3 or aim is None: aim = pin
    al = math.hypot(*aim); T_ = [t for t in T_ if not (0 < (t[0]*aim[0]+t[1]*aim[1])/al < 70 and abs(t[0]*aim[1]-t[1]*aim[0])/al < 7)]
    S_ = [[r1(q[0]), r1(q[1])] for p, q in vis(shrubs, 2) if gt(*q) == WASH and np.hypot(*q) > 9]
    O_ = [[r1(q[0]), r1(q[1])] for p, q in vis([(a, c, 0) for a, c in houses], 1) if gt(*q) == DESERT]
    green = dict(c=[r1(pin[0]), r1(pin[1])], r=[r1(rx * YD), r1(ry * YD)], a=round(math.atan2(R[1], R[0]), 4), z=round(float(gz), 2), s=[round(float(v), 4) for v in sl])
    aims = [dict(x=r1(aim[0]), y=r1(aim[1]), tag='safe')] + ([] if h['par'] == 3 else [dict(x=r1(p[0]), y=r1(p[1]), tag='fair') for p in fl if p[1] > 90])
    hzL = toL(h['hz'][1], h['hz'][2])
    at = [r1(tx * YD), r1(-ty * YD), round(base, 2)]; ALLFW |= ((fd < wob) & (G0 == ROUGH)) | (core & (G0 == DESERT)); ALLGR |= gd < 0; ALLFR |= gd < 2.2; ALLTE |= (np.abs(lx) < 6.5) & (np.abs(ly) < 5.5)
    out.append(dict(at=at, n=h['n'], name=h['name'], par=h['par'], blurb=h['blurb'], pin=[r1(pin[0]), r1(pin[1])], bounds=[x0, y0, x1, y1], bearing=round(math.atan2(F[0], -F[1]), 4), teeAim=[r1(aim[0]), r1(aim[1])], aims=aims, hazard=dict(name=h['hz'][0], x=r1(hzL[0]), y=r1(hzL[1])), green=green, trees=T_, shrubs=S_, houses=O_, hw=gw, h=hz.ravel().tolist(), grid=base64.b64encode(bytes(rl)).decode()))
    print(h['n'], h['name'], 'par', h['par'], round(D * YD), 'yd', 'grid', grid.shape, 'rle', len(rl), 'trees', len(T_), 'shrubs', len(S_), 'houses', len(O_), 'dz', hz.min() / 10, hz.max() / 10, 'slope', green['s'], 'aim', out[-1]['teeAim'])
    C = {0:(110,140,176),1:(42,127,63),2:(59,189,124),3:(83,216,154),4:(56,174,106),5:(255,255,255),6:(159,191,215),7:(90,90,90),8:(80,240,240),12:(190,110,40)}; v = np.zeros(grid.shape + (3,), np.uint8)
    for a, c in C.items(): v[grid == a] = c
    for t in T_: cv2.circle(v, (int((t[0]-x0)*2), int((t[1]-y0)*2)), int(t[2]*2), (20,60,20), -1)
    for t in O_: cv2.rectangle(v, (int((t[0]-x0)*2)-10, int((t[1]-y0)*2)-7), (int((t[0]-x0)*2)+10, int((t[1]-y0)*2)+7), (60,80,190), -1)
    cv2.circle(v, (int((aim[0]-x0)*2), int((aim[1]-y0)*2)), 5, (0,0,255), 2); prev.append(v[::-1])
mh = max(p.shape[0] for p in prev); cv2.imwrite(SRC + '/holes.png', cv2.resize(np.hstack([np.vstack([np.full((mh - p.shape[0], p.shape[1], 3), 30, np.uint8), p, ]) for p in prev]), None, fx=.62, fy=.62, interpolation=cv2.INTER_AREA))
# ---- the whole course on one grid (1 cell = 1 yard, north up, rows from the south), so no hole stands alone ----
A = G0.copy(); A[ALLFW] = FAIR; A[pond > 0] = WATER; A[(pm > 0) & (pond == 0)] = PATH; A[ALLTE] = TEE
for a_, c_, p_, q_, an in SANDS: s_ = np.zeros((H, W), np.uint8); cv2.ellipse(s_, (a_, c_), (p_, q_), an, 0, 360, 1, -1); A[s_ > 0] = SAND
A[ALLFR] = FRINGE; A[ALLGR] = GREEN
X0, X1, Y0, Y1 = 560, 5480, 215, 1185; aw, ah = int((X1 - X0) * YD), int((Y1 - Y0) * YD); jj, ii = np.mgrid[0:ah, 0:aw]
ag = cv2.remap(A, np.float32(X0 + (ii + .5) / YD), np.float32(Y1 - (jj + .5) / YD), cv2.INTER_NEAREST); rl = bytearray(); fl_ = ag.ravel(); cut = np.flatnonzero(np.diff(fl_)) + 1
for s0, e0 in zip(np.r_[0, cut], np.r_[cut, fl_.size]):
    n_ = int(e0 - s0)
    while n_ > 0: q_ = min(n_, 4095); rl += bytes([int(fl_[s0]) << 4 | q_ >> 8, q_ & 255]); n_ -= q_
hw_, hh_ = aw // 10 + 2, ah // 10 + 2; hj, hi = np.mgrid[0:hh_, 0:hw_]
eh = cv2.remap(el, np.float32((X0 + hi * 10 / YD) / 2), np.float32((Y1 - hj * 10 / YD - 200) / 2), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) / .9144
wp = lambda p: [r1(p[0] * YD), r1(-p[1] * YD)]
WHOLE = dict(x0=round(X0 * YD, 2), y0=round(-Y1 * YD, 2), w=aw, h=ah, hw=hw_, hs=10, z=np.round(eh * 10).astype(int).ravel().tolist(), trees=[wp(t) + [r1(max(1.6, min(3.6, t[2] * YD * .55)))] for t in trees if A[int(t[1]), int(t[0])] in (ROUGH, DESERT)], shrubs=[wp(t) for t in shrubs], houses=[wp(t) for t in houses if A[min(H-1,int(t[1])), int(t[0])] == DESERT], grid=base64.b64encode(bytes(rl)).decode())
s = '/* Eighteen real holes for GOLFFELLAS, built by tools/import_vista.py. Contains pond and street data (c) OpenStreetMap contributors, available under the ODbL 1.0 (openstreetmap.org/copyright). Traced from USGS National Map imagery and 3DEP elevation (public domain). */\nwindow.VISTA=' + json.dumps(out, separators=(',', ':')) + ';\nwindow.VISTA_ALL=' + json.dumps(WHOLE, separators=(',', ':')) + ';\n'
open(OUT, 'w').write(s); print(len(s), 'bytes')
