/* Saves the famous stops' map data to data/courses, using the game's own loader (world.js), so a saved course is exactly what a live load gives.
   The map servers are free and shared: one request at a time, a real pause between them, and a full stop if a server says we are over its limit.
   node tools/fetch_courses.mjs            fetch what is missing
   node tools/fetch_courses.mjs --again "Pebble"   fetch matching courses again
   Map data (c) OpenStreetMap contributors, ODbL. */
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
fs.mkdirSync(OUT, { recursive: true }); let stop = false;
for (const p of TOUR.STOPS) {
  const have = index.findIndex(q => q.stop === p.name && fs.existsSync(path.join(OUT, q.file))); if (have >= 0 && !(again && p.name.toLowerCase().includes(again))) continue;
  if (stop) { report.push({ stop: p.name, error: 'not tried' }); continue; }
  let err = '', saw = []; for (let k = 0; k < 3; k++) { err = ''; try {
    const c = await WORLD.resolve(p, null, L => saw = L.slice(0, 8).map(q => q.name + ' ' + q.t + q.id)), M = await WORLD.fetchCourse(c); if (!M.holes.length && !M.outline) throw new Error('empty'); M.name = p.name; M.where = p.where;
    const W = WORLD.routes(M), e = { stop: p.name, file: slug(p.name) + '.json', t: c.t, id: c.id, lat: c.lat, lon: c.lon, osm: c.name, rounds: W.map(r => [r.grp || '', r.h.length]), fair: M.fair.length, green: M.green.length, extras: [M.elev, M.clim, M.skyline].map(v => v ? 1 : 0).join('') };
    write(e.file, M); if (have >= 0) index[have] = e; else index.push(e); write('index.json', index); report.push({ stop: p.name, osm: c.name, saw }); console.log('saved', p.name, '<-', c.name, JSON.stringify(e.rounds), e.extras); break;
  } catch (x) { err = x.message; console.log('  ', p.name, x.message); if (err === 'empty' || err === 'too big' || err === 'not found') break; const h = hold(); if (h > 6e5) { stop = true; console.log('Both map servers asked us to stop. Run again later.'); break; } await wait(GAP ? Math.max(30000, h + 15000) : 0); } }
  if (err) report.push({ stop: p.name, error: err, saw });
}
write('report.json', report); console.log(index.length + ' of ' + TOUR.STOPS.length + ' famous courses saved');
