'use strict';
/* GOLFFELLAS · World Tour: online rooms (Firebase Realtime Database, anonymous sign-in). Only the wire lives here; the game side is the "online" block in game.js.
   A room: host, state (lobby/play), cfg (course and set-up, JSON), seats/<golfer number> {uid,name,cpu}, on/<uid> (true = course loaded), turns/<n> {i: golfer number, d: JSON}.
   turns is a list that only grows: every shot, spin and result in order, so a phone that drops out can read it back and catch up. Everything read here was written by another phone: check it. */
window.NET = (() => {
  const CFG = window.NET_CFG, AZ = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MINE = 'gwt:netRooms'; let db = null, uid = null, boot = null, R = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('offline')); }; document.head.appendChild(s); });
  const within = (p, ms, why = 'offline') => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(why)), ms))]);
  const mine = v => { try { if (v) localStorage.setItem(MINE, JSON.stringify(v)); return JSON.parse(localStorage.getItem(MINE)) || []; } catch (e) { return v || []; } };
  function init() { return boot || (boot = (async () => { if (!CFG) throw new Error('off'); for (const f of ['app', 'auth', 'database']) await script('vendor/firebase/firebase-' + f + '-compat.js');
    if (!firebase.apps.length) firebase.initializeApp(CFG); const A = firebase.auth(); await within(new Promise(ok => { const un = A.onAuthStateChanged(u => { un(); ok(u); }); }), 9000);
    if (!A.currentUser) await within(A.signInAnonymously(), 15000); uid = A.currentUser.uid; db = firebase.database(); return uid; })().catch(e => { boot = null; throw e; })); }
  const clean = c => String(c || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5), room = c => db.ref('rooms/' + c), json = s => { try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
  const turn = s => { const v = s.val(), d = v && json(v.d); return d && Number.isInteger(v.i) ? Object.assign(d, { i: v.i }) : { t: 'bad', i: -1 }; };
  async function create(cfg) { await init(); const old = mine(); for (const c of old) room(c).remove().catch(() => { }); // a phone keeps one room at a time, so old rounds don't pile up
    for (let k = 0; k < 6; k++) { const c = [...crypto.getRandomValues(new Uint8Array(5))].map(b => AZ[b & 31]).join(''); if ((await within(room(c).once('value'), 12000)).exists()) continue;
      await within(room(c).set({ host: uid, at: firebase.database.ServerValue.TIMESTAMP, state: 'lobby', cfg: JSON.stringify(cfg) }), 12000); mine([c]); return open(c); } throw new Error('busy'); }
  async function open(code) { await init(); code = clean(code); if (code.length !== 5) throw new Error('code'); leave(); const s = await within(room(code).once('value'), 12000); if (!s.exists()) throw new Error('none');
    const v = s.val(), ref = room(code), r = R = { code, ref, host: v.host, me: uid, isHost: v.host === uid, state: v.state, cfg: json(v.cfg) || {}, seats: v.seats || {}, on: v.on || {}, log: [], conn: true, ready: false, cb: null, offs: [] };
    const hear = (q, ev, fn) => { q.on(ev, fn, () => { }); r.offs.push(() => q.off(ev, fn)); }, tell = k => { if (R === r && r.cb) r.cb(k); }, list = o => { const out = {}; for (const k in o || {}) if (o[k]) out[k] = o[k]; return out; };
    s.child('turns').forEach(q => { r.log[+q.key] = turn(q); });
    hear(ref.child('turns'), 'child_added', q => { if (r.log[+q.key]) return; r.log[+q.key] = turn(q); tell('turn'); }); hear(ref.child('turns'), 'child_changed', q => { r.log[+q.key] = turn(q); tell('turn'); });
    hear(ref.child('turns'), 'child_removed', q => { if (+q.key < r.log.length) r.log.length = +q.key; });
    hear(ref.child('cfg'), 'value', q => { if (!q.exists()) { tell('gone'); return; } r.cfg = json(q.val()) || {}; tell('cfg'); }); hear(ref.child('seats'), 'value', q => { r.seats = list(q.val()); tell('seats'); });
    hear(ref.child('on'), 'value', q => { r.on = {}; q.forEach(z => { r.on[z.key] = z.val() === true; }); tell('on'); }); hear(ref.child('state'), 'value', q => { if (!q.exists() || q.val() === r.state) return; r.state = q.val(); tell('state'); });
    const here = ref.child('on/' + uid); hear(db.ref('.info/connected'), 'value', q => { r.conn = q.val() === true; if (r.conn) { here.onDisconnect().remove(); here.set(r.ready).catch(() => { }); } tell('conn'); }); r.here = here; return r; }
  const ready = v => { if (!R) return; R.ready = v; R.here.set(v).catch(() => { }); };
  const seat = (i, v) => R.ref.child('seats/' + i).set(v);
  /* add to the list; the server refuses it if another phone wrote that number first or the golfer isn't ours */
  function push(i, d) { const n = R.log.length, r = R; const p = r.ref.child('turns/' + n).set({ i, d: JSON.stringify(d) }); if (!r.log[n]) r.log[n] = Object.assign({}, d, { i }); return p; }
  const start = cfg => R.ref.update({ cfg: JSON.stringify(cfg), turns: null, state: 'play', at: firebase.database.ServerValue.TIMESTAMP }), again = () => { const c = Object.assign({}, R.cfg); delete c.ord; delete c.winds; return R.ref.update({ turns: null, state: 'lobby', cfg: JSON.stringify(c) }); }, setCfg = cfg => R.ref.child('cfg').set(JSON.stringify(cfg));
  function leave(close) { const r = R; if (!r) return; R = null; r.offs.forEach(f => f()); r.here.onDisconnect().cancel(); if (close && r.isHost) { r.ref.remove().catch(() => { }); mine([]); return; }
    if (r.state === 'lobby') for (const k in r.seats) if (r.seats[k].uid === uid) r.ref.child('seats/' + k).remove().catch(() => { }); r.here.remove().catch(() => { }); }
  return { on: !!CFG, init, create, open, ready, seat, push, start, again, setCfg, leave, clean, get R() { return R; }, get uid() { return uid; } };
})();
