/* Saves the famous stops' map data to data/courses, using the game's own loader (world.js), so a saved course is exactly what a live load gives.
   The map servers are free and shared: one request at a time, a real pause between them, and a full stop if a server says we are over its limit.
   node tools/fetch_courses.mjs            fetch what is missing
   node tools/fetch_courses.mjs --again "Pebble"   fetch matching courses again
   Map data (c) OpenStreetMap contributors, ODbL. Holes that cross the drawn boundary are kept by world.js, not here. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'data/courses'), GAP = +(process.env.GAP ?? 6000), UA = 'GolffellasWorldTour/1.0 (+https://github.com/yourfavwhitemex/Golffellas-WorldTour)';
const wait = ms => new Promise(r => setTimeout(r, ms)), read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch { return d; } }, write = (f, o) => fs.writeFileSync(path.join(OUT, f), f === 'index.json' || f === 'report.json' ? '[\n' + o.map(x => JSON.stringify(x)).join(',\n') + '\n]\n' : JSON.stringify(o));
// just enough of a browser for the game's scripts
const kv = new Map(), blank = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : blank, set: () => true, apply: () => blank, construct: () => blank });
globalThis.window = globalThis; globalThis.document = { createElement: () => blank, querySelector: () => null }; globalThis.Image = class { };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, String(v)), removeItem: k => kv.delete(k) } });
Object.defineProperty(globalThis, 'caches', { configurable: true, value: undefined });
const net = globalThis.fetch; let last = 0;
globalThis.fetch = async (url, opt = {}) => { const h = Object.assign({}, opt.headers, { 'User-Agent': UA });
  if (!/open-meteo/.test(url)) { await wait(Math.max(0, last + GAP - Date.now())); try { return await net(url, { ...opt, headers: h }); } finally { last = Date.now(); } }
  let r, err; for (const w of [0, 5000, 65000]) { if (w) await wait(GAP ? w : 0); try { r = await net(url, { headers: h, signal: AbortSignal.timeout(40000) }); if (r.ok) return r; } catch (e) { err = e; } } if (r) return r; throw err; };
for (const f of ['env.js', 'whole.js', 'world.js', 'tour.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const { WORLD, TOUR } = globalThis, again = process.argv.includes('--again') ? (process.argv[process.argv.indexOf('--again') + 1] || '').toLowerCase() : null;
const index = read('index.json', []), report = [], hold = () => { try { return Math.min(...['overpass-api.de', 'overpass.private.coffee'].map(k => (JSON.parse(kv.get('gwt:mapLimit') || '{}')[k] || 0) - Date.now())); } catch { return 0; } };
const slug = s => s.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
fs.mkdirSync(OUT, { recursive: true }); for (let i = index.length - 1; i >= 0; i--) if (!TOUR.STOPS.some(p => p.name === index[i].stop)) { fs.rmSync(path.join(OUT, index[i].file), { force: true }); index.splice(i, 1); }
write('index.json', index); let stop = false; const START = Date.now(), LATE = 165 * 60000, fresh = e => e.q === 2; // q 2: fetched with full boundaries
const rankOf = p => { const e = index.find(q => q.stop === p.name); return !e ? 0 : e.t === 'N' ? 1 : e.t === 'R' ? 2 : 3; }; // missing courses first
for (let pass = 0; pass < 2; pass++) for (const p of TOUR.STOPS.slice().sort((a, b) => rankOf(a) - rankOf(b))) { if (pass && !report.some(r => r.stop === p.name && r.error)) continue;
  const have = index.findIndex(q => q.stop === p.name && fs.existsSync(path.join(OUT, q.file))); if (have >= 0 && (pass || !(again && p.name.toLowerCase().includes(again))) && fresh(index[have])) continue; if (Date.now() - START > LATE) stop = true; { const i = report.findIndex(r => r.stop === p.name); if (i >= 0) { if (stop) continue; report.splice(i, 1); } }
  if (stop) { report.push({ stop: p.name, error: 'not tried' }); continue; }
  let err = '', saw = []; for (let k = 0; k < 1; k++) { err = ''; try {
    const old = have >= 0 && (index[have].t !== 'N' || p.name === 'Bethpage Black Course') ? index[have] : null, c = old ? { t: old.t, id: old.id, name: old.osm, where: p.where, lat: old.lat, lon: old.lon } : await WORLD.resolve(p, null, L => saw = L.slice(0, 8).map(q => q.name + ' ' + q.t + q.id)), M = await WORLD.fetchCourse(c); if (!M.holes.length && !M.outline) throw new Error('empty'); M.name = p.name; M.where = p.where;
    const W = WORLD.routes(M), e = { stop: p.name, file: slug(p.name) + '.json', q: 2, t: c.t, id: c.id, lat: c.lat, lon: c.lon, osm: c.name, rounds: W.map(r => [r.grp || '', r.h.length]), fair: M.fair.length, green: M.green.length, extras: [M.elev, M.clim, M.skyline].map(v => v ? 1 : 0).join('') };
    write(e.file, M); if (have >= 0) index[have] = e; else index.push(e); write('index.json', index); report.push({ stop: p.name, osm: c.name, saw }); console.log('saved', p.name, '<-', c.name, JSON.stringify(e.rounds), e.extras); break;
  } catch (x) { err = x.message; console.log('  ', p.name, x.message); if (err === 'empty' || err === 'too big' || err === 'not found') break; const h = hold(); if (h > 6e5) { stop = true; console.log('Both map servers asked us to stop. Run again later.'); break; } await wait(GAP ? Math.max(30000, h + 15000) : 0); } }
  if (err) report.push({ stop: p.name, error: err, saw }); write('report.json', report);
}
// walls, fences and hedges for courses saved before they were read, and for the home course (data/vista-walls.js)
const HOME = path.join(ROOT, 'data/vista-walls.js'); if (!stop && !fs.existsSync(HOME)) try { const YD = Math.cos(34.6210 * Math.PI / 180) * 40075016.685578488 / 65536 / 1024 / .9144, box = [1348.94, -636.85, 2944.94, -115.85], ty = y => 26042 - y / YD / 1024, tx = x => 11248 + x / YD / 1024, lat = t => Math.atan(Math.sinh(Math.PI * (1 - 2 * t / 65536))) * 180 / Math.PI, lon = t => t / 65536 * 360 - 180; // the grid of tools/import_vista.py
  const L = await WORLD.wallsIn([lat(ty(box[1])), lon(tx(box[0])), lat(ty(box[3])), lon(tx(box[2]))].map(v => v.toFixed(5)).join(','), (la, lo) => [((lo + 180) / 360 * 65536 - 11248) * 1024 * YD, -((1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * 65536 - 26042) * 1024 * YD]); fs.writeFileSync(HOME, '/* Walls and fences round the home course. (c) OpenStreetMap contributors, ODbL. Written by tools/fetch_courses.mjs */\nif (window.VISTA_ALL) window.VISTA_ALL.walls = ' + JSON.stringify(L) + ';\n'); console.log('home walls', L.length); } catch (x) { console.log('home walls', x.message); report.push({ stop: 'home walls', error: x.message }); }
for (let pass = 0; pass < 3; pass++) for (const e of index) { if (stop || (e.wl != null && (e.wr || !(read(e.file, {}).walls || []).some(w => w.k === 's'))) || Date.now() - START > LATE) continue; try { const M = read(e.file, null); if (!M.walls || e.wl != null) await WORLD.addWalls(M); e.wr = 1; /* retaining walls told apart from standing ones */ write(e.file, M); e.wl = M.walls.length; write('index.json', index); console.log('walls', e.stop, e.wl); } catch (x) { console.log('walls', e.stop, x.message); if (pass === 2) report.push({ stop: e.stop, error: 'walls: ' + x.message }); if (hold() > 6e5) stop = true; else await wait(GAP ? Math.max(20000, hold() + 10000) : 0); } }
write('report.json', report); console.log(index.length + ' of ' + TOUR.STOPS.length + ' famous courses saved');
