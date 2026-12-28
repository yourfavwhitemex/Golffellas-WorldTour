'use strict';
/* GOLFFELLAS · World Tour: turns any golf course on OpenStreetMap into playable holes, in the player's browser.
   Search: Photon, then Nominatim. Shapes: Overpass. Hills: Open-Meteo elevation. One request per course, then it is kept on the device.
   Map data (c) OpenStreetMap contributors, ODbL. The output matches data/vista.js, so game.js builds both the same way. */
window.WORLD = (() => {
  const D = 0, ROUGH = 1, FAIR = 2, GREEN = 3, FRINGE = 4, SAND = 5, WASH = 6, PATH = 7, TEE = 8, WATER = 12, RES = 2, YD = 1.0936133;
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function getJSON(url, ms = 15000, opt = {}) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, Object.assign({ signal: ac.signal }, opt)); const x = await r.text(); if (!r.ok) throw new Error('HTTP ' + r.status); return JSON.parse(x); } finally { clearTimeout(t); }
  }
  /* The map servers are free and shared, and their rules matter: one request at a time, a pause between requests, long waits after a busy answer,
     and no contact at all with a server that says we are over its limit. Limits are remembered on the device. */
  const LIMIT = 'gwt:mapLimit', limits = () => { try { return JSON.parse(localStorage.getItem(LIMIT)) || {}; } catch (e) { return {}; } }, hold = (host, ms) => { const L = limits(); L[host] = Date.now() + ms; try { localStorage.setItem(LIMIT, JSON.stringify(L)); } catch (e) { } mem[host] = L[host]; }, mem = {}, free = host => Math.max(limits()[host] || 0, mem[host] || 0) < Date.now();
  let line = Promise.resolve(), last = 0; const overpass = (q, note) => { const r = line.then(() => ask(q, note)); line = r.catch(() => 0); return r; };
  async function ask(q, note) { let err = null; const waits = [0, 12000, 40000];
    for (let k = 0; k < waits.length; k++) { let busy = false; if (k) { note && note('Map server is busy. Trying again in ' + waits[k] / 1000 + ' seconds…'); await wait(waits[k]); }
      for (const url of OVERPASS) { const host = new URL(url).host; if (!free(host)) { err = new Error('limited'); continue; } await wait(Math.max(0, last + 1500 - Date.now()));
        try { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 45000); let r, x; try { r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), signal: ac.signal }); x = await r.text(); } finally { clearTimeout(t); last = Date.now(); }
          const b = /blocked for ([\d.]+) hour/i.exec(x); if (b || /fair use/i.test(x)) { hold(host, (b ? +b[1] : 3) * 36e5 + 6e5); err = new Error('limited'); continue; } if (r.status === 429) { hold(host, Math.max(60, +r.headers.get('retry-after') || 0) * 1000); err = new Error('limited'); continue; }
          if (!r.ok) { busy = true; err = new Error('HTTP ' + r.status); continue; } const o = JSON.parse(x); if (o.remark && /error|timed out/i.test(o.remark) && !(o.elements || []).length) { busy = true; err = new Error(o.remark); continue; } return o.elements || []; } catch (e) { if (e instanceof SyntaxError) busy = true; if (!err || err.message !== 'limited') err = e; } }
      if (!busy) break; }
    throw err || new Error('no answer'); }
  /* ---------- finding a course ---------- */
  const place = p => [p.city || p.town || p.village || p.county, p.state, p.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(', ');
  const uniq = L => { const s = new Set(); return L.filter(c => !s.has(c.t + c.id) && s.add(c.t + c.id)); };
  async function near(lat, lon, km, note) {
    const el = await overpass(`[out:json][timeout:30];nwr[leisure=golf_course](around:${Math.round(km * 1000)},${lat},${lon});out tags center 60;`, note), rad = Math.PI / 180;
    return el.map(e => { const la = e.lat != null ? e.lat : e.center && e.center.lat, lo = e.lon != null ? e.lon : e.center && e.center.lon, t = e.tags || {}; const km2 = Math.hypot((la - lat) * 111.2, (lo - lon) * 111.2 * Math.cos(lat * rad));
      return { t: e.type[0].toUpperCase(), id: e.id, name: t['name:en'] || t.name || '', where: [t['addr:city'], km2 < 100 ? (km2 / 1.609).toFixed(1) + ' mi away' : ''].filter(Boolean).join(' · '), lat: la, lon: lo, d: km2 }; }).filter(c => c.name && c.lat != null).sort((a, b) => a.d - b.d).slice(0, 25);
  }
  async function search(q, note) {
    let out = [], ok = false; const enc = encodeURIComponent(q);
    try { const j = await getJSON(`https://photon.komoot.io/api/?q=${enc}&osm_tag=leisure:golf_course&limit=15&lang=en`, 9000); ok = true;
      out = j.features.map(f => ({ t: f.properties.osm_type, id: f.properties.osm_id, name: f.properties.name || '', where: place(f.properties), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })).filter(c => c.name); } catch (e) { }
    if (!out.length) { const nom = async s => { const j = await getJSON(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(s)}&format=jsonv2&limit=10&addressdetails=1&accept-language=en`, 12000); ok = true; return j; };
      let j = []; try { j = await nom(q); if (!j.some(r => r.type === 'golf_course') && !/golf/i.test(q)) { await wait(1100); j = (await nom(q + ' golf')).concat(j); } } catch (e) { }
      out = j.filter(r => r.type === 'golf_course' && r.name).map(r => ({ t: r.osm_type[0].toUpperCase(), id: r.osm_id, name: r.name, where: place(r.address || {}), lat: +r.lat, lon: +r.lon }));
      if (!out.length && j.length) { note && note('Looking for courses near ' + (j[0].name || q) + '…'); out = await near(+j[0].lat, +j[0].lon, j[0].category === 'boundary' || j[0].category === 'place' ? 25 : 4, note); } }
    if (!ok) throw new Error('search offline'); return uniq(out);
  }
  /* ---------- courses saved with the game (tools/fetch_courses.mjs): these never need the map servers ---------- */
  let list = null; const kept = async f => { if (!list) list = getJSON('data/courses/index.json', 9000).catch(() => { list = null; return []; }); return (await list).find(f); };
  async function resolve(p, note, saw) { // a famous stop is a name and a spot: ask the map which course that is
    if (p.ref) return p.ref; if (!saw) { const K = await kept(q => q.stop === p.name); if (K) return { t: K.t, id: K.id, name: K.stop, where: p.where, lat: K.lat, lon: K.lon }; }
    const words = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(' ').filter(w => (w.length > 2 || /^\d+$/.test(w)) && !/^(golf|club|course|links|the|and|country)$/.test(w)), W = words(p.name), all = s => s.toLowerCase().split(/[^a-z0-9]+/), A = all(p.name), hit = c => words(c.name).filter(w => W.includes(w)).length, score = c => { const h = hit(c); return h ? h + (c.t === 'N' ? 0 : .3) + .1 * all(c.name).filter(w => /^(golf|club|course|links|country)$/.test(w) && A.includes(w)).length : 0; }; // a drawn boundary beats a bare point
    let L = []; try { L = await near(p.lat, p.lon, 7, note); } catch (e) { if (saw) throw e; } let c = L.slice().sort((a, b) => score(b) - score(a) || a.d - b.d)[0];
    if (!c || !score(c)) { const S = await search(p.name, note); c = S.filter(q => Math.hypot(q.lat - p.lat, q.lon - p.lon) < 1.5).sort((a, b) => score(b) - score(a))[0] || c || S[0]; L = L.concat(S); }
    if (saw) saw(L); if (!c) throw new Error('not found'); return Object.assign({}, c, { where: p.where || c.where }); }
  /* ---------- loading and trimming its map ---------- */
  function rings(e) { // closed rings of a way or multipolygon, as [lat, lon] lists; outers and inners together (filled even-odd)
    const g = a => (a || []).filter(Boolean).map(p => [p.lat, p.lon]); const shut = r => r.length > 3 && Math.abs(r[0][0] - r[r.length - 1][0]) < 2e-5 && Math.abs(r[0][1] - r[r.length - 1][1]) < 2e-5; if (e.type === 'way') { const r = g(e.geometry); return shut(r) ? [r] : []; } // an open line is not a shape: filling one floods the course
    const parts = (e.members || []).filter(m => m.type === 'way' && m.geometry).map(m => g(m.geometry)).filter(r => r.length > 1), same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7, out = [];
    while (parts.length) { let r = parts.pop(), go = true; while (go && !same(r[0], r[r.length - 1])) { go = false; for (let i = 0; i < parts.length; i++) { const p = parts[i], e1 = r[r.length - 1]; if (same(p[0], e1)) r = r.concat(p.slice(1)); else if (same(p[p.length - 1], e1)) r = r.concat(p.slice().reverse().slice(1)); else continue; parts.splice(i, 1); go = true; break; } } if (shut(r)) out.push(r); }
    return out;
  }
  const SHELF = 'gwt-courses-3', shelfKey = c => 'https://course.local/' + c.t + c.id, shelf = async () => { try { return window.caches ? await caches.open(SHELF) : null; } catch (e) { return null; } };
  async function load(c, note) { const K = await kept(q => q.t === c.t && q.id === c.id); if (K) try { return await getJSON('data/courses/' + K.file, 20000); } catch (e) { }
    const S = await shelf(); if (S) try { const h = await S.match(shelfKey(c)); if (h) { const M = await h.json(); if (M.v === 2 && Date.now() - (M.at || 0) < 90 * 864e5) return M; } } catch (e) { }
    const M = await fetchCourse(c, note); if (S && (M.holes.length || M.outline)) try { M.at = Date.now(); await S.put(shelfKey(c), new Response(JSON.stringify(M))); } catch (e) { } return M; }
  async function fetchCourse(c, note) {
    const T_ = { N: 'node', W: 'way', R: 'rel' }[c.t], cos = Math.cos(c.lat * Math.PI / 180); note && note('Finding the course on the map…');
    let s, w, n, e, outline = null; if (T_ !== 'node') { const o = (await overpass(`[out:json][timeout:30];${T_}(${c.id});out geom;`, note))[0]; outline = o && rings(o); if (outline && !outline.length) outline = null; }
    if (outline) { const p = outline.flat(); s = Math.min(...p.map(q => q[0])); n = Math.max(...p.map(q => q[0])); w = Math.min(...p.map(q => q[1])); e = Math.max(...p.map(q => q[1])); if ((n - s) * 111 > 9 || (e - w) * 111 * cos > 9) throw new Error('too big'); }
    else { s = c.lat - .013; n = c.lat + .013; w = c.lon - .013 / cos; e = c.lon + .013 / cos; }
    const pad = .0014, bb = [s - pad, w - pad / cos, n + pad, e + pad / cos].map(v => v.toFixed(5)).join(','); note && note('Pulling holes, greens, bunkers and water…');
    const el = await overpass(`[out:json][timeout:40][maxsize:134217728][bbox:${bb}];(way[golf];rel[golf];way[natural~"^(water|coastline|wood|sand|beach)$"];rel[natural=water];way[landuse=forest];way[waterway~"^(river|stream|canal)$"];way[golf_cart~"^(yes|designated)$"];);out geom;node[natural=tree];out 1500;way[building];out ids center 500;`, note);
    const clipR = (r, x0, y0, x1, y1) => { const side = [[p => p[0] >= x0, 0, x0], [p => p[0] <= x1, 0, x1], [p => p[1] >= y0, 1, y0], [p => p[1] <= y1, 1, y1]]; for (const [ok, ax, v] of side) { const o = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], A = ok(a), B = ok(b); if (A) o.push(a); if (A !== B) { const t = (v - a[ax]) / (b[ax] - a[ax]), k = 1 - ax, q = []; q[ax] = v; q[k] = Math.round((a[k] + (b[k] - a[k]) * t) * 10) / 10; o.push(q); } } r = o; if (!r.length) break; } return r; };
    const la0 = (s + n) / 2, lo0 = (w + e) / 2, kx = 111320 * Math.cos(la0 * Math.PI / 180) * YD, ky = 110950 * YD, XY = p => [Math.round((p[1] - lo0) * kx * 10) / 10, Math.round((p[0] - la0) * ky * 10) / 10]; // local yards, x east, y north
    const M = { v: 2, leaf: { n: 0, b: 0, p: 0 }, clim: null, skyline: null, id: c.t + c.id, name: c.name, where: c.where || '', lat: la0, lon: lo0, outline: outline ? outline.map(r => r.map(XY)) : null, holes: [], fair: [], green: [], tee: [], sand: [], water: [], wood: [], path: [], stream: [], coast: [], trees: [], houses: [], elev: null };
    for (const q of el) { const t = q.tags || {}, g = t.golf; { const d = [t.leaf_type, t.genus, t.species, t['genus:en'], t['species:en']].join(' ').toLowerCase(), w8 = q.type === 'node' ? 1 : 3; if (q.type === 'node' || t.natural === 'wood' || t.landuse === 'forest') { if (/palm|phoenix|washingtonia|arecaceae|cocos/.test(d)) M.leaf.p += w8; else if (/needle|pinus|picea|abies|pine|spruce|cedar|cupress/.test(d)) M.leaf.n += w8; else if (/broad|quercus|acer|betula|oak|maple|birch|eucal/.test(d)) M.leaf.b += w8; } }
      if (q.type === 'node') { M.trees.push(XY([q.lat, q.lon])); continue; } if (!q.geometry && !q.members) { if (q.center) M.houses.push(XY([q.center.lat, q.center.lon])); continue; }
      const line = () => (q.geometry || []).filter(Boolean).map(p => XY([p.lat, p.lon])), poly = k => { const r = rings(q).map(a => a.map(XY)); if (r.length) M[k].push(r); };
      if (g === 'hole') { const l = line(); if (l.length > 1) M.holes.push({ l, ref: parseInt(t.ref, 10) || 0, par: parseInt(t.par, 10) || 0, name: t.name || '', grp: t['golf:course:name'] || t['course:name'] || t['golf:course'] || '' }); }
      else if (g === 'fairway') poly('fair'); else if (g === 'green') poly('green'); else if (g === 'tee') { if (q.type === 'way') poly('tee'); } else if (g === 'bunker' || (!g && (t.natural === 'sand' || t.natural === 'beach'))) poly('sand');
      else if (/water_hazard/.test(g || '') || t.natural === 'water') poly('water'); else if (t.natural === 'coastline') M.coast.push(line()); else if (t.natural === 'wood' || t.landuse === 'forest') poly('wood');
      else if (t.waterway) M.stream.push(line()); else if (g === 'cartpath' || g === 'path' || t.golf_cart) M.path.push(line()); }
    { const a = XY([s - pad, w - pad / cos]), b = XY([n + pad, e + pad / cos]); for (const k of ['water', 'wood', 'sand']) M[k] = M[k].map(P => P.map(r => clipR(r, a[0] - 250, a[1] - 250, b[0] + 250, b[1] + 250)).filter(r => r.length > 2)).filter(P => P.length); } // big lakes and forests: keep only what is near the course
    { const pre = h => { const m = /^(.+?)\s+(?:hole\s*)?(?:no\.?\s*|#\s*)?\d+$/i.exec(h.name.trim()); return m && !/^(hole|no\.?|the)$/i.test(m[1]) ? m[1].replace(/\s+/g, ' ') : ''; }, n = {}; M.holes.forEach(h => { const p = pre(h); if (p) n[p] = (n[p] || 0) + 1; }); M.holes.forEach(h => { const p = pre(h); if (!h.grp && n[p] >= 6) h.grp = p; }); } // "Pacific Dunes Hole 5": the course is in the hole's name
    note && note('Reading the hills, climate and skyline…');
    const hills = async () => { try { const N = 10, la = [], lo = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { la.push((s - pad + (n - s + 2 * pad) * j / (N - 1)).toFixed(5)); lo.push((w - pad / cos + (e - w + 2 * pad / cos) * i / (N - 1)).toFixed(5)); }
      const j = await getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${lo}`, 9000); if (j.elevation && j.elevation.length === N * N) { const a = XY([s - pad, w - pad / cos]), b = XY([n + pad, e + pad / cos]); M.elev = { n: N, x0: a[0], y0: a[1], x1: b[0], y1: b[1], z: j.elevation.map(v => Math.round(v * YD * 10) / 10) }; } } catch (er) { } };
    const climate = async () => { try { const y = new Date().getFullYear(), j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${c.lat.toFixed(2)}&longitude=${c.lon.toFixed(2)}&start_date=${y - 2}-01-01&end_date=${y - 1}-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=UTC`, 12000), D_ = j.daily, t = Array(12).fill(0), p = Array(12).fill(0), k = Array(12).fill(0);
      D_.time.forEach((d, i) => { const m = +d.slice(5, 7) - 1, T = D_.temperature_2m_mean[i]; if (T == null) return; t[m] += T; k[m]++; p[m] += D_.precipitation_sum[i] || 0; }); if (k.every(v => v > 20)) M.clim = { t: t.map((v, i) => Math.round(v / k[i] * 10) / 10), p: p.map(v => Math.round(v / 2)) }; } catch (er) { } };
    const horizon = async () => { try { const la = [], lo = [], put = (d, a) => { la.push((la0 + d * Math.cos(a) / 111.2).toFixed(4)); lo.push((lo0 + d * Math.sin(a) / (111.2 * Math.cos(la0 * Math.PI / 180))).toFixed(4)); }; for (let a = 0; a < 24; a++) for (const d of window.ENV.KM) put(d, a * Math.PI / 12); put(0, 0);
      const j = await getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${lo}`, 9000), z = j.elevation; if (z && z.length === 97 && z.every(v => v != null)) M.skyline = window.ENV.skyline(z.slice(0, 96), z[96]); } catch (er) { } };
    await Promise.all([hills(), climate(), horizon()]);
    return M;
  }
  /* ---------- geometry ---------- */
  const inR = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const inP = (P, x, y) => P.reduce((c, r) => c !== inR(r, x, y), false), hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
  const lineD = (p, l) => { let d = 1e9; for (let i = 1; i < l.length; i++) d = Math.min(d, segD(p, l[i - 1], l[i])); return d; }, len = l => l.slice(1).reduce((s, p, i) => s + hyp(p, l[i]), 0);
  const cen = r => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return [(x0 + x1) / 2, (y0 + y1) / 2]; };
  const along = (l, d) => { for (let i = 1; i < l.length; i++) { const s = hyp(l[i], l[i - 1]); if (d <= s) return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * d / (s || 1), l[i - 1][1] + (l[i][1] - l[i - 1][1]) * d / (s || 1)]; d -= s; } return l[l.length - 1].slice(); };
  const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, seedOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 2147483646; return h + 1; };
  /* ---------- putting the holes in playing order ---------- */
  function routes(M) { // one or more rounds: resorts have several courses with the same hole numbers side by side
    const G = M.green.map(P => cen(P[0])), gd = p => G.reduce((d, g) => Math.min(d, hyp(g, p)), 1e9), inC = h => !M.outline || inP(M.outline, ...along(h.l, len(h.l) / 2));
    let H = M.holes.filter(h => len(h.l) > 45 && len(h.l) < 800); const ins = H.filter(inC); if (ins.length >= 3) { const out = H.filter(h => !ins.includes(h) && h.ref && !ins.some(q => q.ref === h.ref && q.grp === h.grp) && M.outline.some(r => h.l.some(p => inR(r, p[0], p[1]) || lineD(p, r) < 90)) && ins.some(q => q.grp === h.grp && (q.ref === h.ref - 1 || q.ref === h.ref + 1))); H = ins.concat(out.filter((h, i) => out.findIndex(q => q.ref === h.ref && q.grp === h.grp) === i)); } // a hole on a cliff or shore can sit just outside the drawn boundary
    H = H.map(h => { const l = h.l, a = gd(l[0]), b = gd(l[l.length - 1]); return a < 25 && b > 40 ? Object.assign({}, h, { l: l.slice().reverse() }) : h; });
    if (!H.length) return [];
    const by = {}; H.forEach(h => (by[h.grp] = by[h.grp] || []).push(h)); const R = [];
    for (const g in by) { let L = by[g].slice(); if (!L.some(h => h.ref)) { const o = [L.shift()]; while (L.length) { const e = o[o.length - 1].l; L.sort((a, b) => hyp(a.l[0], e[e.length - 1]) - hyp(b.l[0], e[e.length - 1])); o.push(L.shift()); } R.push({ grp: g, h: o }); continue; }
      const dup = L.some(h => h.ref && L.some(q => q !== h && q.ref === h.ref)); let guard = 0; while (L.some(h => h.ref) && guard++ < 8) { const lo = Math.min(...L.filter(h => h.ref).map(h => h.ref)); let cur = L.find(h => h.ref === lo); const o = [cur]; L.splice(L.indexOf(cur), 1);
        for (let k = lo + 1; k <= 36; k++) { const e = cur.l[cur.l.length - 1], c = L.filter(h => h.ref === k).sort((a, b) => hyp(a.l[0], e) - hyp(b.l[0], e))[0]; if (!c || (dup && hyp(c.l[0], e) > 500)) continue; o.push(c); L.splice(L.indexOf(c), 1); cur = c; }
        if (o.length >= 3 || !R.length) R.push({ grp: g, h: o }); } }
    const nm = (M.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(golf|club|course|links|the|and|country|royal)$/.test(w)), fit = r => r.h.length >= 9 ? (r.grp || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => nm.includes(w)).length : 0;
    return R.sort((a, b) => fit(b) - fit(a) || b.h.length - a.h.length).slice(0, 4);
  }
  function invent(M) { // only the outline is mapped: lay nine holes inside the real boundary, around the real water
    const O = M.outline; if (!O) return []; const r = rng(seedOf(M.id)), all = O.flat(), x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
    const ok = (p, m) => inP(O, p[0], p[1]) && O.every(q => lineD(p, q) > m), wet = p => M.water.some(P => inP(P, p[0], p[1])), want = [385, 510, 165, 400, 350, 185, 420, 525, 370], par = [4, 5, 3, 4, 4, 3, 4, 5, 4], out = []; let at = null;
    for (let k = 0; k < 9; k++) { let best = null, bs = 1e9; for (let t = 0; t < 2600; t++) { const sc = t < 1500 ? 1 : .72, a = at && t % 4 ? [at[0] + (r() - .5) * 260, at[1] + (r() - .5) * 260] : [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)], th = r() * 6.283, L = want[k] * sc * (.93 + r() * .14), b = [a[0] + Math.cos(th) * L, a[1] + Math.sin(th) * L];
        if (!ok(a, 12) || !ok(b, 24) || wet(a) || wet(b)) continue; let bad = 0; for (let i = 1; i < 8; i++) { const p = [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]; if (!inP(O, p[0], p[1])) { bad = 9; break; } for (const h of out) if (lineD(p, h.l) < 50) bad += .35; } if (bad > 8) continue;
        const s = bad * 60 + (at ? hyp(a, at) * .25 : 0) + (1 - sc) * 160; if (s < bs) { bs = s; best = [a, b]; } } if (!best) continue; out.push({ l: best, ref: out.length + 1, par: par[k], name: '', grp: '' }); at = best[1]; }
    return out.length >= 3 ? [{ grp: '', h: out, made: true }] : [];
  }
  const envOf = (M, force) => window.ENV.pick({ key: M.id, name: M.name, lat: M.lat, lon: M.lon, clim: M.clim, coast: M.coast.length > 0, leaf: M.leaf, skyline: M.skyline, force });
  const ground = M => { const E = M.elev, el = (wx, wy) => { if (!E) return 1.6 * Math.sin(wx / 90) * Math.cos(wy / 110) + 1.1 * Math.sin((wx + wy) / 57); const u = Math.max(0, Math.min(E.n - 1.001, (wx - E.x0) / (E.x1 - E.x0) * (E.n - 1))), v = Math.max(0, Math.min(E.n - 1.001, (wy - E.y0) / (E.y1 - E.y0) * (E.n - 1))), i = Math.floor(u), j = Math.floor(v), q = t => t * t * (3 - 2 * t), a = q(u - i), b = q(v - j), z = E.z, k = j * E.n + i; return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + E.n] * (1 - a) + z[k + E.n + 1] * a) * b + .7 * Math.sin(wx / 38) * Math.cos(wy / 45); }; return el; };
  /* ---------- one hole: real shapes painted into a terrain grid ---------- */
  function build(M, h, n, made, env) {
    let l = h.l, gi = -1, gd = 1e9; const end = l[l.length - 1]; M.green.forEach((P, i) => { const d = inP(P, end[0], end[1]) ? 0 : hyp(cen(P[0]), end); if (d < gd) { gd = d; gi = i; } }); const G = gd < 45 ? M.green[gi] : null, pinW = G ? cen(G[0]) : end; if (G) l = l.slice(0, -1).concat([pinW]);
    const t0 = l[0], dist = hyp(pinW, t0), F = [(pinW[0] - t0[0]) / dist, (pinW[1] - t0[1]) / dist], R = [F[1], -F[0]], L = p => [(p[0] - t0[0]) * R[0] + (p[1] - t0[1]) * R[1], (p[0] - t0[0]) * F[0] + (p[1] - t0[1]) * F[1]], total = len(l), line = l.map(L), pin = [0, dist];
    const x0 = Math.floor(Math.max(-190, Math.min(...line.map(p => p[0])) - 58)), x1 = Math.ceil(Math.min(190, Math.max(...line.map(p => p[0])) + 58)), y0 = Math.floor(Math.max(-90, Math.min(-26, Math.min(...line.map(p => p[1])) - 20))), y1 = Math.ceil(Math.max(dist + 42, Math.max(...line.map(p => p[1])) + 30)), tw = (x1 - x0) * RES, th = (y1 - y0) * RES, grid = new Uint8Array(tw * th);
    const fill = (P, t, only) => { const Q = P.map(r => r.map(L)); let a = 1e9, b = -1e9; Q.forEach(r => r.forEach(p => { a = Math.min(a, p[1]); b = Math.max(b, p[1]); })); const j0 = Math.max(0, Math.floor((a - y0) * RES)), j1 = Math.min(th - 1, Math.ceil((b - y0) * RES)); let c = 0;
      for (let j = j0; j <= j1; j++) { const y = y0 + (j + .5) / RES, xs = []; for (const r of Q) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const p = r[i], q = r[k]; if ((p[1] > y) !== (q[1] > y)) xs.push((q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]); } xs.sort((u, v) => u - v);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.round((xs[k] - x0) * RES)), e = Math.min(tw, Math.round((xs[k + 1] - x0) * RES)); i < e; i++) { const o = j * tw + i; if (!only || only.includes(grid[o])) { grid[o] = t; c++; } } } return c; };
    const stroke = (pts, w, t, only) => { for (let s = 1; s < pts.length; s++) { const a = pts[s - 1], b = pts[s], i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - w - x0) * RES)), i1 = Math.min(tw - 1, Math.ceil((Math.max(a[0], b[0]) + w - x0) * RES)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - w - y0) * RES)), j1 = Math.min(th - 1, Math.ceil((Math.max(a[1], b[1]) + w - y0) * RES));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * tw + i, x = x0 + (i + .5) / RES, y = y0 + (j + .5) / RES; if (only && !only.includes(grid[o])) continue; if (segD([x, y], a, b) < w * (.9 + .1 * Math.sin(x / 13) + .08 * Math.sin(y / 17))) grid[o] = t; } } };
    const r = rng(seedOf(M.id) % 99991 + n * 37), mid = Math.max(...line.map(p => Math.abs(p[0])));
    if (M.outline) fill(M.outline, ROUGH); else grid.fill(ROUGH); stroke(line, 38, ROUGH, [D]);
    const fw = M.fair.reduce((c, P) => c + fill(P, FAIR), 0), onLine = [.35, .5, .65, .8].filter(f => { const p = along(line, total * f), o = Math.floor((p[1] - y0) * RES) * tw + Math.floor((p[0] - x0) * RES); return grid[o] === FAIR; }).length; void fw; void mid;
    if (total > 235 && !onLine) { const a = along(line, Math.min(95, total * .3)), pts = [a]; let d = 0; for (let i = 1; i < line.length; i++) { d += hyp(line[i], line[i - 1]); if (d > Math.min(95, total * .3) && d < total - 28) pts.push(line[i]); } pts.push(along(line, total - 26)); stroke(pts, 16, FAIR, [ROUGH]); } else if (total <= 235 && !onLine) stroke([along(line, total - 34), along(line, total - 16)], 9, FAIR, [ROUGH]);
    M.stream.forEach(s => stroke(s.map(L), 2.2, WATER)); M.water.forEach(P => fill(P, WATER));
    if (M.coast.length) { const S = []; M.coast.forEach(c => { const q = c.map(L); for (let i = 1; i < q.length; i++) S.push([q[i - 1], q[i]]); }); const st = 6; // land lies left of a coastline, sea right
      for (let j = 0; j < th; j += st) for (let i = 0; i < tw; i += st) { const p = [x0 + (i + st / 2) / RES, y0 + (j + st / 2) / RES]; let d = 1e9, sg = 0; for (const [a, b] of S) { const q = segD(p, a, b), sl = hyp(a, b) || 1, cr = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / sl; if (q < d - 1e-6 || (q < d + 1e-6 && Math.abs(cr) > Math.abs(sg))) { d = q; sg = cr; } }
        if (sg < 0) for (let v = j; v < Math.min(th, j + st); v++) for (let u = i; u < Math.min(tw, i + st); u++) grid[v * tw + u] = WATER; } }
    M.sand.forEach(P => fill(P, SAND)); M.path.forEach(p => stroke(p.map(L), 1.4, PATH, [D, ROUGH, FAIR, SAND]));
    M.tee.forEach(P => fill(P, TEE, [D, ROUGH, FAIR])); stroke([[0, -4], [0, 4]], 9, ROUGH, [D, WATER, SAND]); for (let y = -4.5; y < 4.5; y += .5) for (let x = -5.5; x < 5.5; x += .5) grid[Math.floor((y - y0) * RES) * tw + Math.floor((x - x0) * RES)] = TEE;
    let gr = [13, 13]; const GL = G ? G.map(q => q.map(L)) : null; // green complex: collar, then the mapped putting surface
    if (GL) { const xs = GL[0].map(p => p[0]), ys = GL[0].map(p => p[1]); gr = [Math.max(7, (Math.max(...xs) - Math.min(...xs)) / 2), Math.max(7, (Math.max(...ys) - Math.min(...ys)) / 2)]; }
    for (let j = Math.max(0, Math.floor((dist - gr[1] - 9 - y0) * RES)); j < Math.min(th, (dist + gr[1] + 9 - y0) * RES); j++) for (let i = Math.max(0, Math.floor((-gr[0] - 9 - x0) * RES)); i < Math.min(tw, (gr[0] + 9 - x0) * RES); i++) { const x = x0 + (i + .5) / RES, y = y0 + (j + .5) / RES, o = j * tw + i;
      let d; if (GL) d = inP(GL, x, y) ? -1 : lineD([x, y], GL[0]); else d = (Math.hypot(x / gr[0], (y - dist) / gr[1]) - 1) * Math.min(...gr); if (d < 0) grid[o] = GREEN; else if (d < 2.2 && grid[o] !== SAND && grid[o] !== WATER) grid[o] = FRINGE; else if (d < 7 && grid[o] === D) grid[o] = ROUGH; }
    M.green.forEach((P, i) => { if (i !== gi || !G) fill(P, FAIR, [ROUGH, FAIR, D]); });
    const at = (x, y) => { const i = Math.floor((x - x0) * RES), j = Math.floor((y - y0) * RES); return i < 0 || j < 0 || i >= tw || j >= th ? 255 : grid[j * tw + i]; };
    // hills: smooth cubic-ish read of the elevation samples
    const el = ground(M);
    const wld = (x, y) => [t0[0] + R[0] * x + F[0] * y, t0[1] + R[1] * x + F[1] * y], hw = Math.floor((x1 - x0) / 5) + 2, hh = Math.floor((y1 - y0) / 5) + 2, H = []; for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) H.push(el(...wld(x0 + i * 5, y0 + j * 5)));
    const rim = H.filter((_, k) => k % hw === 0 || k % hw === hw - 1 || k < hw || k >= hw * (hh - 1)).sort((a, b) => a - b), base = rim[rim.length >> 1], gz = el(...pinW) - base; let sl = [(el(...wld(9, dist)) - el(...wld(-9, dist))) / 18, (el(...wld(0, dist + 9)) - el(...wld(0, dist - 9))) / 18]; const m = Math.hypot(...sl), k0 = m < .006 ? .008 / (m || 1) : Math.min(1, .02 / m); sl = m ? sl.map(v => v * k0) : [0, .008];
    // trees: mapped ones, woods, then a natural scatter along the edges
    const trees = [], free = (x, y, d) => trees.every(t => Math.hypot(t[0] - x, t[1] - y) > d) && Math.hypot(x, y) > 14 && Math.hypot(x, y - dist) > Math.max(...gr) + 6 && lineD([x, y], line) > 11, add = (x, y, d) => { if (trees.length < 90 && x > x0 + 2 && x < x1 - 2 && y > y0 + 2 && y < y1 - 2 && [D, ROUGH].includes(at(x, y)) && free(x, y, d)) trees.push([x, y, 2 + r() * 1.5, env.trees[Math.floor(r() * env.trees.length)]]); };
    M.trees.forEach(p => { const q = L(p); add(q[0], q[1], 3); }); const W_ = M.wood.map(P => P.map(q => q.map(L))); for (let k = 0; k < 700 && W_.length; k++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0); if (W_.some(P => inP(P, x, y))) add(x, y, 7); }
    const few = env.n; for (let k = 0; k < 500 && trees.length < few; k++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0); if (lineD([x, y], line) > 27) add(x, y, 9); }
    const houses = []; M.houses.forEach(p => { const q = L(p); if (at(...q) === D && houses.length < 40 && houses.every(a => hyp(a, q) > 11) && lineD(q, line) > 34) houses.push(q); });
    const par = h.par >= 3 && h.par <= 6 ? h.par : total < 235 ? 3 : total < 475 ? 4 : 5, aim = par === 3 ? pin : along(line, Math.min(218, total * .72)), aims = [{ x: aim[0], y: aim[1], tag: 'safe' }]; if (par > 3) for (let d = 120; d < total - 30; d += 60) { const p = along(line, d); aims.push({ x: p[0], y: p[1], tag: 'fair' }); }
    let hz = null; const step = q => { for (let d = 40; d < total - 10 && !hz; d += 12) { const p = along(line, d); for (const o of [0, 12, -12, 24, -24]) if (at(p[0] + o, p[1]) === q) { hz = [p[0] + o, p[1]]; break; } } }; step(WATER); let hn = 'WATER'; if (!hz) { step(SAND); hn = 'BUNKER'; } if (!hz) { hz = along(line, total * .55); hn = par === 3 ? 'SHORT' : 'LANDING'; }
    const bow = line.reduce((b, p) => Math.abs(p[0]) > Math.abs(b) ? p[0] : b, 0), nick = hn === 'WATER' && par === 3 ? 'Splash Zone' : par === 3 ? (total < 135 ? 'Shorty' : total > 200 ? 'Long Iron' : 'One Shot') : Math.abs(bow) > 16 ? (bow > 0 ? 'Dogleg Left' : 'Dogleg Right') : hn === 'WATER' ? 'Water Works' : par >= 5 ? 'Long Haul' : total < 330 ? 'Go For It' : 'Straightaway'; // a line bowed right of tee-to-pin turns left
    return { n, name: (h.name || nick).toUpperCase().slice(0, 22), par, blurb: made ? 'Our own routing inside the real course.' : 'Real layout from the map.', pin, bounds: [x0, y0, x1, y1], teeAim: aim, aims, hazard: { name: hn, x: hz[0], y: hz[1] }, green: { c: pin, r: gr, a: 0, z: gz, s: sl }, trees, shrubs: [], houses, hw, h: H.map(v => (v - base) * 10), raw: grid, world: true, env, bearing: Math.atan2(F[0], F[1]), len: Math.round(total), at: [t0[0], t0[1], base], line: l };
  }
  function holes(M, k = 0, force) { const E = envOf(M, force); let R = routes(M), made = false; if (!R.length) { R = invent(M); made = true; } if (!R.length) return { rounds: [], holes: [], made }; const pick = R[Math.min(k, R.length - 1)], vs = pick.h.slice(0, 18).map((h, i) => build(M, h, i + 1, made, E)); const all = window.WHOLE.fromMap(M, vs, E, ground(M), seedOf(M.id) % 99991 + 5); return { all, rounds: R.map((q, i) => ({ name: q.grp || (i ? 'Course ' + 'ABCD'[i] : ''), main: i === 0, n: Math.min(18, q.h.length) })), made, holes: vs, env: E }; }
  const saved = async () => { await kept(() => 0); return list ? await list : []; };
  return { saved, search, near, resolve, load, fetchCourse, routes, holes };
})();
