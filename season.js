'use strict';
/* GOLFFELLAS · World Tour: season mode rules. A season is a run of stops around the world with points for the whole crew.
   You play each stop with a small group; everyone else's round is simulated from how the computer golfers really score. No drawing here: game.js shows the screens. */
window.SEASON = (() => {
  const KEY = 'gwt:season', HALL = 'gwt:seasonHall', PTS = [100, 70, 50, 40, 32, 26, 20, 15, 10, 5, 3, 2, 1], X = { open: 1, stop: 1, major: 2, final: 3 };
  const FORM = { Max: -.28, Pablo: -.06, Eric: -.03, Jerald: -.03, 'Big Jesse': 0, Brandon: .02, Weezy: .02, 'Lil Jesse': .09, Load: .12, Matt: .12, Allen: .2, Christian: -.12, Joel: -.52, Zach: .12, Curtis: -.18 }; // strokes per hole against the crew's average, measured over full rounds
  const rng = s => { s = s % 2147483646 + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }, seedOf = t => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 2147483646; return h; };
  const gap = (a, b) => { const r = Math.PI / 180, d = (b.lon - a.lon) * r; return Math.acos(Math.max(-1, Math.min(1, Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos(d)))); };
  const kindAt = (k, n) => k === 0 ? 'open' : k === n - 1 ? 'final' : (n > 6 ? [3, 6] : [2]).includes(k) ? 'major' : 'stop';
  function make({ humans, len, holes, home, stops, seed }) { // home first, then stops spread over the globe, flown in a sensible order
    const r = rng(seed), pool = stops.slice(), pick = []; while (pick.length < len - 1 && pool.length) { let best = null, bs = -1; for (let t = 0; t < 4; t++) { const p = pool[Math.floor(r() * pool.length)], d = Math.min(...[home, ...pick].map(q => gap(p, q))); if (d > bs) { bs = d; best = p; } } pick.push(best); pool.splice(pool.indexOf(best), 1); }
    const order = []; let at = home; while (pick.length) { pick.sort((a, b) => gap(at, a) - gap(at, b)); at = pick.shift(); order.push(at); }
    const ev = [Object.assign({ home: true }, home), ...order].map((p, k, L) => ({ name: p.name, where: p.where, lat: p.lat, lon: p.lon, home: !!p.home, kind: kindAt(k, L.length) }));
    return { v: 1, id: seed, at: Date.now(), humans, holes, ev, k: 0, res: [] }; }
  const label = (S, k) => { const e = S.ev[k], n = S.ev.slice(0, k + 1).filter(q => q.kind === e.kind).length; return e.kind === 'open' ? 'Season opener' : e.kind === 'final' ? 'Tour final' : e.kind === 'major' ? 'Major' + (S.ev.filter(q => q.kind === 'major').length > 1 ? ' ' + n : '') : 'Stop ' + (k + 1); };
  function sim(S, k, name, pars) { // one golfer's whole round, the same every time it is asked for
    const r = rng(seedOf(S.id + '|' + k + '|' + name + '|' + S.ev[k].name)), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.28318 * r()); for (let i = 0; i < 5; i++) r(); const day = g() * .16;
    return pars.map(p => Math.max(p === 3 ? 2 : p - 2, Math.min(p + 4, p + Math.round(.235 + (FORM[name] || 0) + day + g() * .84)))); }
  const RARE = { Joel: .28 }, plays = (S, k, n) => { if (!RARE[n] || S.humans.includes(n)) return true; const r = rng(seedOf(S.id + '|' + k + '|' + n + '|in')); for (let i = 0; i < 6; i++) r(); return r() < RARE[n]; }; // some of the crew only turn up now and then
  const rank = rows => { rows.sort((a, b) => (b.won ? 1 : 0) - (a.won ? 1 : 0) || a.rel - b.rel); rows.forEach((q, i) => { q.pos = q.won ? 1 : rows.findIndex(z => !z.won && z.rel === q.rel) + 1; }); return rows; }; // the group's winner takes a tie for first; other ties share a place
  function board(S, k, played, names, pars, thru, winner) { // played: { name: [scores] }
    const sum = a => a.slice(0, thru).reduce((x, y) => x + (y || 0), 0), par = sum(pars), lone = names.filter(n => played[n] || plays(S, k, n)).map(n => { const s = played[n] || sim(S, k, n, pars), t = sum(s); return { name: n, tot: t, rel: t - par, sim: !played[n] }; });
    if (winner) { const w = lone.find(q => q.name === winner), lo = Math.min(...lone.map(q => q.rel)); if (w && w.rel === lo) w.won = true; } return rank(lone); }
  function finish(S, k, rows) { if (S.res[k]) return S.res[k]; const m = X[S.ev[k].kind], out = rows.map(q => ({ name: q.name, tot: q.tot, rel: q.rel, pos: q.pos, pts: (PTS[q.pos - 1] || 0) * m })); S.res[k] = out; S.k = k + 1; return out; }
  function table(S, names, upto = S.res.length) { const rows = names.map(n => { const L = S.res.slice(0, upto).map(b => b.find(q => q.name === n)).filter(Boolean); return { name: n, pts: L.reduce((a, q) => a + q.pts, 0), wins: L.filter(q => q.pos === 1).length, last: L.length ? L[L.length - 1].pos : 99 }; });
    const same = (a, b) => a.pts === b.pts && a.wins === b.wins && a.last === b.last; rows.sort((a, b) => b.pts - a.pts || b.wins - a.wins || a.last - b.last); rows.forEach(q => { q.pos = rows.findIndex(z => same(z, q)) + 1; }); return rows; }
  function rivals(S, names) { const T = table(S, names), need = Math.max(0, 3 - S.humans.length), r = rng(S.id + S.k * 977), me = Math.min(...S.humans.map(h => T.findIndex(q => q.name === h))), free = T.map((q, i) => ({ n: q.name, d: S.k ? Math.abs(i - me) + (i > me ? .5 : 0) : r() })).filter(q => !S.humans.includes(q.n) && plays(S, S.k, q.n)); return free.sort((a, b) => a.d - b.d).slice(0, need).map(q => q.n); } // your group: whoever is closest to you in points
  const left = S => S.ev.slice(S.k).reduce((a, e) => a + X[e.kind] * PTS[0], 0);
  return { KEY, HALL, PTS, X, RARE, plays, make, label, sim, board, finish, table, rivals, left };
})();
