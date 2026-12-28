"""The Play Online banner for Mode Select, from the same parts as the Golf Adventure banners.
python3 tools/make_online_banner.py Lilita.ttf"""
import os
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_adventure_banners.py')).read().split('\nout = []')[0]; exec(SRC)
p = stand(); confetti(p); put(p, react('big-jesse', 1), 380, 26); put(p, react('pablo', 1), 780, 26); d = ImageDraw.Draw(p)
def phone(k=4): return low(17, 28, lambda q: (q.rounded_rectangle([0, 0, 16, 27], 3, fill=INK), q.rounded_rectangle([1, 1, 15, 26], 2, fill=(206, 214, 228)), q.rectangle([3, 4, 13, 21], fill=(60, 150, 60)), q.rectangle([3, 4, 13, 10], fill=(110, 200, 255)), q.line([(9, 7), (9, 18)], fill=(255, 255, 255)), q.polygon([(10, 7), (13, 9), (10, 11)], fill=(230, 50, 44)), q.rectangle([6, 23, 10, 24], fill=INK)), k)
put(p, phone(3), 512, 118); put(p, phone(3), 650, 118)
for i, x in enumerate(range(556, 612, 14)): d.rectangle([x, 150 - (6, 14, 14, 6)[i], x + 8, 158 - (6, 14, 14, 6)[i]], fill=(255, 230, 90), outline=INK, width=2)
i = Image.new('RGBA', (140, 116)); f = phone(4); i.paste(f, (36, 2), f)
banner('online', ['PLAY', 'ONLINE'], (30, 140, 226), p, i, 22).save('/tmp/online.png')
