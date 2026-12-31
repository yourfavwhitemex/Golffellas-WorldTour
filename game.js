'use strict';
/* GOLFFELLAS World Tour: play any golf course on Earth. Grown from GOLFFELLAS, Cart Path Only: Arizona. */
{
let W = 512, H = 288, OY = 0, HC = 130; const PH = 288, HC0 = 130, FOCAL = 300, DEG = Math.PI / 180, PICKUP = 12;
/* World units are METERS. Course layouts are authored in yards (HOLES_YD) and converted once; the HUD speaks yards and feet. */
const U = .9144, yd = v => v * U, toYd = m => m / U, toFt = m => m / U * 3;
const GRAV = 10.7 * U, WIND_K = .055 * U, RES = 2, TPM = RES / U, CHIP_MAX = 45 * U; // RES: texels per yard while building; TPM: texels per meter
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), sx), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), sx), sy); }
const rgb = (r, g, b) => ((255 << 24) | (clamp(b | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(r | 0, 0, 255)) >>> 0;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
let TINT = [1, 1, 1];
const shade = (c, k) => rgb(c[0] * k * TINT[0], c[1] * k * TINT[1], c[2] * k * TINT[2]);
const angDiff = a => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
const SKEY = 'gwt:settings', TKEY = 'gwt:cup-v2';
const RM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
const settings = Object.assign({ sfx: true, music: true, mute: false, reduce: RM, optFly: true, optLot: true, optVoice: true, optItems: true, liveSky: true, light: true }, store.get(SKEY, {}));
const saveSettings = () => store.set(SKEY, settings);

/* Aura Clash's effects can ask for a tiny negative arc radius on the frame a control shrinks away; clamp instead of throwing. */
{ const arc0 = CanvasRenderingContext2D.prototype.arc; CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...k) { return arc0.call(this, x, y, Math.max(0, r), ...k); }; }
/* ---------- audio ---------- */
const Snd = {
  ctx: null, sfx: null, mus: null, step: 0, next: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.sfx = this.ctx.createGain(); this.sfx.connect(this.ctx.destination);
      this.mus = this.ctx.createGain(); this.mus.connect(this.ctx.destination); if (this.open) this.trackInit(); this.apply(); this.setEnv(this.env); this.next = this.ctx.currentTime + .1; setInterval(() => this.sched(), 90);
    } catch (e) { this.ctx = null; }
  },
  apply() { if (!this.ctx) return; const m = settings.mute ? 0 : 1; this.sfx.gain.value = settings.sfx ? .5 * m : 0; this.mus.gain.value = settings.music ? (this.amb ? .05 : .14) * m : 0; this.trackSync(); if (this.ambG) this.ambG.gain.value = this.amb && !settings.mute && settings.sfx ? .22 : 0; if (this.windG) this.setEnv(this.env); },
  /* Soundtrack: the Blue Note live set, cut into its 16 songs (tools/cut_mix.py). They play in random order: every song once before any comes round again, even across visits. Opening the game drops in at a random spot. */
  track: null, trackOk: false, open: false, // open: loading is done, so music may play
  /* As soon as loading ends. Browsers can refuse sound until the first tap: 'blocked' tells the loading screen to ask for one. */
  async musicStart() { this.open = true; this.trackInit(); const a = this.track; if (!a || !settings.music || settings.mute || G.mute || document.hidden) return 'off'; a.volume = .55; return Promise.race([a.play().then(() => 'on', e => e && e.name === 'NotAllowedError' ? 'blocked' : 'off'), new Promise(q => setTimeout(q, 900, 'slow'))]); },
  TRACKS: 16, no: 0, bad: 0, // no: which song is on; bad: songs in a row that would not load
  trackInit() { if (this.track) return; const a = new Audio(), sv = store.get('gwt:track', null) || {}; a.preload = 'auto'; this.track = a; this.bag = (Array.isArray(sv.bag) ? sv.bag : []).filter((v, i, L) => Number.isInteger(v) && v >= 0 && v < this.TRACKS && L.indexOf(v) === i); this.no = Number.isInteger(sv.i) ? sv.i : -1; this.trackDraw();
    a.addEventListener('playing', () => { this.trackOk = true; this.bad = 0; }); a.addEventListener('ended', () => this.trackGo(1)); a.addEventListener('error', () => { this.trackOk = false; if (++this.bad < 3) setTimeout(() => this.trackGo(1), 1500); });
    let drop = Math.random() * .75; a.addEventListener('loadedmetadata', () => { if (drop && isFinite(a.duration)) a.currentTime = a.duration * drop; drop = 0; }); // the game opens somewhere inside a song; the ones after it start at the top
    this.trackLoad();
    document.addEventListener('visibilitychange', () => this.trackSync()); },
  trackLoad() { this.track.src = 'music/track-' + String(this.no + 1).padStart(2, '0') + '.mp3'; const l = $('#trkNo'); if (l) l.textContent = `Song ${this.no + 1} of ${this.TRACKS}`; },
  bag: [], past: [], at: -1, // bag: songs still to come; past: what played this visit, so the back button works
  trackDraw() { if (!this.bag.length) { const L = [...Array(this.TRACKS).keys()]; for (let i = L.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [L[i], L[k]] = [L[k], L[i]]; } if (L[L.length - 1] === this.no) L.unshift(L.pop()); this.bag = L; } // never the same song twice in a row
    this.no = this.bag.pop(); this.past.push(this.no); this.at = this.past.length - 1; store.set('gwt:track', { i: this.no, bag: this.bag }); },
  trackGo(d) { if (!this.track) return; if (d < 0) { if (this.at > 0) this.no = this.past[--this.at]; } else if (this.at < this.past.length - 1) this.no = this.past[++this.at]; else this.trackDraw(); this.trackLoad(); this.trackSync(); },
  trackSync() { const a = this.track; if (!a || !this.open) return; const on = settings.music && !settings.mute && !G.mute && !document.hidden;
    a.volume = this.amb ? .18 : .55; if (on && a.paused) a.play().catch(() => { }); else if (!on && !a.paused) a.pause(); },
  ambStart() { if (!this.ctx) return; this.amb = true; this.trackSync(); if (this.windG) this.setEnv(this.env); if (!this.ambG) { const c = this.ctx, n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); let v = 0; for (let i = 0; i < n; i++) { v = v * .985 + (Math.random() * 2 - 1) * .1; a[i] = v; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; this.ambG = c.createGain(); s.connect(f); f.connect(this.ambG); this.ambG.connect(c.destination); s.start(); } this.apply(); },
  ambStop() { setTimeout(() => { if (this.windG) this.setEnv(this.env); }, 1750); if (!this.ctx || !this.ambG) { this.amb = false; this.trackSync(); return; } const g = this.ambG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 1.6); this.amb = false; this.trackSync(); setTimeout(() => this.apply(), 1700); },
  tone(f, d, type = 'square', v = .2, slide = 0, at = 0, out) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out || this.sfx); o.start(t); o.stop(t + d + .02);
  },
  noise(d, v, f0, f1, at = 0, out) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.Q.value = 1.2;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    s.connect(fl); fl.connect(g); g.connect(out || this.sfx); s.start(t);
  },
  smp: {}, loadSamples() { if (this.smpLoading || !this.ctx) return; this.smpLoading = true; // special-move stings: Aura Clash UI samples (MIT), crushed to lo-fi mono
    ['sp-arm', 'sp-fire', 'sp-off', 'sp-tilt', 'sp-kick', 'sp-check', 'k-pickup', 'k-boost', 'k-super', 'k-item', 'k-count', 'k-go', 'k-crash', 'k-bump', 'k-door', 'k-cactus', 'k-path', 'k-medal', 'hap-drop', 'hap-land', 'hap-win', 'hap-shine', 'hap-start', 'hap-select', 'hap-score', 'hap-check'].forEach(k => fetch('sfx/' + k + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => this.ctx.decodeAudioData(a)).then(b => { this.smp[k] = b; }).catch(() => {})); },
  loadAura() { if (this.auraLoaded || !this.ctx) return; this.auraLoaded = true; [['aLv1', 'lv1-ignite'], ['aLv2', 'lv2-overclock'], ['aLv3', 'lv3-max']].forEach(([k, f]) => fetch('vendor/aura-clash/sounds/' + f + '.wav').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => this.ctx.decodeAudioData(a)).then(b => { this.smp[k] = b; }).catch(() => {})); },
  sample(k, v = .7) { const b = this.smp[k]; if (!b) return false; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = v; s.connect(g); g.connect(this.sfx); s.start(); return true; },
  play(n) {
    if (!this.ctx || !settings.sfx || settings.mute || G.mute) return; this.loadSamples(); this.loadAura();
    const SM = { spArm: 'sp-arm', spFire: 'sp-fire', spOff: 'sp-off', spTilt: 'sp-tilt', spKick: 'sp-kick', spCheck: 'sp-check', // Kenney Digital Audio + Impact Sounds (CC0)
      pickup: 'k-pickup', boost: 'k-boost', super: 'k-super', kitem: 'k-item', dcount: 'k-count', dgo: 'k-go', crash: 'k-crash', bump: 'k-bump', door: 'k-door', cactus: 'k-cactus', path: 'k-path', medal: 'k-medal', hapDrop: 'hap-drop', hapLand: 'hap-land', hapWin: 'hap-win', hapShine: 'hap-shine', hapStart: 'hap-start', hapSel: 'hap-select', hapScore: 'hap-score', hapCheck: 'hap-check' }; // HAP 8-Bit SFX (Hunter Audio Production)
    if ((n === 'aLv1' || n === 'aLv2' || n === 'aLv3') && this.sample(n, .55)) return; if (n === 'aLv1' || n === 'aLv2' || n === 'aLv3') n = 'lock';
    if (SM[n] && this.sample(SM[n], n === 'crash' || n === 'bump' ? .55 : .7)) return; n = ({ hapDrop: 'swoosh', hapLand: 'clack', hapWin: 'pickup', hapShine: 'pickup', hapStart: 'start', hapSel: 'lock', hapScore: 'cheer', hapCheck: 'par', super: 'boost', kitem: 'spArm', dcount: 'tick', dgo: 'cheer', crash: 'clack', bump: 'clack', door: 'ui', medal: 'par' })[n] || n;
    const T = this.tone.bind(this), N = this.noise.bind(this);
    ({ ui: () => { N(.018, .45, 3600, 2200); T(170, .05, 'triangle', .32, -60); T(1240, .022, 'square', .05); }, // keycap clack
      hover: () => T(1760, .022, 'square', .035), pop: () => { T(520, .06, 'square', .09, 380); T(988, .06, 'square', .07, 0, .05); }, back: () => { T(740, .06, 'square', .09, -320); T(440, .07, 'square', .07, -160, .05); },
      swoosh: () => N(.2, .16, 700, 2600), club: () => { T(2637, .14, 'triangle', .11); T(3520, .09, 'triangle', .06, 0, .012); N(.02, .14, 6500, 4500); },
      clap: () => { for (let i = 0; i < 34; i++) { const a = Math.random() ** .7 * 1.5; N(.028, (.12 + Math.random() * .16) * (1 - a / 1.9), 1400 + Math.random() * 900, 900, a); } },
      groan: () => { [196, 233, 262, 311].forEach((f, i) => T(f, .85, 'sawtooth', .035, -70, i * .02)); N(.7, .05, 700, 300); },
      chirp: () => { const b = 2600 + Math.random() * 1200, n = 3 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) T(b + Math.random() * 500, .05, 'sine', .045, (Math.random() < .5 ? 1 : -1) * 900, i * .085); },
      hawk: () => { T(2100, .75, 'sawtooth', .022, -900); T(2160, .75, 'sine', .03, -950); N(.7, .025, 3000, 1500); },
      engine: () => { for (let i = 0; i < 10; i++) T(70 + i * 4, .07, 'sawtooth', .12 - i * .008, 10, i * .07); },
      tick: () => T(1320, .03, 'square', .06), pickup: () => { [660, 880, 1320].forEach((f, i) => T(f, .07, 'square', .09, 0, i * .055)); },
      lighter: () => { N(.05, .3, 5000, 3000); N(.5, .1, 1800, 700, .12); T(90, .4, 'sawtooth', .02, 0, .12); }, start: () => T(440, .08, 'square', .1, 220), lock: () => T(660, .07, 'square', .12),
      whoosh: () => N(.22, .35, 500, 3000), boost: () => { N(.6, .3, 300, 2400); T(70, .6, 'sawtooth', .18, 160); T(140, .5, 'square', .06, 300, .05); }, hit: () => { N(.025, .6, 5000, 2500); T(2100, .035, 'square', .18, -1500); T(140, .09, 'triangle', .4, -60); }, putt: () => { T(900, .05, 'triangle', .25, -300); N(.02, .2, 3000, 2000); },
      path: () => { T(2400, .03, 'square', .2, -1700); T(1600, .05, 'square', .12, -900, .03); N(.05, .35, 4000, 2500); T(90, .08, 'triangle', .35, -40); },
      winner: () => { setTimeout(() => this.play('clap'), 500); setTimeout(() => this.play('clap'), 1300); [392, 523, 659, 784].forEach((f, i) => T(f, .16, 'square', .16, 0, i * .11)); [523, 659, 784, 1046].forEach(f => T(f, .9, 'triangle', .12, 0, .5)); T(1046, .9, 'square', .08, 0, .5); N(.6, .12, 8000, 3000, .5); },
      bark: () => { T(520, .07, 'sawtooth', .2, -200); T(480, .08, 'sawtooth', .18, -220, .12); }, alarm: () => [0, .12, .24].forEach(a => T(1300, .08, 'square', .06, 0, a)), step: () => N(.03, .06, 1800, 900), rattle: () => [0, .05, .1, .16].forEach((a, i) => T(900 + i * 140, .04, 'square', .07, 0, a)),
      splash: () => { N(.45, .3, 1400, 260); N(.3, .16, 3200, 900, .06); T(520, .16, 'sine', .14, -380, .03); T(760, .1, 'sine', .08, -420, .16); }, land: () => N(.1, .25, 400, 150), sand: () => { N(.35, .35, 900, 200); N(.12, .2, 2500, 800, .02); }, clack: () => T(1500, .04, 'square', .12, -600), bank: () => { T(1700, .05, 'square', .16, -900); T(1200, .05, 'square', .1, -500, .07); },
      leaf: () => N(.25, .3, 2500, 900), cup: () => { [0, .06, .11, .15].forEach((a, i) => T(1200 - i * 160, .04, 'square', .12, 0, a)); T(180, .25, 'triangle', .4, -90, .2); N(.08, .2, 600, 200, .2); },
      cheer: () => { [523, 659, 784, 1046].forEach((f, i) => T(f, .14, 'square', .14, 0, i * .09)); setTimeout(() => this.play('clap'), 120); }, par: () => [523, 659].forEach((f, i) => T(f, .12, 'square', .12, 0, i * .1)),
      spArm: () => [330, 440, 554, 660].forEach((f, i) => T(f, .09, 'square', .1, 40, i * .06)), spFire: () => { T(220, .35, 'sawtooth', .16, 660); N(.3, .3, 800, 5000); }, spOff: () => T(660, .12, 'square', .1, -440), spTilt: () => { T(1800, .08, 'square', .16, -900); T(2600, .2, 'triangle', .1, -400, .03); }, spKick: () => { T(1400, .06, 'square', .16, 1200); N(.15, .3, 3000, 6000); }, spCheck: () => [880, 1320].forEach((f, i) => T(f, .07, 'square', .1, 0, i * .07)),
      bad: () => T(220, .3, 'sawtooth', .14, -110), cactus: () => { T(300, .08, 'square', .16, 400); T(160, .25, 'sawtooth', .12, -60, .08); } })[n]?.();
  },
  /* Two loops. "title": desert surf-twang over a backbeat for the menus; "course": the original, calmer loop for play. 16th steps. */
  songs: {
    title: { bpm: 128, lead: [76, 0, 74, 76, 79, 0, 76, 0, 74, 0, 71, 0, 69, 71, 0, 0, 76, 0, 74, 76, 79, 0, 81, 0, 83, 0, 81, 79, 76, 0, 0, 0,
                              76, 0, 74, 76, 79, 0, 76, 0, 74, 0, 71, 0, 69, 0, 67, 0, 69, 0, 71, 0, 74, 0, 71, 69, 64, 0, 0, 0, 0, 0, 0, 0],
             bass: [40, 0, 40, 52, 40, 0, 47, 0, 45, 0, 45, 57, 43, 0, 47, 0, 40, 0, 40, 52, 40, 0, 47, 0, 43, 0, 43, 55, 47, 0, 45, 47],
             drum: 'KhShKhShKhShKKSh', lv: .085, bv: .3 },
    course: { bpm: 112, lead: [64, 0, 67, 68, 71, 0, 68, 67, 65, 0, 64, 0, 0, 0, 59, 0, 64, 0, 67, 68, 71, 72, 71, 68, 67, 0, 65, 64, 0, 0, 0, 0],
              bass: [40, 0, 0, 47, 0, 0, 40, 0, 41, 0, 0, 48, 0, 0, 40, 0], drum: '..h...h...h...h.', lv: .1, bv: .35 }
  },
  song: 'title',
  setSong(k) { if (k === this.song || !this.songs[k]) return; this.song = k; this.step = 0; if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + .05); },
  kick(at) { const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + .18); },
  sched() { if (!this.ctx) return; const S = this.songs[this.song], spb = 60 / S.bpm / 4 * 2;
    while (this.next < this.ctx.currentTime + .25) { const i = this.step, at = this.next - this.ctx.currentTime;
      if (settings.music && !this.track) { const l = S.lead[i % S.lead.length], b = S.bass[i % S.bass.length], d = S.drum[i % S.drum.length];
        if (l) this.tone(440 * 2 ** ((l - 69) / 12), spb * 1.6, 'square', S.lv, 0, at, this.mus); if (b) this.tone(440 * 2 ** ((b - 69) / 12), spb * 1.8, 'triangle', S.bv, 0, at, this.mus);
        if (d === 'h') this.noise(.03, .08, 6000, 5000, at, this.mus); else if (d === 'K') this.kick(at); else if (d === 'S') { this.noise(.12, .3, 2200, 900, at, this.mus); this.tone(220, .06, 'triangle', .15, -60, at, this.mus); } }
      this.step++; this.next += spb; }
    this.envTick(); },
  /* Ambience: soft desert wind under play, plus cactus-wren chatter and the odd hawk; the menus get just the birds. */
  env: null, envNext: 0,
  setEnv(k) { this.env = k; if (!this.ctx) return; if (!this.windG) { const c = this.ctx, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); let v = 0;
      for (let i = 0; i < n; i++) { v = v * .99 + (Math.random() * 2 - 1) * .08; a[i] = v * (.75 + .25 * Math.sin(i / n * Math.PI * 2)); }
      const src = c.createBufferSource(), f = c.createBiquadFilter(); src.buffer = b; src.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .6; this.windG = c.createGain(); this.windG.gain.value = 0; src.connect(f); f.connect(this.windG); this.windG.connect(c.destination); src.start(); }
    const on = k === 'course' && settings.sfx && !settings.mute && !this.amb, g = this.windG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? .16 : 0, t + 1.2); },
  envTick() { if (!this.env || this.amb || !settings.sfx || settings.mute || G.mute) return; const t = this.ctx.currentTime; if (!this.envNext) this.envNext = t + 2;
    if (t > this.envNext) { const r = Math.random(); if (this.env === 'course' && r < .12) this.play('hawk'); else this.play('chirp'); this.envNext = t + (this.env === 'course' ? 4 : 6) + Math.random() * 6; } },
  /* Swing meter: a thin square tone that climbs with the power bar and falls on the way back. */
  meter(u) { if (!this.ctx) return; const on = u >= 0 && settings.sfx && !settings.mute && !G.mute;
    if (on && !this.mo) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'square'; g.gain.value = 0; o.connect(g); g.connect(this.sfx); o.start(); this.mo = o; this.mg = g; }
    if (!this.mo) return; const t = this.ctx.currentTime; if (on) { this.mo.frequency.setTargetAtTime(220 + Math.max(0, u) * 660, t, .02); this.mg.gain.setTargetAtTime(.035, t, .02); }
    else { this.mg.gain.setTargetAtTime(0, t, .03); const o = this.mo; this.mo = null; setTimeout(() => { try { o.stop(); } catch (e) { } }, 200); } }
};

/* ---------- roster + sprites (single data source) ---------- */
let ROSTER = [], STATS = [], SPR = {}, REAR = {}, PUTT = {}, MOOD = {}, REAR_META = null, FRONT_SWING = null;
/* One world scale for every golfer: the median visible height of the front art (cap to sole, no padding, no club) is a 1.8 m adult.
   MPF = meters per full-size art pixel; the rear swing sheets are drawn at REAR_META.gameScale of that, so MPR = MPF / gameScale. */
let CARS = null; // Kenney Car Kit (CC0) parked cars, pre-rendered views
let CART3D = null, LOTSPR = null, SEATED = null; // SEATED: 4-view seated drivers for the carts // uploaded 3D cart (pre-rendered billboards) + walk/cart-sit, brawl and women sheets
const ADULT_M = 1.8; let ART = {}, MPF = 1.8 / 172, MPR = 2 * 1.8 / 172;
function visBox(img, minRun) { // visible body: first row with a solid run (a hat or head, not a thin club shaft) down to the lowest opaque row
  const [c, x] = cv(img.width, img.height); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, img.width, img.height).data, w = img.width, h = img.height, op = (i, j) => d[(j * w + i) * 4 + 3] > 128;
  let top = -1, bot = -1; for (let j = 0; j < h; j++) { let run = 0, best = 0, any = false; for (let i = 0; i < w; i++) { if (op(i, j)) { any = true; run++; if (run > best) best = run; } else run = 0; } if (any) bot = j; if (top < 0 && best >= minRun) top = j; }
  let x0 = w, x1 = -1; for (let j = Math.max(0, bot - 10); j <= bot; j++) for (let i = 0; i < w; i++) if (op(i, j)) { if (i < x0) x0 = i; if (i > x1) x1 = i; }
  let bx0 = w, bx1 = -1; for (let j = Math.max(0, top); j <= bot; j++) for (let i = 0; i < w; i++) if (op(i, j)) { if (i < bx0) bx0 = i; if (i > bx1) bx1 = i; }
  return { top, bot, h: bot - top + 1, footX: (x0 + x1 + 1) / 2, w: bx1 - bx0 + 1 };
}
/* Setup options: pixel check rows (replaced the Aura Clash checkbox, whose demo labels didn't fit the '96 look) */
const OPT_KEYS = ['optFly', 'optLot', 'optVoice', 'optItems'];
function bindOpts() { document.querySelectorAll('#setupOpts .opt').forEach(b => b.addEventListener('click', () => { const k = b.dataset.k; settings[k] = settings[k] === false; saveSettings(); Snd.play('ui'); syncAura(); })); }
function syncAura() { document.querySelectorAll('#setupOpts .opt').forEach(b => b.setAttribute('aria-pressed', settings[b.dataset.k] !== false ? 'true' : 'false')); }
/* Loading: a segmented pixel bar with a ball rolling along it */
function loadStep(f) { const pc = Math.round(clamp(f, 0, 1) * 100), m = $('#loadBar'); if (!m) return; m.style.setProperty('--p', pc); m.setAttribute('aria-valuenow', pc); const n = $('#loadPct'); if (n) n.textContent = pc + '%'; }
let FONTS_P = null;
async function loadData() {
  FONTS_P = Promise.race([Promise.all([document.fonts.load('8px "Press Start 2P"'), document.fonts.load('16px "Press Start 2P"'), document.fonts.load('20px VT323'), document.fonts.load('22px "Lilita One"')]), new Promise(r => setTimeout(r, 1500))]); // fonts load alongside the data, never longer than 1.5 s
  const [r, a] = await Promise.all([fetch('data/roster.json').then(x => x.json()), fetch('sprites/atlas.json').then(x => x.json())]);
  ROSTER = r.golfers; STATS = r.stats; loadStep(.2);
  ROSTER.forEach(g => { const t = STATS.reduce((s, k) => s + g[k.key], 0); if (!g.best && t !== 35) console.warn(g.name + ' totals ' + t); });
  await Promise.all(ROSTER.map(g => new Promise((res, rej) => {
    const s = a.sprites[g.name]; if (!s) return rej(new Error('No sprite for ' + g.name + ' in atlas.json'));
    const img = new Image(); img.onload = () => { const [sil, c] = cv(s.w, s.h); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2a0e2a'; c.fillRect(0, 0, s.w, s.h);
      const hw = Math.ceil(s.w / 2), hh = Math.ceil(s.h / 2), [half, hc] = cv(hw, hh); hc.imageSmoothingEnabled = false; hc.drawImage(img, 0, 0, hw, hh); // nearest-neighbor: no blended pixels
      const id = hc.getImageData(0, 0, hw, hh); for (let k = 3; k < id.data.length; k += 4) id.data[k] = id.data[k] > 110 ? 255 : 0; hc.putImageData(id, 0, 0);
      SPR[g.name] = { img, sil, half, w: s.w, h: s.h, ax: s.anchorX, ay: s.anchorY, grip: s.grip, src: 'sprites/' + (s.full || s.file) };
      const full = new Image(); full.onload = () => { const S = SPR[g.name], vb = visBox(full, 9), [fs, fc] = cv(full.width, full.height); fc.drawImage(full, 0, 0); fc.globalCompositeOperation = 'source-in'; fc.fillStyle = '#2a0e2a'; fc.fillRect(0, 0, full.width, full.height);
        Object.assign(S, { full, fullSil: fs, vis: vb }); res(); }; full.onerror = () => rej(new Error('Missing ' + s.full)); full.src = 'sprites/' + (s.full || s.file); };
    img.onerror = () => rej(new Error('Missing ' + s.file)); img.src = 'sprites/' + s.file;
  })));
  { const hs = ROSTER.map(g => SPR[g.name].vis.h).sort((a, b) => a - b), med = hs[hs.length >> 1]; MPF = ADULT_M / med; MPR = MPF * 2; // relative heights stay exactly as drawn
    ROSTER.forEach(g => { SPR[g.name].Hm = SPR[g.name].vis.h * MPF; }); }
  loadStep(.45); await loadVfx(); loadStep(.6);
  try { const rs = await fetch('sprites/rear-swing.json').then(x => x.json()); REAR_META = rs;
    await Promise.all(rs.golfers.map(g => new Promise(res => { const img = new Image(); img.onload = () => { const [sil, c] = cv(img.width, img.height); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2a0e2a'; c.fillRect(0, 0, img.width, img.height);
      let acc = 0; const starts = g.frames.map(f => { const s0 = acc; acc += f.durationMs; return s0; }); REAR[g.name] = { img, sil, hd: 2, frames: g.frames, starts, total: acc, contact: g.ballContactPx, pivot: rs.pivot }; res(); }; img.onerror = res; img.src = 'sprites/hd/' + g.id + '-swing.png'; })));
    MPR = MPF / (rs.gameScale || .5);
  } catch (e) { console.warn('rear swing sheets missing', e); }
  try { const ms = await fetch('sprites/moods.json').then(x => x.json()), get = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'sprites/' + src; }); // putting sheets and reactions
    await Promise.all(Object.keys(ms.golfers).map(async n => { const g = ms.golfers[n], [a, b] = await Promise.all([get('hd/' + g.id + '-putt.png'), get('react/' + g.id + '.png')]), sil = im => { const [c, x] = cv(im.width, im.height); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#2a0e2a'; x.fillRect(0, 0, im.width, im.height); return c; }, fr = [0, 1, 2, 3].map(i => ({ x: i * ms.cell, y: 0, width: ms.cell, height: ms.cell })), P = { x: ms.pivot[0], y: ms.pivot[1] };
      if (a && REAR[n]) PUTT[n] = { img: a, sil: sil(a), hd: 2, frames: fr, contact: { x: g.contact[0], y: g.contact[1] }, pivot: P }; if (b) MOOD[n] = { img: b, sil: sil(b), hd: 2, frames: fr, pivot: P }; })); } catch (e) { console.warn('putting and reaction sheets missing', e); }
  try { const fs = await fetch('sprites/front-swing.json').then(x => x.json()); FRONT_SWING = fs; } catch (e) { }
  const img = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'sprites/' + src; });
  try { await window.ENV.loadScene(); } catch (e) { }
  loadStep(.75); try { CART3D = await fetch('sprites/cart3d/cart3d.json').then(x => x.json()); for (const k in CART3D.sets) CART3D.sets[k].img = await img('cart3d/' + CART3D.sets[k].file); } catch (e) { CART3D = null; }
  try { CARS = await fetch('sprites/cars/cars.json').then(x => x.json()); for (const k in CARS.models) { const m = CARS.models[k]; m.img = await img('cars/' + m.file); m.top.img = await img('cars/' + m.top.file); } } catch (e) { CARS = null; }
  try { LOTSPR = await fetch('sprites/lot/lot.json').then(x => x.json()); const L = LOTSPR.lot; L.brawl.imgs = await Promise.all(L.brawl.files.map(img)); L.women.img = await img(L.women.file); L.scuffle.img = await img(L.scuffle.file); if (L.npcs) L.npcs.img = await img(L.npcs.file); if (L.dog) L.dog.img = await img(L.dog.file);
    for (const n in LOTSPR.walk) if (n[0] !== '_') LOTSPR.walk[n].img = await img(LOTSPR.walk[n].file); } catch (e) { LOTSPR = null; }
  try { SEATED = await fetch('sprites/seated/seated.json').then(x => x.json()); for (const n in SEATED.golfers) SEATED.golfers[n].img = await img(SEATED.golfers[n].file); } catch (e) { SEATED = null; }
  try { await FONTS_P; } catch (e) { }
}

/* ---------- bag + surfaces ---------- */
const CLUBS = [
  { id: 'DR', name: 'DRIVER', carry: yd(240), T: 5.6, apex: yd(25), keep: .26 },
  { id: 'HY', name: 'HYBRID', carry: yd(195), T: 5.2, apex: yd(25), keep: .17 },
  { id: '7I', name: '7-IRON', carry: yd(160), T: 4.9, apex: yd(28), keep: .11 },
  { id: 'WG', name: 'WEDGE', carry: yd(110), T: 4.5, apex: yd(29), keep: .06 },
  { id: 'PT', name: 'PUTTER', putter: true }];
const PT = 4, WG = 3;
const T = { DESERT: 0, ROUGH: 1, FAIR: 2, GREEN: 3, FRINGE: 4, SAND: 5, WASH: 6, PATH: 7, TEE: 8, ROCK: 9, HARD: 10, LOT: 11, WATER: 12, OB: 255 };
const SURF = {
  0: { dec: 12, keep: .5, b: .15, name: 'DESERT', lie: .8, zone: .7 },
  1: { dec: 8, keep: .5, b: .12, name: 'ROUGH', lie: .8, zone: .8 },
  2: { dec: 2.8, keep: 1, b: .3, name: 'FAIRWAY', lie: 1, zone: 1 },
  3: { dec: 1.05, keep: .8, b: .2, name: 'GREEN', lie: 1, zone: 1 },
  4: { dec: 2.4, keep: .85, b: .22, name: 'FRINGE', lie: .97, zone: 1 },
  5: { dec: 24, keep: .05, b: 0, name: 'BUNKER', lie: .75, zone: .8 },
  6: { dec: 9, keep: .45, b: .12, name: 'THE WASH', lie: .85, zone: .85 },
  7: { dec: .8, keep: 1.7, b: .55, name: 'CART PATH', lie: .95, zone: .9 },
  8: { dec: 2.8, keep: 1, b: .3, name: 'TEE BOX', lie: 1, zone: 1 },
  9: { dec: 14, keep: .4, b: .45, name: 'RED ROCK', lie: .8, zone: .7 },
  10: { dec: 2.0, keep: 1.35, b: .4, name: 'HARDPAN', lie: .92, zone: .9 },
  11: { dec: 1.6, keep: 1.4, b: .5, name: 'BACK LOT', lie: .9, zone: .9 },
  12: { dec: 30, keep: .1, b: 0, name: 'WATER', lie: .8, zone: .7 }};
for (const k in SURF) SURF[k].dec *= U; // decelerations in m/s²
const PENALTY = t => t === T.DESERT || t === T.ROCK || t === T.LOT || t === T.WATER;
const tagOf = p => p.tag || (p.human ? 'P' + p.num : 'CPU');
const lieName = t => t === T.WASH && HOLES[G.holeIdx].vista ? 'WASTE AREA' : t === T.DESERT && HOLES[G.holeIdx].vista ? HOLES[G.holeIdx].env.out : SURF[t].name;

/* ---------- the course: three holes ---------- */
function dune(x, y) { return (vnoise(x / 24 + 3, y / 24) - .5) * 2.6 + (vnoise(x / 9 + 7, y / 9) - .5) * .7; }
function norm(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
function segDist(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); }
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
const HOLES_YD = [];
/* ---------- RANCHO VISTA: nine holes laid out from a real high-desert course ----------
   data/vista.js holds one terrain grid, height grid, trees and houses per hole (built by tools/import_vista.py). */
const VISTA_AT = { lat: 34.62, lon: -118.2 };
/* Rancho Vista's skyline, by compass direction every 15 degrees from north: open Mojave to the north and east, the San Gabriels to the south. */
const VENV = window.ENV && window.ENV.pick({ key: 'vista', lat: VISTA_AT.lat, lon: VISTA_AT.lon, force: 'desert', skyline: { near: [0, 0, 0, 0, 0, 0, .1, .5, 1.2, 1.9, 2.4, 2.7, 2.8, 2.6, 2.5, 2.2, 1.8, 1.4, .9, .5, .3, .1, 0, 0], far: [.2, .1, .1, .2, .2, .4, 1, 2.2, 3.4, 4.2, 4.3, 4, 3.7, 3.2, 2.8, 2.4, 2, 1.6, 1.5, 1.6, 1.7, 1.4, .8, .4], sea: Array(24).fill(0) } });
function vistaHole(v) { const env = v.env || VENV, SH = window.ENV.SHAPE, plants = env.plants || (env.id === 'desert' ? [] : null);
  const [x0, y0, x1, y1] = v.bounds, tw = (x1 - x0) * RES, th = (y1 - y0) * RES, bin = v.raw ? '' : atob(v.grid), grid = v.raw || new Uint8Array(tw * th), g = v.green, ca = Math.cos(g.a), sa = Math.sin(g.a), rm = Math.min(g.r[0], g.r[1]);
  for (let i = 0, k = 0; i < bin.length; i += 2) { const a = bin.charCodeAt(i), n = (a & 15) << 8 | bin.charCodeAt(i + 1); grid.fill(a >> 4, k, k + n); k += n; }
  const FR = v.W && window.WHOLE.frame(v); let lvl = 1e9; const hAt = (x, y) => { const fx = clamp((x - x0) / 5, 0, v.hw - 1.001), fy = clamp((y - y0) / 5, 0, v.h.length / v.hw - 1.001), i = Math.floor(fx), j = Math.floor(fy), k = j * v.hw + i, h = v.h; return lerp(lerp(h[k], h[k + 1], fx - i), lerp(h[k + v.hw], h[k + v.hw + 1], fx - i), fy - j) / 10; };
  const tAt = (x, y) => { const i = Math.floor((x - x0) * RES), j = Math.floor((y - y0) * RES); return i < 0 || j < 0 || i >= tw || j >= th ? T.DESERT : grid[j * tw + i]; };
  for (let j = 0; j < th; j += 4) for (let i = 0; i < tw; i += 4) if (grid[j * tw + i] === T.WATER) lvl = Math.min(lvl, hAt(x0 + i / RES, y0 + j / RES));
  const plane = (x, y) => g.z + .5 + g.s[0] * (x - g.c[0]) + g.s[1] * (y - g.c[1]);
  const gdist = (x, y) => { const dx = x - g.c[0], dy = y - g.c[1], u = dx * ca - dy * sa, w = dx * sa + dy * ca; return (Math.hypot(u / g.r[0], w / g.r[1]) - 1) * rm; }; // yards outside the putting surface
  return { n: v.n, name: v.name, par: v.par, vista: true, world: !!v.world, env: v.env || VENV, bearing: v.bearing || 0, tee: [0, 0], pin: v.pin, bounds: v.bounds, cacti: 0, shadow: 2, windRange: [4, 14], blurb: v.blurb, hazard: v.hazard, teeAim: v.teeAim, aims: v.aims, lines: {},
    route() { if (this._rt) return this._rt; const st = 6, w = Math.ceil((x1 - x0) / st), hN = Math.ceil((y1 - y0) / st), cost = new Float32Array(w * hN), dist = new Float32Array(w * hN).fill(1e9), from = new Int32Array(w * hN).fill(-1), C = { [T.PATH]: .75, [T.FAIR]: 1, [T.TEE]: 1, [T.ROUGH]: 1.35, [T.WASH]: 1.8, [T.DESERT]: 2.2, [T.SAND]: 3, [T.GREEN]: 4, [T.FRINGE]: 3, [T.WATER]: 80 };
      for (let j = 0; j < hN; j++) for (let i = 0; i < w; i++) { let c = 0; for (const [a, b] of [[.2, .2], [.8, .2], [.5, .5], [.2, .8], [.8, .8]]) c += C[tAt(x0 + (i + a) * st, y0 + (j + b) * st)] || 3; cost[j * w + i] = c / 5 + (i < 1 || j < 1 || i > w - 2 || j > hN - 2 ? 6 : 0); }
      const cell = (x, y) => clamp(Math.floor((y - y0) / st), 0, hN - 1) * w + clamp(Math.floor((x - x0) / st), 0, w - 1), goal = cell(v.pin[0], v.pin[1] - g.r[1] - 7), open = [cell(-8, 4)]; dist[open[0]] = 0;
      while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[m]]) m = i; const k = open.splice(m, 1)[0]; if (k === goal) break; const i = k % w, j = (k / w) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= w || b >= hN) continue; const q = b * w + a, d = dist[k] + (cost[k] + cost[q]) / 2 * (di && dj ? 1.414 : 1); if (d < dist[q] - 1e-6) { if (dist[q] > 1e8) open.push(q); dist[q] = d; from[q] = k; } } }
      const P = []; for (let k = goal; k >= 0; k = from[k]) P.push([x0 + (k % w + .5) * st, y0 + (((k / w) | 0) + .5) * st]); P.reverse(); const thin = (a, b) => { let m = 0, at = -1; for (let i = a + 1; i < b; i++) { const d = segDist(P[i][0], P[i][1], P[a], P[b]); if (d > m) { m = d; at = i; } } return m > 3.5 || b - a > 9 ? (at < 0 || m < 1 ? [...thin(a, (a + b) >> 1), ...thin((a + b) >> 1, b).slice(1)] : [...thin(a, at), ...thin(at, b).slice(1)]) : [P[a], P[b]]; };
      return (this._rt = P.length > 2 ? thin(0, P.length - 1) : [[0, 10], v.pin]); },
    washEdge: () => 9, type: (x, y) => tAt(x, y), slope: (x, y, t) => t === T.GREEN ? g.s : null,
    W: v.W || null, wi: v.wi, at: v.at, height(x, y, t) { const gd = gdist(x, y); if (gd < 3) return plane(x, y); let h = t === T.WATER ? (v.W ? window.WHOLE.zAt(v.W, ...FR.out(x, y)) - v.at[2] : lvl - .4) : hAt(x, y) + (t === T.DESERT || t === T.WASH ? dune(x, y) * .3 : 0) - (t === T.SAND ? .7 : 0);
      if (Math.abs(x) < 9 && y > -8 && y < 8) h = hAt(0, 0) + .6; return gd < 14 ? lerp(plane(x, y), h, (gd - 3) / 11) : h; },
    objects() { const o = []; let sd = 31 + v.n * 97; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      v.trees.forEach(([x, y, q, kind], i) => { const tk = kind || env.trees[i % env.trees.length], sh = SH[tk], top = (3.4 + q * 1.25) * sh[0]; o.push({ k: tk === 'gorse' ? 'bush' : 'tree', tk, x, y, r: q * Math.min(1, sh[1] / 2.3), w: q * sh[1], low: top * sh[2], top, h: top }); });
      v.shrubs.forEach(([x, y]) => o.push({ k: 'shrub', x, y, h: 1 + r() * 1.1, v: Math.floor(r() * 3) }));
      v.houses.forEach(([x, y]) => o.push({ k: 'house', x, y, h: 7.6 + r() * 1.6, w: 15.5, v: Math.floor(r() * 4) }));
      const clear = (x, y, d) => o.every(q => Math.hypot(q.x - x, q.y - y) > (q.k === 'house' ? d + 9 : d));
      if (!plants) return o;
      for (let k = 0, m = 0; m < (plants.length ? 26 : 0) && k < 900; k++) { const x = x0 + 3 + r() * (x1 - x0 - 6), y = y0 + 8 + r() * (y1 - y0 - 12); if (tAt(x, y) !== T.DESERT || [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => tAt(x + a, y + b) !== T.DESERT) || !clear(x, y, 7)) continue; o.push(plants[0] === 'sag' ? { k: 'cactus', x, y, h: 5 + r() * 3, v: Math.floor(r() * 3) } : { k: 'joshua', x, y, h: 4 + r() * 3.4, v: Math.floor(r() * 3) }); m++; }
      for (let k = 0, m = 0; m < 70 && k < 1400; k++) { const x = x0 + 2 + r() * (x1 - x0 - 4), y = y0 + 4 + r() * (y1 - y0 - 8), t = tAt(x, y); if (!(t === T.DESERT || (t === T.WASH && r() < .3)) || Math.hypot(x, y) < 12 || !clear(x, y, 2.6)) continue; o.push({ k: 'shrub', x, y, h: .9 + r() * 1.3, v: Math.floor(r() * 3) }); m++; }
      return o; } };
}
const VISTA0 = HOLES_YD.length; if (window.VISTA && window.VISTA_ALL) window.WHOLE.fromVista(window.VISTA_ALL, window.VISTA); (window.VISTA || []).forEach(v => HOLES_YD.push(vistaHole(v)));
/* Tournaments are played on a run of holes: base is the first hole's index, n how many. */
const CUPS = {
  nine: { id: 'nine', base: VISTA0, n: 9, tab: 'Rancho Vista', pick: 'Front 9', len: 'Holes 1 to 9', title: 'Rancho Vista · Front Nine', win: 'the Front Nine', club: 'Rancho Vista Golf Club', loc: VISTA_AT, wx: 'PALMDALE, CA', where: 'Rancho Vista Golf Club · laid out from a real high-desert course', about: 'A real high-desert nine: real hole shapes, real ponds, real hills.' },
  pond: { id: 'pond', base: VISTA0 + 6, n: 3, tab: 'Rancho Vista Finish', pick: 'Pond finish', len: 'Holes 7 to 9', title: 'Rancho Vista · The Finish', win: 'The Finish', club: 'Rancho Vista Golf Club', loc: VISTA_AT, wx: 'PALMDALE, CA', where: 'Rancho Vista Golf Club · holes 7, 8 and 9', about: 'Rancho Vista quick round: two holes on the pond, then home.' },
  back: { id: 'back', base: VISTA0 + 9, n: 9, tab: 'Rancho Vista Back Nine', pick: 'Back 9', len: 'Holes 10 to 18', title: 'Rancho Vista · Back Nine', win: 'the Back Nine', club: 'Rancho Vista Golf Club', loc: VISTA_AT, wx: 'PALMDALE, CA', where: 'Rancho Vista Golf Club · holes 10 to 18', about: 'Over the pond, across the street and home past the clubhouse. Pars follow the real card.' },
  full: { id: 'full', base: VISTA0, n: 18, tab: 'Rancho Vista', pick: 'All 18', len: 'The full round', title: 'Rancho Vista · All 18', win: 'the full 18', club: 'Rancho Vista Golf Club', loc: VISTA_AT, wx: 'PALMDALE, CA', where: 'Rancho Vista Golf Club · par 72', about: 'The whole course, 1 to 18, laid out from the real one.' }
};
const HOME_CUPS = ['full', 'nine', 'back', 'pond'];
const WORLD0 = HOLES_YD.length, WKEY = 'gwt:world', WREC = 'gwt:worldRecent', WENV = 'gwt:worldEnv'; let CUP = CUPS.nine;
{ const s = store.get(TKEY, null); if (s && s.cup === 'world' && !s.home18) { s.holeIdx += 9; if (Array.isArray(s.winds)) s.winds.splice(VISTA0 + 9, 0, ...Array(9).fill({ mph: 0, dir: 0 })); s.home18 = 1; store.set(TKEY, s); } } // rounds saved before Rancho Vista had a back nine
const cupHoles = () => HOLES.slice(CUP.base, CUP.base + CUP.n), cupK = () => G.holeIdx - CUP.base, cupLast = () => CUP.base + CUP.n - 1, titleCase = s => s.toLowerCase().replace(/(^|\s)\w/g, c => c.toUpperCase());
function courseNow() { const w = CUP.id === 'world' && WM; return w ? { id: WM.M.id + (WM.k ? '/' + WM.k : ''), name: CUP.title, club: WM.M.name, where: WM.M.where, lat: WM.M.lat, lon: WM.M.lon, env: WM.env.id, made: WM.made, holes: [...Array(WM.count).keys()].map(i => WORLD0 + i) } : { id: 'home', name: 'Rancho Vista Golf Club', club: 'Rancho Vista Golf Club', where: 'Home course · high desert', lat: VISTA_AT.lat, lon: VISTA_AT.lon, env: 'desert', holes: [...Array(window.VISTA.length).keys()].map(i => VISTA0 + i) }; }
function setCup(id) { if (id === 'world' && !CUPS.world) worldRestore(); CUP = CUPS[id] && HOLES[CUPS[id].base] ? CUPS[id] : CUPS.nine; try { liveSwap(); } catch (e) { } }
/* World Tour: holes built by world.js from map data sit after the built-in ones and are replaced with each new course. */
let WM = null; // { M: trimmed map data, k: which round, span, rounds, made }
function worldSet(M, k = 0, span = null, env = null) {
  const force = env != null ? env : store.get(WENV, {})[M.id], W = window.WORLD.holes(M, k, force); if (W.holes.length < 1) return false; HOLES_YD.length = WORLD0; HOLES.length = WORLD0; for (const i in courseCache) if (+i >= WORLD0) delete courseCache[i];
  W.holes.forEach(v => { const h0 = vistaHole(v); HOLES_YD.push(h0); HOLES.push(metricHole(h0)); }); WM = { M, k, rounds: W.rounds, made: W.made, env: W.env, count: W.holes.length }; worldSpan(span); return true;
}
const worldSpans = n => [['three', '3 holes', 0, Math.min(3, n)], ['front', n > 9 ? 'Front 9' : 'All ' + n, 0, Math.min(9, n)], ['back', 'Back 9', 9, n - 9], ['all', 'All ' + n, 0, n]].filter(([id, , , c]) => id === 'three' ? n > 3 : id === 'back' ? n > 10 : id === 'all' ? n > 9 : c > 0);
function worldSpan(id) { const S = worldSpans(WM.count), q = S.find(a => a[0] === id) || S.find(a => a[0] === 'front') || S[0], M = WM.M, rd = WM.rounds[WM.k]; WM.span = q[0];
  CUPS.world = { id: 'world', base: WORLD0 + q[2], n: q[3], tab: 'World Tour', len: M.name, title: M.name + (rd && rd.name && !M.name.toLowerCase().includes(rd.name.toLowerCase()) ? ' · ' + rd.name : ''), win: 'the round', club: M.name, loc: { lat: M.lat, lon: M.lon }, env: WM.env, where: M.where || 'World Tour', about: WM.made ? 'The map only has this course\'s outline and water, so the holes inside it are our own.' : 'Real holes from the map. ' + WM.count + ' mapped here.' }; CUPS.world.about += ' Scenery: ' + WM.env.label + (WM.env.season ? ', ' + WM.env.season : '') + '.';
  store.set(WKEY, { M, k: WM.k, span: WM.span }); }
function worldRestore() { try { const s = store.get(WKEY, null); return !!(s && s.M && s.M.v === 2 && window.WORLD && worldSet(s.M, s.k, s.span)); } catch (e) { return false; } }
const TOUR = window.TOUR; { const B = store.get(TOUR.KEY, {}); if (B.home && /Joshua/.test(B.home.name || '')) { B.home.name = 'Rancho Vista Golf Club'; store.set(TOUR.KEY, B); } } let tourLoad = null; // { pin, ready, fail }: a course loading while the plane is on its way
const tourPinOf = (id, S) => id === 'home' ? { home: true, name: 'Rancho Vista Golf Club', where: 'Home course', lat: VISTA_AT.lat, lon: VISTA_AT.lon } : { name: S.name, where: S.where, lat: S.lat, lon: S.lon, ref: { t: id[0], id: +id.slice(1), name: S.name, where: S.where, lat: S.lat, lon: S.lon } };
function tourPins() { const B = store.get(TOUR.KEY, {}), out = [tourPinOf('home')]; out[0].done = !!B.home; for (const id in B) if (id !== 'home') out.push(Object.assign(tourPinOf(id, B[id]), { done: true })); const far = p => out.every(q => Math.hypot(q.lat - p.lat, q.lon - p.lon) > .06); for (const r of store.get(WREC, [])) { const p = { name: r.name, where: r.where, lat: r.lat, lon: r.lon, ref: r }; if (far(p)) out.push(p); } for (const p of TOUR.STOPS) if (far(p)) out.push(Object.assign({}, p)); return out; }
function tourAim(pin) { const M = TOUR.M; let i = M.pins.findIndex(p => p.home && pin.home || Math.hypot(p.lat - pin.lat, p.lon - pin.lon) < .06); if (i < 0) { M.pins.push(pin); i = M.pins.length - 1; } else if (pin.ref) Object.assign(M.pins[i], { ref: pin.ref, name: pin.name, where: pin.where || M.pins[i].where }); M.tgt = i; tourPanel(); }
function tourPanel() { const M = TOUR.M, p = M.pins[M.tgt]; if (!p) return; const here = M.near === M.tgt, d = TOUR.miles(p), L = tourLoad && tourLoad.pin === p ? tourLoad : null; $('#tName').textContent = p.name; $('#tWhere').textContent = (p.where || '') + (here ? '' : (p.where ? ' · ' : '') + Math.round(d).toLocaleString('en-US') + ' mi'); $('#tGo').textContent = L && !L.ready && !L.fail ? (M.auto ? 'Flying…' : 'Loading…') : M.auto ? 'Flying…' : here ? 'Tee off' : 'Fly there'; $('#tGo').disabled = M.auto || !!(L && !L.ready && !L.fail); $('#tDone').hidden = !p.done; const n = Object.keys(store.get(TOUR.KEY, {})).length; $('#tPass').textContent = 'Passport' + (n ? ' ' + n : ''); }
function tourNote(t, bad) { const n = $('#tNote'); n.textContent = t || ''; n.classList.toggle('bad', !!bad); }
function tourEnter() { const M = TOUR.M, old = M.pins[M.tgt]; M.pins = tourPins(); M.auto = false; M.ptr = null; M.last = 0; const i = old ? M.pins.findIndex(p => Math.hypot(p.lat - old.lat, p.lon - old.lon) < .06) : 0; M.tgt = Math.max(0, i); if (!old) TOUR.place(VISTA_AT.lat - 1.2, VISTA_AT.lon - 1.4); tourLoad = null; tourNote(old ? '' : 'Drag to fly, or pick a course and tap Fly there.'); tourPanel(); }
function tourStartLoad(p) { if (tourLoad && tourLoad.pin === p && !tourLoad.fail) return; const id = ++wBusy, L = tourLoad = { pin: p, ready: false, fail: '' }, note = (t, bad) => { if (tourLoad === L) tourNote(t, bad); }; if (p.home) { L.ready = true; return; }
  (async () => { const c = await window.WORLD.resolve(p, note), M = await window.WORLD.load(c, note); if (id !== wBusy || tourLoad !== L) return; note('Building the holes…'); await new Promise(r => setTimeout(r, 40)); if (!worldSet(M)) throw new Error('empty'); p.ref = { t: c.t, id: c.id, name: c.name, where: c.where, lat: c.lat, lon: c.lon }; store.set(WREC, [p.ref].concat(store.get(WREC, []).filter(r => r.t + r.id !== c.t + c.id)).slice(0, 8)); L.ready = true; note(WM.made ? 'Ready. The map only has its outline, so the holes are our own.' : 'Ready. ' + WM.count + ' real holes mapped.'); tourPanel(); if (L.go) tourTee(); })()
    .catch(e => { console.warn(e); if (tourLoad !== L) return; L.fail = e.message; note(e.message === 'empty' ? 'The map has no holes or outline for this one yet. Try another course.' : e.message === 'too big' ? 'That area is too big to load.' : e.message === 'not found' ? 'Could not find that course on the map.' : e.message === 'limited' ? 'The free map server is asking us to slow down. Courses you already played still work. Try new ones later.' : 'The free map server is not answering. Try again in a few minutes.', true); tourPanel(); }); }
function tourFly() { const M = TOUR.M, p = M.pins[M.tgt]; if (!p) return; tourStartLoad(p); if (M.near === M.tgt) { tourTee(); return; } M.auto = true; Snd.play('start'); tourPanel(); }
function tourTee() { const L = tourLoad, p = TOUR.M.pins[TOUR.M.tgt]; if (!L || L.pin !== p || L.fail) { tourStartLoad(p); if (!p.home) { tourLoad.go = true; tourPanel(); return; } } if (!tourLoad.ready) { tourLoad.go = true; tourPanel(); return; } setCup(p.home ? 'nine' : 'world'); settings.cup = CUP.id; saveSettings(); Snd.play('hapStart'); if (seasonAt(p)) seasonTee(); else modeGo(); }
/* ---------- season mode: season.js keeps the rules, these are its screens ---------- */
const SN = window.SEASON, crew = () => ROSTER.map(q => q.name); let seasonGo = null, seasonNew = null, seasonFrom = 'tour'; // seasonFrom: where Back goes
const seasonBack = () => { Snd.play('back'); seasonGo = null; if (seasonFrom === 'modes') openModes(); else show('tour'); }, backTxt = () => seasonFrom === 'modes' ? 'Back' : 'World map'; // seasonGo: the stop we are flying to for the season
const seasonGet = () => { const S = store.get(SN.KEY, null); return S && S.v === 1 && S.ev && S.humans.every(h => crew().includes(h)) ? S : null; }, seasonLive = () => { const S = G.season && seasonGet(); return S && S.id === G.season.id && S.k === G.season.k ? S : null; };
const seasonAt = p => seasonGo && seasonGet() && Math.hypot(p.lat - seasonGo.lat, p.lon - seasonGo.lon) < .06, seasonSave = S => { const s = store.get(TKEY, null); return s && s.season && s.season.id === S.id && s.season.k === S.k ? s : null; };
function seasonFly() { seasonFrom = 'tour'; const S = seasonGet(), e = S && S.ev[S.k]; if (!e) return; seasonGo = e; const pin = { home: e.home, name: e.name, where: e.where, lat: e.lat, lon: e.lon }; show('tour'); setTimeout(() => { tourAim(pin); tourFly(); tourPanel(); }, 30); }
function seasonTee() { const S = seasonGet(), e = S.ev[S.k], sv = seasonSave(S); seasonGo = null;
  if (sv && (e.home || sv.wid === WM.M.id)) { if (!e.home) worldSpan(S.holes === 3 ? 'three' : 'front'); resumeTournament(sv); return; }
  if (e.home) setCup(S.holes === 3 ? 'pond' : 'nine'); else { worldSpan(S.holes === 3 ? 'three' : 'front'); setCup('world'); }
  let c = 0; startTournament([...S.humans.map((n, i) => ({ name: n, human: true, num: i + 1 })), ...SN.rivals(S, crew()).map(n => ({ name: n, human: false, num: ++c }))], { id: S.id, k: S.k }); }
const topOf = B => B.filter(q => q.pos === 1).map(q => q.name).join(' and ');
const seasonRows = (rows, S, cols) => `<div class="scroll"><table class="sc sea"><tbody>${rows.map(q => `<tr class="${S.humans.includes(q.name) ? 'me' : ''}"><td class="pos">${q.pos}</td><td><img class="pt" src="${SPR[q.name].src}" alt="">${esc(q.name)}${S.humans.includes(q.name) ? '<span class="tag hum">You</span>' : ''}</td>${cols(q)}</tr>`).join('')}</tbody></table></div>`;
const seasonBoard = (S, thru, win) => { const pars = cupHoles().map(h => h.par), played = {}; G.players.forEach(p => { played[p.name] = p.scores; }); return SN.board(S, S.k, played, crew(), pars, thru, win); }, relTd = q => `<td class="${q.rel < 0 ? 'under' : q.rel > 0 ? 'over' : ''}">${relTxt(q.rel)}</td>`;
function seasonField() { const S = seasonLive(); if (!S || G.po) return ''; const n = cupK() + 1; return `<div class="plate box deskOnly" id="sField" style="margin-top:12px"><h3>${esc(SN.label(S, S.k))}: whole field after ${n} hole${n > 1 ? 's' : ''}</h3>${seasonRows(seasonBoard(S, n), S, relTd)}</div>`; }
function seasonFinish() { const S = seasonLive(); if (!S) return null; const k = S.k, B = SN.finish(S, k, seasonBoard(S, CUP.n, G.players[G.winner].name)), done = S.k >= S.ev.length; if (done) { const T = SN.table(S, crew())[0], H = store.get(SN.HALL, []); H.unshift({ name: T.name, pts: T.pts, human: S.humans.includes(T.name), n: S.ev.length, at: Date.now() }); store.set(SN.HALL, H.slice(0, 12)); } store.set(SN.KEY, S); G.season = null;
  return { done, html: `<button class="btn alt infoB" id="fField">Stop result</button><div class="plate box deskOnly" id="sField" style="margin-top:12px"><h3>${esc(SN.label(S, k))} result</h3><p class="note" style="margin:0 0 8px">${esc(topOf(B))} ${B[1].pos === 1 ? 'share the win' : 'wins the stop'}.</p>${seasonRows(B, S, q => relTd(q) + `<td class="pts">+${q.pts}</td>`)}</div>` }; }
let seaTab = 0; // phones show the standings or the schedule, one at a time
async function seasonStops() { const L = await window.WORLD.saved(), ok = L.filter(q => q.rounds && q.rounds[0] && q.rounds[0][1] >= 9).map(q => q.stop), S = TOUR.STOPS.filter(p => ok.includes(p.name)); return S.length >= 12 ? S : TOUR.STOPS; }
function openSeason() { const S = seasonGet(); show('season'); $('#season').scrollTop = 0; scrollTo(0, 0); if (!S) { seasonSetup(); return; } const T = SN.table(S, crew()), done = S.k >= S.ev.length, e = S.ev[S.k], sv = !done && seasonSave(S), ch = T[0];
  $('#seasonBody').innerHTML = `<div class="head"><h2>${done ? 'Season complete' : 'Tour season'}</h2><button class="btn alt" id="sBack">${backTxt()}</button></div>
    ${done ? `<div class="plate box"><div class="champ"><div class="hp seaChamp"><div class="mood big" role="img" aria-label="${esc(ch.name)} celebrating"><i class="party" style="background-image:url(${moodSrc(ch.name)})"></i></div></div><div><div style="font-size:26px;line-height:1.15;color:var(--gold)">${esc(ch.name)} wins the season!</div><div style="font-size:22px">${ch.pts} points · ${ch.wins} win${ch.wins === 1 ? '' : 's'}</div></div></div></div>`
      : `<div class="plate box"><div class="px">${esc(SN.label(S, S.k))}<span class="muted"> · ${S.k + 1} of ${S.ev.length}</span></div><div style="font-size:22px">${esc(e.name)}</div><p class="muted" style="margin:4px 0 10px">${esc(e.where || '')} · ${S.holes} holes · ${SN.PTS[0] * SN.X[e.kind]} points to win</p>${Object.keys(SN.RARE).filter(n => !S.humans.includes(n)).map(n => `<p style="margin:0 0 10px;color:var(--gold)">${esc(n)} ${SN.plays(S, S.k, n) ? 'showed up for this one!' : 'is sitting this one out.'}</p>`).join('')}<button class="btn big" id="sFly" style="width:100%">${sv ? 'Back to your round' : 'Fly there'}</button>${sv || e.home ? '' : '<button class="btn alt" id="sSwap" style="width:100%;margin-top:10px">Swap this course</button>'}</div>`}
    <div class="seaTabs"><button class="opt" data-tab="0" aria-pressed="${!seaTab}">Standings</button><button class="opt" data-tab="1" aria-pressed="${!!seaTab}">Schedule</button></div>
    <div class="grid2 seaTwo" data-tab="${seaTab}" style="margin-top:12px"><div class="plate box"><h3>Standings</h3>${seasonRows(T, S, q => `<td class="muted">${q.wins ? q.wins + (q.wins > 1 ? ' wins' : ' win') : ''}</td><td class="pts">${q.pts}</td>`)}</div>
    <div class="plate box"><h3>Schedule</h3><ol class="sched">${S.ev.map((v, i) => { const w = S.res[i] && S.res[i][0]; return `<li class="${i === S.k ? 'now' : i < S.k ? 'past' : ''}"><i class="k-${v.kind}">${i + 1}</i><div><b>${esc(v.name)}</b><small>${esc(SN.label(S, i))}${SN.X[v.kind] > 1 ? ' · points ×' + SN.X[v.kind] : ''}${w ? ' · won by ' + esc(topOf(S.res[i])) + ' (' + relTxt(w.rel) + ')' : ''}</small></div></li>`; }).join('')}</ol></div></div>
    <div class="foot"><button class="btn ${done ? 'big' : 'alt'}" id="sNew">${done ? 'New season' : 'End season'}</button></div>`;
  $('#seasonBody').querySelectorAll('.seaTabs button').forEach(b => b.onclick = () => { Snd.play('tick'); seaTab = +b.dataset.tab; const g = $('#seasonBody .seaTwo'); g.dataset.tab = seaTab; $('#seasonBody').querySelectorAll('.seaTabs button').forEach(q => q.setAttribute('aria-pressed', q === b)); fitMenu(); });
  $('#sBack').onclick = seasonBack; if (!done) $('#sFly').onclick = () => { Snd.play('ui'); seasonFly(); };
  if ($('#sSwap')) $('#sSwap').onclick = async () => { Snd.play('hapSel'); const L = (await seasonStops()).filter(p => !S.ev.some(v => v.name === p.name)), p = L[Math.floor(Math.random() * L.length)]; if (!p) return; Object.assign(S.ev[S.k], { name: p.name, where: p.where, lat: p.lat, lon: p.lon }); store.set(SN.KEY, S); openSeason(); };
  $('#sNew').onclick = e => { const b = e.currentTarget; if (!done && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to end it'; return; } Snd.play('ui'); if (seasonSave(S)) store.del(TKEY); store.del(SN.KEY); seasonNew = null; openSeason(); };
  if (done) { Snd.play('winner'); window.LIFE.party($('#seasonBody .champ').parentNode, true); } }
function seasonSetup() { const N = seasonNew || (seasonNew = { humans: ['Big Jesse'], len: 6, holes: 3 }), H = store.get(SN.HALL, []), opt = (k, v, a, b) => `<button class="opt cupb" data-k="${k}" data-v="${v}" aria-pressed="${N[k] === v}"><b>${a}</b><small>${b}</small></button>`;
  $('#seasonBody').innerHTML = `<div class="head"><h2>New season</h2><button class="btn alt" id="sBack">${backTxt()}</button></div>
    <div class="plate box"><button class="btn alt infoB" id="sInfo">How it works</button><p class="deskOnly" style="margin:0 0 12px">Tour the world chasing points against the whole crew. You play each stop in a small group while the rest of the field posts scores. Majors pay double and the final pays triple.</p>
    <h3>Who is playing? <span class="muted">Up to 4, passing the device</span></h3><div class="seaCrew">${crew().map(n => `<button data-n="${esc(n)}" aria-pressed="${N.humans.includes(n)}"><img src="${SPR[n].src}" alt=""><b>${esc(n)}</b></button>`).join('')}</div>
    <h3>Season length</h3><div class="seaOpt">${opt('len', 6, '6 stops', '1 major')}${opt('len', 10, '10 stops', '2 majors')}</div><h3>Each round</h3><div class="seaOpt">${opt('holes', 3, '3 holes', 'Quick')}${opt('holes', 9, '9 holes', 'Full nine')}</div>
    <button class="btn big" id="sStart" style="width:100%;margin-top:16px">Start season</button></div>${H.length ? `<div class="plate box" style="margin-top:12px"><h3>Past champions</h3>${H.slice(0, 6).map(q => `<p style="margin:4px 0">${esc(q.name)}${q.human ? ' <span class="tag hum">You</span>' : ''} <span class="muted">· ${q.pts} points, ${q.n} stops</span></p>`).join('')}</div>` : ''}`;
  $('#sInfo').onclick = () => openInfo('Season', '<p>Tour the world chasing points against the whole crew. You play each stop in a small group while the rest of the field posts scores.</p><p>Majors pay double and the final pays triple.</p>');
  $('#sBack').onclick = seasonBack; $('#seasonBody').querySelectorAll('.seaOpt button').forEach(b => b.onclick = () => { Snd.play('hapSel'); N[b.dataset.k] = +b.dataset.v; seasonSetup(); });
  $('#seasonBody').querySelectorAll('.seaCrew button').forEach(b => b.onclick = () => { const n = b.dataset.n, i = N.humans.indexOf(n); if (i >= 0) { if (N.humans.length > 1) N.humans.splice(i, 1); } else { if (N.humans.length >= 4) N.humans.shift(); N.humans.push(n); } Snd.play('hapSel'); seasonSetup(); });
  $('#sStart').onclick = async e => { e.currentTarget.disabled = true; Snd.play('hapStart'); const h = tourPinOf('home'), S = SN.make({ humans: N.humans.slice(), len: N.len, holes: N.holes, home: h, stops: await seasonStops(), seed: Math.floor(Math.random() * 1e9) + 1 }); store.set(SN.KEY, S); openSeason(); }; }
function tourRandom() { seasonGo = null; const M = TOUR.M, L = M.pins.map((p, i) => i).filter(i => i !== M.tgt && !M.pins[i].done && !M.pins[i].home); M.tgt = L.length ? L[Math.floor(Math.random() * L.length)] : Math.floor(Math.random() * M.pins.length); Snd.play('hapSel'); tourNote(''); tourFly(); }
function tourHere() { worldOpen(); const a = TOUR.at(); worldRun(async (live, note) => { note('Looking for courses below you…'); const L = await window.WORLD.near(+a.lat.toFixed(2), +a.lon.toFixed(2), 60, note); if (!live()) return; worldList(L, ''); note(L.length ? 'Courses near the plane. Pick one.' : 'No mapped courses down there. Fly over some land and try again.', !L.length); }); }
/* Mode first, then the map: the picked mode waits in wantMode until a course is chosen. */
const MODES = { play: ['Tournament', () => { dashSelect = pracSelect = false; if (setupC === 0) setupC = 3; openSetup(); }], dash: ['Cart Dash', () => dashSetup()], ring: ['Golf Adventure', () => openAdv()], prac: ['Practice', () => pracOpen()], net: ['Play Online', () => netHost()] }; let wantMode = 'play';
function modeMap(k) { wantMode = k; seasonGo = null; show('tour'); setTimeout(() => tourNote(MODES[k][0] + ': pick a course'), 30); }
function modeGo() { MODES[wantMode][1](); }
function openModes() { show('modes'); }
function worldOpen() { seasonGo = null; $('#ovWorld').classList.add('on'); worldNote(''); worldList(store.get(WREC, []), 'Recent'); if (document.body.dataset.input !== 'touch') $('#wQ').focus(); }
function worldNote(t, bad) { const n = $('#wNote'); n.textContent = t; n.classList.toggle('bad', !!bad); }
function worldList(L, head) { $('#wList').innerHTML = (L.length && head ? `<h3>${esc(head)}</h3>` : '') + L.map((c, i) => `<button class="opt" data-i="${i}"><b>${esc(c.name)}</b><small>${esc(c.where || '')}</small></button>`).join(''); $('#wList').querySelectorAll('button').forEach(b => b.onclick = () => { Snd.play('hapSel'); worldPick(L[+b.dataset.i]); }); }
let wBusy = 0;
function worldRun(f) { const id = ++wBusy, live = () => id === wBusy && $('#ovWorld').classList.contains('on'), note = (t, bad) => { if (live()) worldNote(t, bad); }; $('#ovWorld').classList.add('busy'); return f(live, note).catch(e => { console.warn(e); note(e.message === 'too big' ? 'That area is too big to load. Try one course by name.' : e.message === 'limited' ? 'The free map server is asking us to slow down. Try again later.' : 'The free map server is not answering right now. Try again in a few minutes.', true); }).finally(() => { if (id === wBusy) $('#ovWorld').classList.remove('busy'); }); }
function worldSearch() { const q = $('#wQ').value.trim(); if (q.length < 3) { worldNote('Type at least 3 letters.', true); return; } $('#wQ').blur(); worldRun(async (live, note) => { note('Searching the world for “' + q + '”…'); const L = await window.WORLD.search(q, note); if (!live()) return; worldList(L, ''); note(L.length ? 'Pick a course.' : 'No course found. Try the full name, or add the city.', !L.length); }); }
function worldNear() { worldRun(async (live, note) => { note('Asking for your location…'); const at = await new Promise(r => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => r(p.coords), () => r(null), { timeout: 12000, maximumAge: 600000 }) : r(null)); if (!at) { note('No location. Search by name instead.', true); return; } note('Looking for courses near you…'); const L = await window.WORLD.near(+at.latitude.toFixed(2), +at.longitude.toFixed(2), 30, note); if (!live()) return; worldList(L, ''); note(L.length ? 'Pick a course.' : 'No mapped courses within 19 miles.', !L.length); }); }
function worldPick(c) { wBusy++; $('#ovWorld').classList.remove('on', 'busy'); tourNote(''); tourAim({ name: c.name, where: c.where, lat: c.lat, lon: c.lon, ref: c }); tourFly(); }
const sc2 = p => p && [p[0] * U, p[1] * U];
const metricHole = h0 => ({ // metric view of each hole: positions in meters, slopes unitless
  n: h0.n, name: h0.name, par: h0.par, vista: !!h0.vista, env: h0.env, bearing: h0.bearing || 0, blurb: h0.blurb, W: h0.W, wi: h0.wi, shadow: h0.shadow, golden: h0.golden, windRange: h0.windRange, cacti: h0.cacti, dress: h0.dress, src: h0,
  tee: sc2(h0.tee), pin: sc2(h0.pin), teeAim: sc2(h0.teeAim), bounds: h0.bounds.map(v => v * U),
  aims: h0.aims.map(a => ({ x: a.x * U, y: a.y * U, tag: a.tag })), hazard: { name: h0.hazard.name, x: h0.hazard.x * U, y: h0.hazard.y * U },
  bank: h0.bank && { y0: h0.bank.y0 * U, y1: h0.bank.y1 * U, k: h0.bank.k },
  slope(x, y, t) { return h0.slope.call(h0, x / U, y / U, t); }
});
const HOLES = HOLES_YD.map(metricHole);
const PAL = {
  desert: hex('#c8874f'), desert2: hex('#d69c60'), desert3: hex('#b5743f'), pebble: hex('#8e5a36'),
  shrub: hex('#7d8a34'), shrubL: hex('#a3ad48'), shrubD: hex('#4f5a24'),
  rough: hex('#3a8428'), fair: hex('#72b030'), green: hex('#86c036'), fringe: hex('#62a62e'),
  sand: hex('#f6e6b8'), wash: hex('#cdbf9f'), washD: hex('#9a8a72'), bank: hex('#b8744a'),
  path: hex('#d9d4c8'), pathE: hex('#7c766c'), rock: hex('#a94a28'), rockL: hex('#d9703c'), rockD: hex('#6e2a1a'),
  hard: hex('#c9a271'), hardC: hex('#93704a')
};
const vivid = c => { const m = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => clamp((m + (v - m) * 1.08) * .92, 0, 255)); };
function desertColor(x, y) {
  const n = vnoise(x / 6, y / 6), h = hash2(Math.floor(x * 2), Math.floor(y * 2));
  const cx = Math.floor(x / 3), cy = Math.floor(y / 3), hc = hash2(cx + 99, cy);
  if (hc < .14) { const ox = cx * 3 + 1.5 + (hash2(cx, cy + 7) - .5) * 1.4, oy = cy * 3 + 1.5 + (hash2(cx + 3, cy) - .5) * 1.4, d = Math.hypot(x - ox, y - oy), r = .6 + hc * 4;
    if (d < r) { const k = (x - ox) + (y - oy) * .6; return shade(k < -.2 ? PAL.shrubL : k > .3 ? PAL.shrubD : PAL.shrub, 1); }
    if (d < r + .7 && x > ox && y < oy + .4) return shade(PAL.desert3, .82); }
  if (h < .035) return shade(PAL.pebble, 1);
  return shade(n > .62 ? PAL.desert2 : n < .32 ? PAL.desert3 : PAL.desert, .94 + h * .1);
}
function envColor(E, x, y) { // out-of-play ground: this region's soil and grass
  const G = window.ENV.ground(E), n = vnoise(x / 7, y / 7), h = hash2(Math.floor(x * 2), Math.floor(y * 2)), c = h < .05 ? G[3] : n > .6 ? G[1] : n < .34 ? G[2] : G[0], k = .92 + h * .14; return rgb(Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)); }
function distField(C, pts, maxR) {
  const f = new Float32Array(C.tw * C.th).fill(1e9);
  for (let s = 0; s < pts.length - 1; s++) { const a = pts[s], b = pts[s + 1];
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - maxR - C.x0) * RES)), i1 = Math.min(C.tw - 1, Math.ceil((Math.max(a[0], b[0]) + maxR - C.x0) * RES));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - maxR - C.y0) * RES)), j1 = Math.min(C.th - 1, Math.ceil((Math.max(a[1], b[1]) + maxR - C.y0) * RES));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = segDist(C.x0 + (i + .5) / RES, C.y0 + (j + .5) / RES, a, b), k = j * C.tw + i; if (d < f[k]) f[k] = d; } }
  return f;
}
const courseCache = {};
function buildCourse(hi) {
  if (courseCache[hi]) return courseCache[hi];
  { const old = Object.keys(courseCache).filter(k => +k >= VISTA0); while (old.length > 3) delete courseCache[old.shift()]; } // big holes: keep only a few in memory
  const h = HOLES_YD[hi], [bx0, by0, bx1, by1] = h.bounds, PL = h.env ? Object.assign({}, PAL, Object.fromEntries(Object.entries(h.env.pal).map(([k, v]) => [k, vivid(hex(v))]))) : PAL, tw = (bx1 - bx0) * RES, th = (by1 - by0) * RES;
  const Q = h.W && wholeLink(h, PL), C = { hi, W: Q, hole: h, x0: bx0, y0: by0, tw, th, grid: new Uint8Array(tw * th), tex: new Uint32Array(tw * th), texIn: new Uint32Array(tw * th), edge: new Uint8Array(tw * th) };
  const DF = {}; for (const k in h.lines) DF[k] = distField(C, h.lines[k].pts, h.lines[k].r);
  const D = {}, keysD = Object.keys(DF);
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { const k = j * tw + i; for (const n of keysD) D[n] = DF[n][k]; C.grid[k] = h.type(bx0 + (i + .5) / RES, by0 + (j + .5) / RES, D); }
  { const raw = new Float32Array(tw * th), edge = Q ? () => 1 : (x, y) => clamp(Math.min(x - bx0, bx1 - x, y - by0, by1 - y) / 14, 0, 1);
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { const x = bx0 + (i + .5) / RES, y = by0 + (j + .5) / RES; raw[j * tw + i] = h.height(x, y, C.grid[j * tw + i]) * edge(x, y); }
    const blurH = (src, R) => { const d = new Float32Array(tw * th); for (let j = 0; j < th; j++) { let acc = 0, n = 0; for (let i = 0; i <= R && i < tw; i++) { acc += src[j * tw + i]; n++; }
        for (let i = 0; i < tw; i++) { d[j * tw + i] = acc / n; const a = i - R, b = i + R + 1; if (a >= 0) { acc -= src[j * tw + a]; n--; } if (b < tw) { acc += src[j * tw + b]; n++; } } } return d; };
    const blurV = (src, R) => { const d = new Float32Array(tw * th); for (let i = 0; i < tw; i++) { let acc = 0, n = 0; for (let j = 0; j <= R && j < th; j++) { acc += src[j * tw + i]; n++; }
        for (let j = 0; j < th; j++) { d[j * tw + i] = acc / n; const a = j - R, b = j + R + 1; if (a >= 0) { acc -= src[a * tw + i]; n--; } if (b < th) { acc += src[b * tw + i]; n++; } } } return d; };
    const out = blurV(blurH(blurV(blurH(raw, 4), 4), 4), 4);
    for (let k = 0; k < tw * th; k++) if (C.grid[k] === T.GREEN || (C.grid[k] === T.PATH && h.bank)) { const x = bx0 + (k % tw + .5) / RES, y = by0 + (((k / tw) | 0) + .5) / RES; if (C.grid[k] === T.GREEN) out[k] = h.height(x, y, T.GREEN); }
    C.hgt = out; }
  const SD = sunFall(h.bearing);
  TINT = h.golden ? [1.07, .93, .8] : [1, 1, 1];
  const at = (i, j) => (i < 0 || j < 0 || i >= tw || j >= th) ? T.DESERT : C.grid[j * tw + i];
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
    const x = bx0 + (i + .5) / RES, y = by0 + (j + .5) / RES, t = C.grid[j * tw + i], hh = hash2(i, j); let c;
    switch (t) {
      case T.FAIR: case T.TEE: if (Q && t === T.FAIR && wholeType(Q, x * U, y * U) === T.GREEN) { c = shade(PL.green, (Math.floor((x + y + 800) / 2.5) % 2 ? 1.04 : .98) * (.98 + hh * .04)); break; } c = shade(PL.fair, (Math.floor((y + 400) / 5) % 2 ? 1.07 : .95) * (.97 + hh * .05)); break;
      case T.GREEN: c = shade(PL.green, (Math.floor((x + y + 800) / 2.5) % 2 ? 1.04 : .98) * (.98 + hh * .04)); break;
      case T.FRINGE: c = shade(PL.fringe, .96 + hh * .07); break;
      case T.ROUGH: c = shade(PL.rough, .85 + vnoise(x / 2, y / 2) * .22 + hh * .06); break;
      case T.SAND: c = shade(PL.sand, (Math.floor((x * 1.5 + y * .5) * 2) % 3 === 0 ? .93 : 1) * (.98 + hh * .04)); break;
      case T.HARD: { const cr = vnoise(x * 1.3, y * 1.3), cr2 = Math.abs(cr - .5) < .03 || Math.abs(vnoise(x * .9 + 9, y * .9) - .5) < .025;
        c = cr2 ? shade(PAL.hardC, 1) : shade(PAL.hard, .94 + hh * .08); break; }
      case T.WASH: { const wc = 71 + .18 * x + 3 * Math.sin(x / 11), ww = 7.5 + 2 * Math.sin(x / 6 + 1), e = h.washEdge ? h.washEdge(x, y) : ww - Math.abs(y - wc);
        c = e < 1.1 ? shade(PAL.bank, .9 + hh * .15) : hh < .14 ? shade(PAL.washD, 1) : hh > .98 ? shade(PAL.pebble, 1.1) : shade(PAL.wash, .95 + vnoise(x / 3, y) * .1); break; }
      case T.PATH: { const edge = at(i - 1, j) !== T.PATH || at(i + 1, j) !== T.PATH || at(i, j - 1) !== T.PATH || at(i, j + 1) !== T.PATH;
        const bank = h.bank && y > h.bank.y0 && y < h.bank.y1; c = edge ? shade(PAL.pathE, 1) : shade(PAL.path, (bank ? (Math.floor(y) % 3 ? .9 : .82) : .97) + hh * .05); break; }
      case T.WATER: { const w = vnoise(x / 5, y / 2.2), sh = Math.abs(w - .5) < .03 + hh * .03; c = shade(sh ? hex('#7fd0e8') : w > .6 ? hex('#2f86b8') : hex('#256f9f'), .95 + hh * .08);
        if ([at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].some(v => v !== T.WATER)) c = shade(hex('#c9e8e4'), 1); break; }
      case T.ROCK: { const n0 = vnoise(x / 7 + 30, y / 7), gx = vnoise(x / 7 + 30.2, y / 7) - n0, gy = vnoise(x / 7 + 30, y / 7 + .2) - n0, k = -gx + gy * .5;
        c = shade(k > .004 ? PAL.rockL : k < -.004 ? PAL.rockD : PAL.rock, (Math.floor(y * 2) % 3 === 0 ? .88 : 1) * (.95 + hh * .08)); break; }
      case T.LOT: { const stripe = h.lotStripe ? h.lotStripe(x, y) : (Math.abs(((y - 283) % 6) - 3) < .25 && x < -121) ? 1 : 0, crack = Math.abs(vnoise(x * .8, y * .8) - .5) < .02;
        c = stripe ? shade(hex('#e8d890'), .9) : crack ? shade(hex('#2e2a30'), 1) : shade(hex('#55505a'), .92 + hh * .1 + vnoise(x / 4, y / 4) * .1); break; }
      default: { const yk = Q && t === T.DESERT ? wholeCell(Q, x * U, y * U) : -1; c = yk >= 0 && Q.W.yard[yk] ? yardColor(x, y) : h.env ? envColor(h.env, x, y) : desertColor(x, y); }
    }
    const grass = t === T.FAIR || t === T.ROUGH || t === T.FRINGE || t === T.TEE || t === T.GREEN, c0 = c;
    if (grass) { const n = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)];
      if (n.some(v => v === T.DESERT || v === T.ROCK || v === T.WASH || v === T.HARD || v === T.WATER)) c = shade(hex('#33601d'), 1);
      else if (t === T.GREEN && n.some(v => v !== T.GREEN)) c = shade(hex('#4f8f2c'), 1);
      else if (t === T.FAIR && n.some(v => v === T.ROUGH)) c = shade(PL.fair, .86); }
    if (t === T.SAND && [at(i - 1, j), at(i, j + 1), at(i + 1, j)].some(v => v !== T.SAND)) c = shade(hex('#b89a62'), 1);
    { // hillshade: low west-southwest sun, so slopes read at gameplay zoom
      const hg = C.hgt, i0 = Math.max(0, i - 1), i1 = Math.min(tw - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(th - 1, j + 1);
      const dx = (hg[j * tw + i1] - hg[j * tw + i0]) * RES / (i1 - i0), dy = (hg[j1 * tw + i] - hg[j0 * tw + i]) * RES / (j1 - j0);
      const lap = (hg[Math.max(0, j - 3) * tw + i] + hg[Math.min(th - 1, j + 3) * tw + i] + hg[j * tw + Math.max(0, i - 3)] + hg[j * tw + Math.min(tw - 1, i + 3)]) / 4 - hg[j * tw + i], ao = lap > 0 ? 1 - Math.min(.26, lap * .55) : 1 + Math.min(.06, -lap * .14); // hollows and bunker floors see less sky
      const k = clamp(1 + (dx * SD[0] + dy * SD[1]) * 2.4, .58, 1.42) * ao, cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255;
      c = rgb(cr * k, cg * k, cb * (k * .9 + .1));
      if (c0 !== c) { const r0 = c0 & 255, g0 = (c0 >> 8) & 255, b0 = (c0 >> 16) & 255; C.texIn[j * tw + i] = rgb(r0 * k, g0 * k, b0 * (k * .9 + .1));
        let e = 0; [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].forEach((v, q) => { if (v !== t) e |= 1 << q; }); C.edge[j * tw + i] = e || 15; } else C.texIn[j * tw + i] = c; }
    C.tex[j * tw + i] = c;
  }
  // billboards
  const objs = h.objects(); let seed = 7 + hi * 1000;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tAt = (x, y) => { const i = Math.floor((x - bx0) * RES), j = Math.floor((y - by0) * RES); return (i < 0 || j < 0 || i >= tw || j >= th) ? 255 : C.grid[j * tw + i]; };
  let made = 0;
  for (let k = 0; made < h.cacti && k < 9000; k++) {
    const x = bx0 + 3 + rnd() * (bx1 - bx0 - 6), y = by0 + 3 + rnd() * (by1 - by0 - 6);
    if (tAt(x, y) !== T.DESERT || [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => tAt(x + a, y + b) !== T.DESERT && tAt(x + a, y + b) !== T.ROCK)) continue;
    if (objs.some(o => Math.hypot(o.x - x, o.y - y) < 7)) continue;
    if (rnd() < .72) objs.push({ k: 'cactus', x, y, h: 4.2 + rnd() * 3.2, v: Math.floor(rnd() * 3) }); else objs.push({ k: 'rock', x, y, h: 1.2 + rnd() * 1.2, v: Math.floor(rnd() * 2) });
    made++;
  }
  if (!Q) for (let y = by0 + 6; y < by1; y += 16) objs.push({ k: 'stake', x: bx0 + .6, y, h: 1.1 }, { k: 'stake', x: bx1 - .6, y, h: 1.1 });
  const tx = h.tee[0], ty = h.tee[1];
  void tx; void ty;
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].pending) { const t = tAt(objs[i].x, objs[i].y); if (t !== T.DESERT || objs.some(q => q !== objs[i] && q.k === 'cactus' && Math.hypot(q.x - objs[i].x, q.y - objs[i].y) < 3)) objs.splice(i, 1); }
  // publish in meters: grid/texture arrays are unchanged, only their coordinates and heights are relabeled
  C.hole = HOLES[hi]; C.x0 = bx0 * U; C.y0 = by0 * U; C.res = TPM; for (let k = 0; k < C.hgt.length; k++) C.hgt[k] *= U;
  objs.forEach(o => { o.x *= U; o.y *= U; for (const f of ['h', 'w', 'r', 'low', 'top']) if (o[f] != null) o[f] *= U; });
  { // reference-sized props (meters): a 1.8 m adult, a 2.4 m cart, 0.3 m tee blocks, saguaros of every age
    const Hm = HOLES[hi], tee = Hm.tee, ta = Hm.teeAim, F = norm(ta[0] - tee[0], ta[1] - tee[1]), Rt = [F[1], -F[0]], at = (r, f) => [tee[0] + Rt[0] * r + F[0] * f, tee[1] + Rt[1] * r + F[1] * f];
    C.teeF = F; C.teeR = Rt; C.teeAt = at;
    for (const sd of [-2.6, 2.6]) { const [x, y] = at(sd, .5); objs.push({ k: 'marker', x, y, h: .3, w: .36 }); }
    const ty = Math.atan2(F[0], F[1]); [[-6.7, 11.5, 0, -1.45], [-9.6, 15.2, 1, -1.2]].forEach(([r, f, v, hd]) => { const [x, y] = at(r, f); objs.push({ k: 'cart', x, y, h: CART.h, w: CART.len, v, yaw: ty + hd }); });
    objs.forEach(o => { if (o.k === 'cactus') o.h = 2.4 + hash2(Math.floor(o.x * 7), Math.floor(o.y * 7)) ** 1.7 * 8.6; // 2.4 m youngsters to 11 m old-timers
      else if (o.k === 'truck') { o.h = 1.9; o.w = 5.6; } else if (o.k === 'cart') { o.h = CART.h; o.w = CART.len; } else if (o.k === 'stake') o.h = 1; }); }
  try { C.lights = holeLights(HOLES[hi], C); for (const L of C.lights) objs.push({ k: 'tower', x: L.x, y: L.y, h: 20, w: 3.1 }); } catch (e) { C.lights = []; }
  objs.forEach(o => o.gz = o.k === 'house' ? footZ(C, o) : gzC(C, o.x, o.y)); C.objs = objs; C.far = Q ? wholeFar(C, h) : []; C.col = objs.filter(o => o.k === 'cactus' || o.k === 'tree' || o.k === 'mesa'); wallsFor(C, h);
  // minimap
  const pad = Q ? 40 : 0, mx0 = bx0 - pad, my0 = by0 - pad, mW = bx1 - bx0 + 2 * pad, mH = by1 - by0 + 2 * pad; C.mb = { x0: mx0 * U, y0: my0 * U, w: mW * U };
  const mkMap = (mxW, mxH) => { const sc = Math.min(mxW / mW, mxH / mH), mw = Math.round(mW * sc), mh = Math.round(mH * sc), [mm, mc] = cv(mw, mh), md = mc.createImageData(mw, mh), m32 = new Uint32Array(md.data.buffer);
    for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) { const x = mx0 + (i + .5) / sc, y = my0 + (j + .5) / sc, u = Math.floor((x - bx0) * RES), v = Math.floor((y - by0) * RES), k = u >= 0 && v >= 0 && u < tw && v < th ? -1 : Q ? wholeCell(Q, x * U, y * U) : -2; m32[(mh - 1 - j) * mw + i] = k === -1 ? C.tex[v * tw + u] : k >= 0 ? Q.tex[k] : envTile(h.env)[((v & 127) << 7) | (u & 127)]; }
    mc.putImageData(md, 0, 0); return { mm, mw, mh }; };
  { const a = mkMap(48, 104), b = mkMap(78, 146); C.mm = a.mm; C.mmW = a.mw; C.mmH = a.mh; C.mmBig = b; }
  C.playable = []; for (let k = 0; k < tw * th; k++) { const t = C.grid[k]; if (t === T.ROUGH || t === T.FAIR || t === T.FRINGE || t === T.WASH || t === T.HARD) C.playable.push(k); }
  TINT = [1, 1, 1];
  return (courseCache[hi] = C);
}
function sunFall(b) { const a = 249 * Math.PI / 180 - (b || 0); return [-Math.sin(a), -Math.cos(a)]; }
/* ---------- walls, fences and hedges (whole.js cuts them into panels) ---------- */
function wallsFor(C, h) { const Q = C.W; C.walls = []; C.wallAt = null; if (!Q || !Q.W.walls || !Q.W.walls.length) return; const m = C.wallAt = new Map(), key = (i, j) => i * 8191 + j;
  for (const w of Q.W.walls) { const a = Q.f.in(w[0], w[1]), b = Q.f.in(w[2], w[3]), o = { k: 'wall', m: w[4], ax: a[0] * U, ay: a[1] * U, bx: b[0] * U, by: b[1] * U, h: w[5] * U }; o.x = (o.ax + o.bx) / 2; o.y = (o.ay + o.by) / 2; o.ga = gzC(C, o.ax, o.ay) - .12; o.gb = gzC(C, o.bx, o.by) - .12; o.gz = (o.ga + o.gb) / 2; const l = Math.hypot(o.bx - o.ax, o.by - o.ay) || 1; o.nx = (o.by - o.ay) / l; o.ny = -(o.bx - o.ax) / l; o.sd = Math.floor(hash2(Math.round(w[0]), Math.round(w[1])) * 4); C.walls.push(o); if (o.m === 'r') continue; // a retaining wall is only an edge: balls and carts go over it
    for (let i = Math.floor((Math.min(o.ax, o.bx) - 1.6) / 6); i <= Math.floor((Math.max(o.ax, o.bx) + 1.6) / 6); i++) for (let j = Math.floor((Math.min(o.ay, o.by) - 1.6) / 6); j <= Math.floor((Math.max(o.ay, o.by) + 1.6) / 6); j++) { const k = key(i, j), q = m.get(k); q ? q.push(o) : m.set(k, [o]); } } }
const wallsNear = (C, x, y) => C.wallAt && C.wallAt.get(Math.floor(x / 6) * 8191 + Math.floor(y / 6));
function wallHit(b, C, px, py, ev) { // did the ball cross a panel below its top on this step? Stone sends it back, a hedge swallows it
  const L = wallsNear(C, b.x, b.y); if (!L) return false; for (const o of L) { const d0 = (px - o.ax) * o.nx + (py - o.ay) * o.ny, d1 = (b.x - o.ax) * o.nx + (b.y - o.ay) * o.ny; if (d0 * d1 > 0 || (d0 === 0 && d1 === 0)) continue; const u = d0 / (d0 - d1 || 1), x = px + (b.x - px) * u, y = py + (b.y - py) * u, s = ((x - o.ax) * (o.bx - o.ax) + (y - o.ay) * (o.by - o.ay)) / ((o.bx - o.ax) ** 2 + (o.by - o.ay) ** 2 || 1); if (s < -.02 || s > 1.02 || b.z - lerp(o.ga, o.gb, clamp(s, 0, 1)) > o.h + .1) continue;
    const vn = b.vx * o.nx + b.vy * o.ny, soft = o.m === 'h', e = soft ? .06 : o.m === 'c' ? .22 : o.m === 'f' ? .34 : .5, f = soft ? .12 : .78, tx = b.vx - vn * o.nx, ty = b.vy - vn * o.ny; b.vx = tx * f - vn * o.nx * e; b.vy = ty * f - vn * o.ny * e; if (b.vz > 0) b.vz *= .6; if (b.ax != null) b.ax = b.ay = 0; const sd = d0 >= 0 ? 1 : -1; b.x = x + o.nx * sd * .06; b.y = y + o.ny * sd * .06; b.hit = 'wall'; if (Math.abs(vn) > 1.2) ev && ev(soft ? 'hedge' : o.m === 's' || o.m === 'b' ? 'wall' : 'fence'); return true; } return false; }
function gzC(C, x, y) { // bilinear terrain height in meters
  const fx = (x - C.x0) * TPM - .5, fy = (y - C.y0) * TPM - .5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, tw = C.tw, th = C.th, H = C.hgt;
  if (C.W && (i < 0 || j < 0 || i >= tw - 1 || j >= th - 1)) return wholeZ(C.W, x, y);
  const g = (a, b) => (a < 0 || b < 0 || a >= tw || b >= th) ? 0 : H[b * tw + a];
  return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v);
}
function gradC(C, x, y) { const e = .55; return [(gzC(C, x + e, y) - gzC(C, x - e, y)) / (2 * e), (gzC(C, x, y + e) - gzC(C, x, y - e)) / (2 * e)]; }
function typeAtC(C, x, y) { const i = Math.floor((x - C.x0) * TPM), j = Math.floor((y - C.y0) * TPM); if (i < 0 || j < 0 || i >= C.tw || j >= C.th) { if (!C.W) return T.OB; const t = wholeType(C.W, x, y); return t === T.GREEN ? T.FAIR : t; } return C.grid[j * C.tw + i]; }
/* ---------- the whole course around the hole being played (whole.js) ----------
   Q holds the shared ground plus this hole's place on it: cell = c0 + c1*x + c2*y, d0 + d1*x + d2*y for hole metres x, y. */
function wholeYards(W) { // a watered yard round every house and the clubhouse
  const m = W.yard = new Uint8Array(W.w * W.h), g = W.res, spot = (x, y, r) => { const ci = (x - W.x0) * g, cj = (y - W.y0) * g, R = r * g; for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(W.h - 1, cj + R); j++) for (let i = Math.max(0, Math.floor(ci - R)); i <= Math.min(W.w - 1, ci + R); i++) { const d = Math.hypot(i - ci, j - cj) / R + (vnoise(i / 4, j / 4) - .5) * .5; if (d < 1) m[j * W.w + i] = 1; } };
  W.houses.forEach(p => spot(p[0], p[1], 13)); if (!W.decor) W.decor = sceneFor(W); if (W.lodge) spot(W.lodge[0], W.lodge[1], 15); }
const yardColor = (x, y) => shade(vnoise(x / 5, y / 5) > .6 ? [122, 148, 62] : [98, 132, 52], .88 + vnoise(x / 2, y / 2) * .2);
function wholePaint(W, PL, E) { if (W.col) return; wholeYards(W); const n = W.w * W.h, col = W.col = new Uint32Array(n), t = W.type; W.tex = new Uint32Array(n); W.env = E;
  for (let j = 0; j < W.h; j++) for (let i = 0; i < W.w; i++) { const k = j * W.w + i, q = t[k], hh = hash2(i, j), x = i / W.res, y = j / W.res; let c;
    if (q === T.FAIR || q === T.TEE) c = shade(PL.fair, (Math.floor((x + y) / 8) % 2 ? 1.06 : .95) * (.97 + hh * .05)); else if (q === T.GREEN) c = shade(PL.green, .98 + hh * .05); else if (q === T.FRINGE) c = shade(PL.fringe, .94 + hh * .07); else if (q === T.ROUGH) c = shade(PL.rough, .85 + vnoise(x / 2, y / 2) * .22 + hh * .06);
    else if (q === T.SAND) c = shade(PL.sand, .95 + hh * .05); else if (q === T.PATH) c = shade(PAL.path, .92 + hh * .08); else if (q === T.WASH) c = shade(PAL.wash, .92 + vnoise(x / 3, y) * .1 + hh * .05);
    else if (q === T.WATER) { const edge = i && j && i < W.w - 1 && j < W.h - 1 && (t[k - 1] !== q || t[k + 1] !== q || t[k - W.w] !== q || t[k + W.w] !== q), w = vnoise(x / 5, y / 2.2); c = shade(edge ? hex('#a9d6dc') : Math.abs(w - .5) < .04 ? hex('#7fd0e8') : w > .6 ? hex('#2f86b8') : hex('#256f9f'), .95 + hh * .08); }
    else c = W.yard[k] ? yardColor(x, y) : envColor(E, x, y); col[k] = c; } }
function wholeLink(h, PL) { const W = h.W, f = window.WHOLE.frame({ bearing: h.bearing, at: h.at }), r = W.res, o = f.o; wholePaint(W, PL, h.env);
  const Q = { W, w: W.w, h: W.h, type: W.type, z: W.z, base: h.at[2], f, c: [(o[0] - W.x0) * r, f.R[0] * r / U, f.F[0] * r / U], d: [(o[1] - W.y0) * r, f.R[1] * r / U, f.F[1] * r / U] };
  Object.defineProperty(Q, 'tex', { get() { if (W.sunFor == null) wholeSun(W); return W.tex; } }); return Q; }
function wholeSun(W) { W.sunFor = 1; const [sx, sy] = sunFall(0), z = W.z, w = W.w, H_ = W.h, g = W.res * 1.2; // same low sun as the hole, turned to match its heading
  for (let j = 0; j < H_; j++) for (let i = 0; i < w; i++) { const k = j * w + i, dx = z[i < w - 1 ? k + 1 : k] - z[i ? k - 1 : k], dy = z[j < H_ - 1 ? k + w : k] - z[j ? k - w : k]; let m = 1 + (dx * sx + dy * sy) * g; m = m < .58 ? .58 : m > 1.42 ? 1.42 : m; const c = W.col[k]; W.tex[k] = rgb((c & 255) * m, (c >> 8 & 255) * m, (c >> 16 & 255) * (m * .9 + .1)); } }
function wholeCell(Q, x, y) { const a = Math.floor(Q.c[0] + Q.c[1] * x + Q.c[2] * y), b = Math.floor(Q.d[0] + Q.d[1] * x + Q.d[2] * y); return a < 0 || b < 0 || a >= Q.w || b >= Q.h ? -2 : b * Q.w + a; }
function wholeType(Q, x, y) { const k = wholeCell(Q, x, y); return k < 0 ? T.OB : Q.type[k]; }
function wholeZ(Q, x, y) { const p = Q.f.out(x / U, y / U); return (window.WHOLE.zAt(Q.W, p[0], p[1]) - Q.base) * U; }
const footZ = (C, o) => { let z = gzC(C, o.x, o.y); for (let a = 0; a < 8; a++) z = Math.min(z, gzC(C, o.x + Math.cos(a * .785) * o.w * .5, o.y + Math.sin(a * .785) * o.w * .5)); return z - .15; };
function wholeFar(C, h) { if (!h.W.decor) h.W.decor = sceneFor(h.W); // everything standing outside this hole's grid: trees, houses, the other flags and tees
  const Q = C.W, W = Q.W, E = h.env, SH = window.ENV.SHAPE, b = h.bounds, out = [], put = (p, m, o) => { const q = Q.f.in(p[0], p[1]); if (q[0] > b[0] + m && q[0] < b[2] - m && q[1] > b[1] + m && q[1] < b[3] - m) return; o.x = q[0] * U; o.y = q[1] * U; o.gz = o.k === 'house' ? footZ(C, o) : gzC(C, o.x, o.y); out.push(o); };
  W.trees.forEach((t, i) => { const tk = t[3] || E.trees[i % E.trees.length], sh = SH[tk], top = (3.4 + t[2] * 1.25) * sh[0] * U; if (W.lodge && Math.hypot(t[0] - W.lodge[0], t[1] - W.lodge[1]) < 15) return; put(t, 2, { k: tk === 'gorse' ? 'bush' : 'tree', tk, r: t[2] * Math.min(1, sh[1] / 2.3) * U, w: t[2] * sh[1] * U, top, h: top, max: 560 }); });
  W.houses.forEach((p, i) => put(p, 1, { k: 'house', h: (7.6 + hash2(i, 3) * 1.6) * U, w: 15.5 * U, v: Math.floor(hash2(i, 9) * 4), max: 620 })); W.shrubs.forEach((p, i) => put(p, 2, { k: 'shrub', h: 1.2, v: i % 3, max: 170 }));
  const plants = E.plants || (E.id === 'desert' ? [] : null); if (plants) { const n = Math.min(900, W.w * W.h / W.res / W.res / 900); for (let k = 0; k < n; k++) { const x = W.x0 + hash2(k, 21) * W.w / W.res, y = W.y0 + hash2(k, 22) * W.h / W.res; if (window.WHOLE.at(W, x, y) !== T.DESERT) continue; const big = plants.length && k % 4 === 0; put([x, y], 0, big ? plants[0] === 'sag' ? { k: 'cactus', h: 3 + hash2(k, 5) * 5, v: k % 3, max: 380 } : { k: 'joshua', h: 3.6 + hash2(k, 5) * 3, v: k % 3, max: 340 } : { k: 'shrub', h: .9 + hash2(k, 6) * 1.1, v: k % 3, max: 150 }); } }
  W.holes.forEach((q, i) => { if (i === h.wi) return; const F = norm(q.pin[0] - q.tee[0], q.pin[1] - q.tee[1]), R = [F[1], -F[0]], near = (o, r, f) => [o[0] + R[0] * r + F[0] * f, o[1] + R[1] * r + F[1] * f]; const add = (p, o) => { put(p, -1e6, o); }; void add;
    const all = (p, o) => { const e = Q.f.in(p[0], p[1]); o.x = e[0] * U; o.y = e[1] * U; o.gz = gzC(C, o.x, o.y); out.push(o); }; all(q.pin, { k: 'oflag', n: q.n, max: 900 }); all(near(q.tee, -3, 0), { k: 'marker', h: .3, w: .36, max: 90 }); all(near(q.tee, 3, 0), { k: 'marker', h: .3, w: .36, max: 90 });
    if (i % 2 === 0) all(near(q.tee, -11, 9), { k: 'cart', h: CART.h, w: CART.len, v: 0, yaw: Math.atan2(F[0], F[1]) - h.bearing + .5, max: 330 }); else all(near(q.pin, 23, -20), { k: 'cart', h: CART.h, w: CART.len, v: 0, yaw: Math.atan2(F[0], F[1]) - h.bearing - .7, max: 330 }); });
  if (!W.decor) W.decor = sceneFor(W); W.decor.forEach(d => { const e = Q.f.in(d.p[0], d.p[1]), o = Object.assign({ k: 'scene', x: e[0] * U, y: e[1] * U }, d); o.gz = d.lodge ? footZ(C, o) : gzC(C, o.x, o.y); out.push(o); });
  W.flags.forEach(p => { const e = Q.f.in(p[0], p[1]); out.push({ k: 'oflag', x: e[0] * U, y: e[1] * U, gz: gzC(C, e[0] * U, e[1] * U), max: 900 }); }); return out; }
function sceneFor(W) { // boulders along the water, flower beds by tees and greens, and the clubhouse by the last green
  const out = [], at = (x, y) => window.WHOLE.at(W, x, y), g = W.res, step = Math.max(5, Math.round(7 * g)), okD = t => t === T.DESERT || t === T.ROUGH, taken = []; const far = (x, y, d) => taken.every(q => Math.hypot(q[0] - x, q[1] - y) > d), put = (n2, x, y, h, w, max, d = 6) => { if (!far(x, y, d)) return false; taken.push([x, y]); out.push({ n2, p: [x, y], h, w, max }); return true; };
  for (let j = 2; j < W.h - 2 && out.length < 420; j += step) for (let i = 2; i < W.w - 2; i += step) { const k = j * W.w + i; if (W.type[k] === T.WATER) continue; let near = 0; for (let a = 0; a < 8 && !near; a++) { const u = i + Math.round(Math.cos(a * .785) * step), v = j + Math.round(Math.sin(a * .785) * step); if (u >= 0 && v >= 0 && u < W.w && v < W.h && W.type[v * W.w + u] === T.WATER) near = 1; } const r = hash2(i, j); if (!near || r > .62 || !okD(W.type[k])) continue; const x = W.x0 + (i + r) / g, y = W.y0 + (j + hash2(j, i)) / g; if (!okD(at(x, y))) continue; const big = .8 + hash2(i + 5, j) * 1.1; put(r < .3 ? 'rock2' : r < .52 ? 'rock1' : 'flowers', x, y, r < .3 ? 1.5 * big : r < .52 ? 1.2 * big : 1.1, r < .3 ? 2.3 * big : r < .52 ? 1.85 * big : 2.9, 260, 4); }
  W.holes.forEach((h, i) => { const F = norm(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]), R = [F[1], -F[0]], P2 = (o, a, b) => [o[0] + R[0] * a + F[0] * b, o[1] + R[1] * a + F[1] * b]; const dl = Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]); for (const [a, b, n] of [[-13, 7, 'flowers'], [13, 9, 'flowers'], [-6.5, 27, 'flowers'], [7, 33, 'rock2'], [9.5, 36, 'flowers'], [-10, 46, 'rock1'], [-12.5, 49, 'flowers'], [13, 62, 'flowers'], [-17, 84, 'rock2'], [18, 104, 'flowers'], [-21, 128, 'flowers'], [22, 150, 'rock1']]) { if (b > dl - 30) continue; const q = P2(h.tee, a, b); if (okD(at(q[0], q[1])) && okD(at(...P2(h.tee, a * 1.15, b)))) put(n, q[0], q[1], n === 'flowers' ? 1.25 : 1.3, n === 'flowers' ? 3.3 : 2, 260); } for (let a = 0; a < 7; a++) { const an = -1.1 + a * .37, d = 21 + hash2(i, a) * 7, q = P2(h.pin, Math.sin(an) * d, Math.cos(an) * d); if (okD(at(q[0], q[1])) && W.holes.every((o, k) => k === i || Math.hypot(o.tee[0] - q[0], o.tee[1] - q[1]) > 14)) put(a % 3 === 1 ? 'rock1' : 'flowers', q[0], q[1], a % 3 === 1 ? 1.3 : 1.15, a % 3 === 1 ? 2 : 3, 260); } });
  const last = W.holes[Math.min(W.holes.length, 18) - 1], F = norm(last.pin[0] - last.tee[0], last.pin[1] - last.tee[1]); let best = null; for (let a = -8; a <= 8; a++) for (let d = 38; d < 120; d += 9) { const an = Math.atan2(F[0], F[1]) + a * .16, x = last.pin[0] + Math.sin(an) * d, y = last.pin[1] + Math.cos(an) * d; let ok = true; for (let q = 0; q < 12 && ok; q++) ok = okD(at(x + Math.cos(q * .52) * 9, y + Math.sin(q * .52) * 9)); if (!ok || !okD(at(x, y)) || W.holes.some(h => h.line.some((p, k, L) => k && segDist(x, y, L[k - 1], p) < 26))) continue; const s = d + Math.abs(a) * 7; if (!best || s < best.s) best = { s, x, y }; }
  if (best) { out.push({ n2: 'lodge', p: [best.x, best.y], h: 9.5, w: 12.5, max: 700, lodge: true }); W.lodge = [best.x, best.y]; } return out; }
/* One panel, drawn a couple of pixels at a time so it keeps true perspective right up to the lens. */
const WALLTEX = {}, WTW = 48, WTH = 20;
function wallTex(m, lit) { const key = m + lit; if (WALLTEX[key]) return WALLTEX[key]; const [c, x] = cv(WTW, WTH), k = [.62, .82, 1.04][lit], R = (a, b, w, h, col, g = 1) => { const q = hex(col); x.fillStyle = `rgb(${q.map((v, i) => Math.min(255, Math.round(v * (k * g) + (k < .9 ? [0, 4, 16][i] : 0)))).join()})`; x.fillRect(a, b, w, h); };
  if (m === 's') { R(0, 0, WTW, WTH, '#6a6258'); for (let y = 3, r = 0; y < WTH; r++) { const h = 3 + (r % 2); for (let a = -(r * 5 % 7), i = 0; a < WTW; i++) { const w = 5 + Math.floor(hash2(i, r + 3) * 6), g = .82 + hash2(i + 9, r) * .36, col = ['#b0a693', '#a39a8c', '#bdb29c', '#94907f'][Math.floor(hash2(r, i) * 4)]; R(a + 1, y, w - 1, h - 1, col, g); R(a + 1, y, w - 2, 1, '#d8cfb8', g); if (hash2(i, r + 40) > .86) R(a + 2, y + 1, 2, 1, '#7f9a4c'); a += w; } y += h; } for (let a = 0; a < WTW; a += 6) { R(a, 0, 6, 3, '#6a6258'); R(a, 0, 5, 2, '#cbbfa6', .9 + hash2(a, 7) * .2); } }
  else if (m === 'b') { R(0, 0, WTW, WTH, '#d8c0a0'); for (let i = 0; i < 60; i++) R(Math.floor(hash2(i, 1) * WTW), 3 + Math.floor(hash2(i, 2) * (WTH - 4)), 2, 1, hash2(i, 3) > .5 ? '#e4cfb2' : '#c9b08e'); R(0, 0, WTW, 2, '#efe0c8'); R(0, 2, WTW, 1, '#a58c6c'); R(0, WTH - 2, WTW, 2, '#a99070'); R(0, 0, 4, WTH, '#cbb292'); R(0, 0, 4, 1, '#f4e8d4'); R(4, 3, 1, WTH - 3, '#a58c6c'); }
  else if (m === 'r') { R(0, 0, WTW, WTH, '#5a4430'); for (let y = 0; y < WTH; y += 7) { R(0, y, WTW, 6, '#8a6a48', .92 + hash2(y, 3) * .2); R(0, y, WTW, 1, '#b08c62'); R(Math.floor(hash2(y, 5) * 40), y, 1, 6, '#4a3724'); } for (let a = 0; a < WTW; a += 16) R(a, 0, 2, WTH, '#6e5236'); }
  else if (m === 'f') { for (let a = 0; a < WTW; a += 4) { const g = .9 + hash2(a, 5) * .2; R(a, 1, 3, WTH - 1, '#b58a5a', g); R(a, 1, 1, WTH - 1, '#cfa674', g); R(a + 1, 0, 1, 1, '#cfa674', g); } R(0, 5, WTW, 2, '#8a6238'); R(0, 14, WTW, 2, '#8a6238'); }
  else if (m === 'c') { for (let a = 0; a < WTW; a += 12) { R(a, 0, 2, WTH, '#4a5058'); R(a, 0, 1, WTH, '#8a929c'); } R(0, 1, WTW, 1, '#6a727c'); R(0, 10, WTW, 1, '#5a626c'); R(0, WTH - 3, WTW, 1, '#5a626c'); }
  else { R(0, 3, WTW, WTH - 3, '#3a6426'); for (let a = 0; a < WTW; a += 3) { const h = Math.floor(hash2(a, 8) * 3); R(a, 1 + h, 4, 4, '#4d8030'); R(a, 1 + h, 2, 1, '#9acb52'); } for (let i = 0; i < 90; i++) { const a = Math.floor(hash2(i, 4) * WTW), b = 5 + Math.floor(hash2(i, 6) * (WTH - 7)), q = hash2(i, 9); R(a, b, 2, 2, q > .66 ? '#6fa23c' : q > .33 ? '#507f31' : '#2c4f1e'); } R(0, WTH - 2, WTW, 2, '#24401a'); }
  return (WALLTEX[key] = c); }
const WV = { z: 0 };
function wallVis(vis) { { const me = G.phase !== 'flyover' && G.phase !== 'dash' && curP(), q = me && projG(me.x, me.y); WV.z = q ? q.z : 0; } const d0 = B.d[0], d1 = B.d[1], hs = Math.hypot(d0, d1) || 1, S = [SUN[0], SUN[1]], sh = hole().shadow || 1.8, al = .3 * (1 - Math.max(LX.cloud - .3, 0) * .75) * (1 - LX.night * .5); for (const o of COURSE.walls) { const dx = o.x - cam.x, dy = o.y - cam.y, f = (dx * d0 + dy * d1) / hs; if (f < .5 || Math.abs(dx * d1 - dy * d0) / hs > f * (W / 2 + 20) / cam.f + 5 || f > (o.m === 'c' ? 170 : o.m === 'r' ? 130 : o.m === 'f' ? 280 : 420) + cam.z * 2) continue; const p = proj(o.x, o.y, o.gz); if (!p || p.z < 1 || p.x < -90 - 4 * p.s || p.x > W + 90 + 4 * p.s || p.y < -10 || o.h * p.s < (o.m === 'r' ? 1.6 : 1.2)) continue;
    if (f < 120 && o.m !== 'c' && o.m !== 'r') { const q = [[o.ax, o.ay, 0], [o.bx, o.by, 0], [o.bx + S[0] * o.h * sh, o.by + S[1] * o.h * sh, 0], [o.ax + S[0] * o.h * sh, o.ay + S[1] * o.h * sh, 0]].map(v => projG(v[0], v[1])); if (q.every(Boolean)) { ctx.fillStyle = `rgba(34,18,58,${al.toFixed(3)})`; ctx.beginPath(); q.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.fill(); } }
    vis.push([o, p]); } }
function drawWall(o, p) { let x0 = o.ax, y0 = o.ay, g0 = o.ga, x1 = o.bx, y1 = o.by, g1 = o.gb, u0 = 0, u1 = 1; const dz = (x, y, g) => (x - cam.x) * B.d[0] + (y - cam.y) * B.d[1] + (g - cam.z) * B.d[2], za = dz(x0, y0, g0), zb = dz(x1, y1, g1), near = .8; if (za < near && zb < near) return; if (za < near) { u0 = (near - za) / (zb - za); x0 = lerp(o.ax, o.bx, u0); y0 = lerp(o.ay, o.by, u0); g0 = lerp(o.ga, o.gb, u0); } if (zb < near) { u1 = (near - za) / (zb - za); x1 = lerp(o.ax, o.bx, u1); y1 = lerp(o.ay, o.by, u1); g1 = lerp(o.ga, o.gb, u1); }
  let a = proj(x0, y0, g0), b = proj(x1, y1, g1); if (!a || !b) return; if (a.x > b.x) { const t = a; a = b; b = t; const q = u0; u0 = u1; u1 = q; } const face = ((cam.x - o.x) * o.nx + (cam.y - o.y) * o.ny) > 0 ? 1 : -1, sun = -(o.nx * SUN[0] + o.ny * SUN[1]) * face, T_ = wallTex(o.m, LX.night > .5 ? 1 : sun > .35 ? 2 : sun > -.3 ? 1 : 0), L = Math.max(0, Math.floor(a.x)), Rr = Math.min(W, Math.ceil(b.x) + .5), wpx = Math.max(.5, b.x - a.x), st = wpx < 3 ? wpx : 2, veil = WV.z && p.z < WV.z - .4 && Math.abs(p.x - W / 2) < W * .45;
  if (veil) ctx.globalAlpha = .28; for (let x = L; x < Rr; x += st) { const t = clamp((x + st / 2 - a.x) / wpx, 0, 1), s = lerp(a.s, b.s, t), y = lerp(a.y, b.y, t), u = u0 + (u1 - u0) * (t * b.s === 0 ? 0 : t * b.s / lerp(a.s, b.s, t) * 1), h = o.h * s; ctx.drawImage(T_, clamp(Math.floor(u * WTW), 0, WTW - 1), 0, 1, WTH, x, Math.round((y - h) * 2) / 2, st, Math.max(1, Math.round(h * 2) / 2)); } if (veil) ctx.globalAlpha = 1; }
function wholeVis(vis) { const d0 = B.d[0], d1 = B.d[1], hs = Math.hypot(d0, d1) || 1; for (const o of COURSE.far) { const dx = o.x - cam.x, dy = o.y - cam.y, f = (dx * d0 + dy * d1) / hs; if (f < 1 || f > o.max + cam.z * 2) continue; const p = proj(o.x, o.y, o.gz); if (!p || p.z < 2 || p.x < -90 || p.x > W + 90 || p.y < -10 || (o.h && o.h * p.s < 1.5)) continue; if (f < 130 && o.k !== 'marker' && o.k !== 'oflag') drawShadow(o.x, o.y, o.k === 'tree' ? o.top * .9 : o.h, o.k === 'tree' ? o.r * .8 : o.k === 'house' ? o.w * .42 : o.k === 'cart' ? .62 : .4, o.k); vis.push([o, p]); } }
function wholeFlag(o, p) { const h = Math.max(6, Math.round(FLAG_M * p.s)); flagOn(Math.round(p.x), Math.round(p.y), h, Math.max(4, Math.round(h * .36)), FLAG_RED, false, false, Math.max(1, Math.round(.04 * p.s)), o.n || 0); }
function wholeLabels() { const W_ = COURSE.W; if (!W_) return; for (const o of COURSE.far) { if (o.k !== 'oflag' || !o.n) continue; const p = proj(o.x, o.y, o.gz + 2.4); if (!p || p.z > 620 || p.x < 8 || p.x > W - 8) continue; const y = p.y - OY; if (y < 40 || y > 190) continue; const s = String(o.n), w = 6 + s.length * 8; plate(p.x - w / 2, y - 15, w, 12); txt(s, Math.round(p.x) + 1, Math.round(y) - 13, 8, '#ffe680', 'center'); }
  if (G.ride) { const h = hole(), a = 'NEXT TEE', b = 'HOLE ' + h.n + ' · ' + h.name; const w = Math.min(W - 8, Math.max(b.length * 8 + 20, 120)); plate(W / 2 - w / 2, 196, w, 34); txt(a, W / 2, 202, 8, '#fff', 'center'); txt(b, W / 2, 216, 8, '#ffd23f', 'center'); } }
/* Between holes you ride there; the first hole opens on the whole property from the air. */
function wholeOpen() { const Q = COURSE.W, h = hole(); if (!Q) return; const W = Q.W; if (G.rideFrom != null && W.holes[G.rideFrom] && G.rideFrom !== h.wi) { const g = W.holes[G.rideFrom].pin, to = Q.f.out(9, -7), d = Math.hypot(to[0] - g[0], to[1] - g[1]);
    if (d > 35 && d < 900) { const n = norm(to[0] - g[0], to[1] - g[1]), P = window.WHOLE.road(W, [g[0] + n[0] * 21, g[1] + n[1] * 21], to).map(p => Q.f.in(p[0], p[1]).map(v => v * U)), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = L[L.length - 1]; G.ride = { P, L, len, t: 0, T: settings.reduce ? 1.2 : clamp(len / 21, 2.8, 8), yaw: null }; rideStep(0); G.flyKeys[0] = Object.assign({}, cam); G.fly = 0; return; } }
  if (settings.reduce) return; const cx = (W.x0 + W.w / W.res / 2), cy = (W.y0 + W.h / W.res / 2), c = Q.f.in(cx, cy), t = h.tee, dx = t[0] / U - c[0], dy = t[1] / U - c[1], m = Math.hypot(dx, dy) || 1, S = Math.min(1100, Math.max(W.w, W.h) / W.res), k = m > 40 ? [dx / m, dy / m] : [0, -1], x = (c[0] + k[0] * S * .62) * U, y = (c[1] + k[1] * S * .62) * U; G.flyKeys.unshift({ x, y, z: S * .5 * U, yaw: Math.atan2(-k[0], -k[1]), pitch: 36 * DEG, f: FOCAL }); }
function rideAt(t) { const R = G.ride, u = clamp(t / R.T, 0, 1), s = (u < .15 ? u * u / .3 : u > .85 ? .85 - (1 - u) * (1 - u) / .3 + .0 : u - .075) / .85 * R.len, at = q => { q = clamp(q, 0, R.len); let i = 1; while (i < R.L.length - 1 && R.L[i] < q) i++; const f = (q - R.L[i - 1]) / (R.L[i] - R.L[i - 1] || 1); return [lerp(R.P[i - 1][0], R.P[i][0], f), lerp(R.P[i - 1][1], R.P[i][1], f)]; }, a = at(Math.min(s, R.len - 1)), b = at(Math.min(s + 6, R.len)); return { x: at(s)[0], y: at(s)[1], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; }
function rideStep(dt) { const R = G.ride; R.t += dt; const q = rideAt(R.t); R.yaw = R.yaw == null ? q.yaw : R.yaw + angDiff(q.yaw - R.yaw) * Math.min(1, dt * 2.6); const F = [Math.sin(R.yaw), Math.cos(R.yaw)], x = q.x - F[0] * 11, y = q.y - F[1] * 11, z = Math.max(gz(q.x, q.y) + 5.2, gz(x, y) + 3.2); Object.assign(cam, { x, y, z: dt ? lerp(cam.z, z, Math.min(1, dt * 4)) : z, yaw: R.yaw, pitch: 13 * DEG, f: FOCAL }); Object.assign(camT, cam); if (R.t >= R.T) { G.flyKeys[0] = Object.assign({}, cam); G.ride = null; G.fly = 0; } }
/* The course map: the real ground from above with every hole on it. */
function wholeMap(cnv, W_, base, n, next, done) { const h0 = HOLES[base], E = h0.env, PL = Object.assign({}, PAL, Object.fromEntries(Object.entries(E.pal).map(([k, v]) => [k, vivid(hex(v))]))); wholePaint(W_, PL, E); if (W_.sunFor == null) wholeSun(W_);
  const ext = L => { const P = L.flatMap(q => [q.tee, q.pin]), X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)]; }, b0 = base >= WORLD0 ? WORLD0 : VISTA0, [ex, ey] = ext(W_.holes);
  // a long thin 18 is shown one nine at a time, so the numbers stay readable
  const f9 = W_.holes.length === 18 && Math.max(ex, ey) > Math.min(ex, ey) * 2.6 ? ((next >= 0 ? next : base) - b0 >= 9 ? 9 : 0) : -1, inV = i => f9 < 0 || (i >= f9 && i < f9 + 9);
  const P = []; W_.holes.forEach((q, i) => { if (inV(i)) P.push(q.tee, q.pin); }); const m = 55; let x0 = Math.min(...P.map(p => p[0])) - m, x1 = Math.max(...P.map(p => p[0])) + m, y0 = Math.min(...P.map(p => p[1])) - m, y1 = Math.max(...P.map(p => p[1])) + m; const turn = y1 - y0 > (x1 - x0) * 1.15, w = 480, h = Math.round(clamp(w * (turn ? (x1 - x0) / (y1 - y0) : (y1 - y0) / (x1 - x0)), 150, 420)), k = turn ? Math.max((y1 - y0) / w, (x1 - x0) / h) : Math.max((x1 - x0) / w, (y1 - y0) / h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  cnv.width = w; cnv.height = h; const c = cnv.getContext('2d'), im = c.createImageData(w, h), a = new Uint32Array(im.data.buffer), wo = (i, j) => turn ? [cx + (j - h / 2) * k, cy + (i - w / 2) * k] : [cx + (i - w / 2) * k, cy - (j - h / 2) * k], pt = p => turn ? [(p[1] - cy) / k + w / 2, (p[0] - cx) / k + h / 2] : [(p[0] - cx) / k + w / 2, -(p[1] - cy) / k + h / 2];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = wo((i >> 1 << 1) + 1, (j >> 1 << 1) + 1), u = Math.floor((p[0] - W_.x0) * W_.res), v = Math.floor((p[1] - W_.y0) * W_.res); a[j * w + i] = u >= 0 && v >= 0 && u < W_.w && v < W_.h ? W_.tex[v * W_.w + u] : envColor(E, p[0], p[1]); } c.putImageData(im, 0, 0);
  c.fillStyle = 'rgba(20,50,18,.8)'; W_.trees.forEach(t => { const p = pt(t); c.fillRect(Math.round(p[0]) - 1, Math.round(p[1]) - 1, 3, 3); });
  W_.holes.forEach((q, i) => { if (!inV(i)) return; const id = VISTA0 + i, hi = base >= WORLD0 ? WORLD0 + i : id, on = hi >= base && hi < base + n, A = pt(q.tee), Z = pt(q.pin), nx = hi === next, dn = done >= 0 && hi <= done && on; c.globalAlpha = on ? 1 : .45; c.strokeStyle = nx ? '#ffd23f' : 'rgba(255,255,255,.75)'; c.lineWidth = nx ? 3 : 1.5; c.setLineDash(nx ? [] : [4, 4]); c.beginPath(); c.moveTo(...A); q.line.slice(1, -1).forEach(p => c.lineTo(...pt(p))); c.lineTo(...Z); c.stroke(); c.setLineDash([]); c.fillStyle = '#ff3a1a'; c.fillRect(Z[0] - 1, Z[1] - 9, 2, 9); c.fillRect(Z[0] + 1, Z[1] - 9, 6, 4); });
  c.font = '12px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; W_.holes.forEach((q, i) => { if (!inV(i)) return; const hi = (base >= WORLD0 ? WORLD0 : VISTA0) + i, on = hi >= base && hi < base + n, A = pt(q.tee), nx = hi === next, dn = done >= 0 && hi <= done && on, s = String(q.n), bw = 10 + s.length * 12; c.globalAlpha = on ? 1 : .55; const x = clamp(Math.round(A[0]), bw / 2 + 2, w - bw / 2 - 2), y = clamp(Math.round(A[1]), 12, h - 12); c.fillStyle = '#17121f'; c.fillRect(x - bw / 2 - 1, y - 10, bw + 2, 20); c.fillStyle = nx ? '#ffd23f' : dn ? '#4a8f3a' : '#353a4a'; c.fillRect(x - bw / 2 + 1, y - 8, bw - 2, 16); c.fillStyle = nx ? '#17121f' : '#fff'; c.fillText(s, x + 1, y + 1); }); c.globalAlpha = 1; }
function makeDesertTile() { const a = new Uint32Array(128 * 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) a[j * 128 + i] = desertColor(i / RES + 500, j / RES + 500); return a; }
function envTile(E) { if (E.tile) return E.tile; const a = E.tile = new Uint32Array(128 * 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) a[j * 128 + i] = envColor(E, i / RES + 500, j / RES + 500); return a; }
function reliefSpot(C, x, y) { // nearest playable spot, no nearer the hole
  const pin = C.hole.pin, d0 = Math.hypot(pin[0] - x, pin[1] - y); let best = -1, bd = 1e18, any = -1, ad = 1e18;
  for (const k of C.playable) { const px = C.x0 + (k % C.tw + .5) / TPM, py = C.y0 + (((k / C.tw) | 0) + .5) / TPM, dd = (px - x) ** 2 + (py - y) ** 2;
    if (dd < ad) { ad = dd; any = k; } if (dd < bd && Math.hypot(pin[0] - px, pin[1] - py) >= d0 - yd(.5)) { bd = dd; best = k; } }
  const k = best >= 0 ? best : any; return [C.x0 + (k % C.tw + .5) / TPM, C.y0 + (((k / C.tw) | 0) + .5) / TPM];
}

/* ---------- ball physics (shared by play, estimates and CPU) ---------- */
function newBall(x, y) { return { skLanded: false, soft: false, x, y, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, g: GRAV, mode: 'rest', keep: .1, t: 0, trail: null, hit: null, hitSet: null, land: null, lipped: false, banked: false, sx: x, sy: y }; }
function launchBall(b, shot, w, C = COURSE) {
  if (w && shot.special === 'steady-line') w = { x: w.x * .15, y: w.y * .15 };
  if (w && shot.special === 'shaka-spin') { const c = Math.cos(shot.yaw), s = Math.sin(shot.yaw), x = (w.x * c - w.y * s) * .4; w = { x: w.x - x * c, y: w.y + x * s }; } // 40% off the crosswind only
  b.sp = shot.special || null; b.luckyDone = false; b.greenHit = false;
  const dx = Math.sin(shot.yaw), dy = Math.cos(shot.yaw); b.t = 0; b.sx = b.x; b.sy = b.y; b.hit = null; b.hitSet = new Set(); b.land = null; b.banked = false; b.lipped = false; b.z = gzC(C, b.x, b.y); b.spin = shot.spin || 0; b.spinPow = shot.spinPow || 0; b.spun = false;
  if (shot.putt) { Object.assign(b, { vx: dx * shot.v0, vy: dy * shot.v0, vz: 0, ax: 0, ay: 0, mode: 'roll', land: [b.x, b.y] }); return; }
  const vh = shot.carry / shot.T, a = 2 * shot.curve / (shot.T * shot.T);
  Object.assign(b, { vx: dx * vh, vy: dy * vh, vz: 4 * shot.apex / shot.T, g: 8 * shot.apex / (shot.T * shot.T), ax: (w ? w.x : 0) + dy * a, ay: (w ? w.y : 0) - dx * a, keep: shot.keep, mode: 'air' });
}
function groundContact(b, C, ev) {
  const t = typeAtC(C, b.x, b.y); if (t === T.OB) { b.mode = 'rest'; return; }
  if (t === T.WATER) { b.vx = b.vy = b.vz = 0; b.mode = 'rest'; if (!b.land) b.land = [b.x, b.y]; ev && ev('splash'); return; }
  const S = SURF[t], h = C.hole, bk = h.bank;
  if (t === T.PATH && bk && !b.banked && b.y > bk.y0 && b.y < bk.y1) {
    if (!b.land) b.land = [b.x, b.y]; const sp = Math.hypot(b.vx, b.vy), k = norm(h.pin[0] - b.x, h.pin[1] - b.y);
    b.vx = k[0] * sp * bk.k; b.vy = k[1] * sp * bk.k; b.vz = Math.max(Math.abs(b.vz) * .5, yd(2)); b.banked = true; b.mode = 'hop'; ev && ev('bank');
    if (b.sp === 'lucky-kick' && !b.luckyDone) { b.luckyDone = true; b.vx *= 1.3; b.vy *= 1.3; b.vz += yd(1.2); ev && ev('lucky'); } return;
  }
  const roller = b.sp === 'heavy-roller' && b.mode === 'air' && (t === T.FAIR || t === T.HARD || t === T.TEE) ? 1.12 : 1, green = (t === T.GREEN || t === T.FRINGE) && b.sp === 'planned-that' && !b.greenHit ? 1.6 : 1; if (t === T.GREEN || t === T.FRINGE) b.greenHit = true;
  let k = Math.min(.97, (b.mode === 'air' ? (b.hit ? .2 : b.keep) * S.keep : .85) * roller * green); if (green > 1) k = Math.max(k, .5); const vin = Math.abs(b.vz), first = b.mode === 'air';
  if (b.soft) k *= first ? .42 : .7; // Cart Dash Soft Landing: less bounce and rollout
  b.vx *= k; b.vy *= k; b.vz = Math.abs(b.vz) * S.b * (b.mode === 'air' ? .35 : .5);
  if (first && b.spin && !b.hit && t !== T.SAND) { const sp = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / sp, dy = b.vy / sp, add = b.spin * b.spinPow * (t === T.GREEN || t === T.FRINGE ? 1 : .6); b.vx += dx * add; b.vy += dy * add; b.spun = true; ev && ev(b.spin < 0 ? 'backspin' : 'topspin'); }
  { const gr = gradC(C, b.x, b.y), kick = vin * (first ? .45 : .3); b.vx -= gr[0] * kick; b.vy -= gr[1] * kick; }
  if (first && b.sp === 'shaka-spin') { b.vx *= .775; b.vy *= .775; b.vz *= .775; } // about 35% less rollout
  if (first && b.sp === 'ace-chase') b.vz *= .775; // the first bounce goes 40% less high
  if (t === T.PATH && b.sp === 'lucky-kick' && !b.luckyDone) { b.luckyDone = true; const sp = Math.hypot(b.vx, b.vy) || 1; b.vx *= Math.max(1.8, yd(6) / sp); b.vy *= Math.max(1.8, yd(6) / sp); b.vz = Math.max(b.vz, yd(2.5)); b.mode = 'hop'; ev && ev('lucky'); }
  if (b.track) b.bounces = (b.bounces || []).concat([[b.x, b.y, t]]);
  if (!b.land) b.land = [b.x, b.y]; if (t === T.PATH) b.pathHit = true;
  ev && ev(t === T.SAND ? 'sand' : t === T.PATH ? 'path' : t === T.HARD || t === T.LOT ? 'clack' : 'land');
  if (b.vz > yd(.8)) b.mode = 'hop'; else { b.vz = 0; b.mode = 'roll'; }
}
function cupCheck(b, C, ev) {
  const pin = C.hole.pin, d = Math.hypot(b.x - pin[0], b.y - pin[1]) / U; if (b.z - gzC(C, b.x, b.y) > yd(.2)) return false; const sp = Math.hypot(b.vx, b.vy) / U; // compared in yards
  if (d < .068 && sp < 1.9 * (1 - (d / .068) ** 2 * .45)) { b.mode = 'cup'; b.x = pin[0]; b.y = pin[1]; b.vx = b.vy = 0; b.z = gzC(C, b.x, b.y); return true; }
  if (d < .1 && !b.lipped && sp >= 1) { // caught the edge
    { if (d < .068 || sp > 1.5) { b.lipped = true; const a = (b.x - pin[0]) * b.vy - (b.y - pin[1]) * b.vx > 0 ? 1 : -1, ang = a * (.5 + Math.min(.6, sp * .08)), c = Math.cos(ang), s = Math.sin(ang);
      [b.vx, b.vy] = [(b.vx * c - b.vy * s) * .55, (b.vx * s + b.vy * c) * .55]; b.lipOut = true; ev && ev('lip'); } }
  }
  return false;
}
function stepBall(b, dt, C, ev) {
  b.t += dt; const wx0 = b.x, wy0 = b.y;
  if (b.mode === 'air') {
    b.vx += b.ax * dt; b.vy += b.ay * dt; b.vz -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; wallHit(b, C, wx0, wy0, ev);
    if (b.trail && b.trail.length < 1500) b.trail.push([b.x, b.y, b.z]);
    for (const o of C.col) { const dx = o.x - b.x, dy = o.y - b.y; if (dx > 2.8 || dx < -2.8 || dy > 2.8 || dy < -2.8 || b.hitSet.has(o)) continue;
      const oz = b.z - (o.gz || 0);
      if (o.k === 'cactus' && oz < o.h * .95 && dx * dx + dy * dy < .3) { b.hitSet.add(o); b.hit = 'cactus'; b.vx *= -.12; b.vy *= -.12; b.vz = Math.min(b.vz, 0); b.ax = b.ay = 0; ev && ev('cactus'); }
      else if (o.k === 'tree' && oz > o.low && oz < o.top && dx * dx + dy * dy < o.r * o.r) { b.hitSet.add(o); b.hit = 'tree'; b.vx *= .22; b.vy *= .22; b.vz = Math.min(b.vz, 0) * .3; b.ax = b.ay = 0; ev && ev('tree'); }
      else if (o.k === 'mesa' && oz < o.h && Math.abs(dx) < o.w / 2 && Math.abs(dy) < o.w / 2) { b.hitSet.add(o); b.hit = 'mesa'; b.vx *= -.3; b.vy *= -.3; b.vz = Math.min(b.vz, 0); b.ax = b.ay = 0; ev && ev('mesa'); } }
    const g0 = gzC(C, b.x, b.y); if (b.z <= g0 && b.t > .05) { b.z = g0; groundContact(b, C, ev); if (b.mode !== 'rest') cupCheck(b, C, ev); }
  } else if (b.mode === 'hop') {
    b.vz -= GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; wallHit(b, C, wx0, wy0, ev);
    const g1 = gzC(C, b.x, b.y); if (b.z <= g1) { b.z = g1; groundContact(b, C, ev); }
    if (b.mode !== 'rest') cupCheck(b, C, ev);
  } else if (b.mode === 'roll') {
    const t = typeAtC(C, b.x, b.y); if (t === T.OB) { b.mode = 'rest'; return; } if (t === T.WATER) { b.vx = b.vy = 0; b.mode = 'rest'; ev && ev('splash'); return; }
    const S0 = SURF[t], S = (b.sp === 'heavy-roller' && (t === T.FAIR || t === T.HARD)) || (b.sp === 'planned-that' && (t === T.GREEN || t === T.FRINGE)) ? Object.assign({}, S0, { dec: S0.dec * (b.sp === 'heavy-roller' ? .85 : .7) }) : S0, s = C.hole.slope(b.x, b.y, t) || gradC(C, b.x, b.y);
    if (b.track && (b.track.length === 0 || Math.hypot(b.x - b.track[b.track.length - 1][0], b.y - b.track[b.track.length - 1][1]) > .55)) b.track.push([b.x, b.y]);
    if (s) { b.vx -= s[0] * GRAV * .9 * dt; b.vy -= s[1] * GRAV * .9 * dt; }
    const sp = Math.hypot(b.vx, b.vy), ns = Math.max(0, sp - S.dec * dt); if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt; wallHit(b, C, wx0, wy0, ev); b.z = gzC(C, b.x, b.y);
    if (cupCheck(b, C, ev)) return;
    if (ns < yd(.035) && (!s || Math.hypot(s[0], s[1]) * GRAV * .9 < S.dec * .95)) { b.vx = b.vy = 0; b.mode = 'rest'; }
  }
}
function runBall(b, C, dt, ev, maxT = 40) { while (b.mode !== 'rest' && b.mode !== 'cup' && b.t < maxT) stepBall(b, dt, C, ev); if (b.mode !== 'cup') b.mode = 'rest'; return b; }

/* ---------- shot model: ratings drive it ---------- */
const powerMult = g => 1 + (g.power - 7) * .035;
/* signature specials: one charge per round; the golfer's normal stats stay active */
const SPECIAL = {
  'heavy-roller': { col: '#ffb04a', ok: (p, k) => k === 'full' && p.club <= 1 ? null : 'Driver or hybrid only' },
  'steady-line': { col: '#7dd8ff', ok: (p, k) => k !== 'putt' ? null : 'Not for putts' },
  'send-it': { col: '#ff5a2a', ok: (p, k) => k === 'full' ? null : 'Full shots only' },
  'picture-perfect': { col: '#ffe680', ok: (p, k) => k !== 'putt' && p.club >= 2 ? null : 'Iron or wedge only' },
  'sand-wizard': { col: '#f6e6b8', ok: (p, k) => p.lie === T.SAND && k !== 'putt' ? null : 'Bunker shots only' },
  'planned-that': { col: '#7dff6a', ok: (p, k) => p.lie === T.ROUGH && p.club === WG ? null : 'Wedge from the rough only' },
  'tilt-meter': { col: '#ff6a5a', ok: () => null },
  'lucky-kick': { col: '#ffd23f', ok: (p, k) => k !== 'putt' ? null : 'Not for putts' },
  'dialed-in': { col: '#ff8a5a', ok: (p, k) => k !== 'putt' ? null : 'Not for putts' },
  'clutch-mode': { col: '#c9a8ff', ok: (p, k) => k === 'putt' ? null : 'Putts only' },
  'dig-it-out': { col: '#9be05a', ok: (p, k) => p.lie === T.ROUGH && k === 'full' ? null : 'Full shot from the rough only' },
  'shaka-spin': { col: '#4ad0ff', ok: (p, k) => k !== 'putt' && p.club >= 2 ? null : 'Iron or wedge only' },
  'tiger-read': { col: '#ffb03a', ok: (p, k) => k === 'putt' && p.lie === T.GREEN ? null : 'Putts from the green only' },
  'night-drive': { col: '#7a8cff', ok: (p, k) => k === 'full' && p.club === 0 && p.lie === T.TEE && !p.teed ? null : 'Driver off the tee only' },
  'ace-chase': { col: '#ff7ac8', ok: (p, k) => k !== 'putt' && hole().par === 3 && p.lie === T.TEE && !p.teed ? null : 'Par 3 tee shots only' }
};
const spId = p => p && p.g && p.g.special ? p.g.special.id : null;
function specialBlock(p, kind = shotKind(p)) { if (!p || !spId(p)) return 'No special'; if (advIs('kill')) return 'Not in croquet'; if (p.specialUsed) return 'Used this round'; return SPECIAL[spId(p)].ok(p, kind); }
const armed = (p, id) => !!(p && p.armed && spId(p) === id);
function lieCarry(g, lie) { return lie === T.SAND ? .6 + .03 * g.shortGame : (SURF[lie] || SURF[2]).lie; }
function shotKind(p, club = p.club, tgt = G.tgt) { return club === PT ? 'putt' : club === WG && tgt <= CHIP_MAX + .01 && p.lie !== T.SAND ? 'chip' : 'full'; }
function carryMax(p, club = p.club, kind = shotKind(p, club), low = p.low) {
  if (kind === 'putt') return G.puttMax; const lc = armed(p, 'sand-wizard') && p.lie === T.SAND ? .92 : armed(p, 'dig-it-out') && p.lie === T.ROUGH && kind === 'full' ? 1 : lieCarry(p.g, p.lie);
  if (armed(p, 'send-it') && kind === 'full') return CLUBS[club].carry * powerMult(p.g) * lc * (low ? .75 : 1) * 1.15;
  if (kind === 'chip') return CHIP_MAX * lc;
  return CLUBS[club].carry * powerMult(p.g) * lc * (low ? .75 : 1);
}
function zoneRating(p, kind) { if (kind === 'putt') return p.bag && bladed(p) ? Math.max(1, p.g.putting - 3) : p.g.putting; if (kind === 'chip' || p.lie === T.SAND || (p.club === WG && pinDistP(p) <= yd(100))) return p.g.shortGame; return p.g.accuracy; }
function zoneW(p, kind) { const r = zoneRating(p, kind), base = (.05 + .011 * r) * (kind === 'full' ? 1 : 1.25) * (armed(p, 'send-it') ? .7 : 1) * (armed(p, 'sand-wizard') ? 1.8 : 1) * (armed(p, 'dig-it-out') ? 1.3 : 1) * (armed(p, 'tiger-read') ? 1.2 : 1) * (armed(p, 'ace-chase') ? 1.25 : 1);
  const dsh = p.dashSteady ? 1.35 : 1;
  const itm = dsh * (kind === 'full' && settings.optItems !== false ? (p.hazy > 0 ? .85 : 1) * (p.focus > 0 ? 1.3 : 1) : 1); // HAZY SWING narrows 15%, FOCUS widens 30% (full swings only)
  if (kind === 'putt') return base; return itm * base * (p.lie === T.SAND ? .55 + .045 * p.g.shortGame : (SURF[p.lie] || SURF[2]).zone); }
function shotParams(p, kind, P, low) {
  const c = CLUBS[p.club], max = carryMax(p, p.club, kind, low), carry = max * P;
  if (kind === 'chip') return low ? { carry, T: 1.6 * (.6 + .4 * P), apex: yd(1.2), keep: .42 } : { carry, T: 2.6 * (.5 + .5 * P), apex: yd(9) * (.45 + .55 * P), keep: .16 };
  if (low) return { carry, T: c.T * (.45 + .55 * P) * .62, apex: yd(Math.min(1.9, 1 + toYd(carry) * .006)), keep: Math.max(.4, c.keep * 3) };
  if (armed(p, 'heavy-roller') && p.club <= 1 && kind === 'full') return { carry, T: c.T * (.45 + .55 * P) * .9, apex: c.apex * (.3 + .7 * P) * .5, keep: c.keep * 1.08 };
  return { carry, T: c.T * (.45 + .55 * P), apex: c.apex * (.3 + .7 * P) * (p.lie === T.SAND ? (armed(p, 'sand-wizard') ? 1.7 : 1.1) : 1), keep: c.keep };
}
function resolveShot(p, kind, P, e, yaw, det) {
  const R = det ? () => 0 : gauss, r = zoneRating(p, kind), w = zoneW(p, kind), ae = Math.abs(e), ex = Math.max(0, ae - w), sg = e < 0 ? -1 : 1, miss = 1.35 - .05 * r;
  if (kind === 'putt') {
    const D = G.puttMax * P * (1 + R() * (.035 + (10 - r) * .01)) * (1 - ex * .5), ang = ae <= w ? e / w * (1.6 - .1 * r) * DEG : sg * ((1.6 - .1 * r) + ex * 8 * miss) * DEG;
    let v0 = Math.sqrt(2 * SURF[T.GREEN].dec * Math.max(yd(.05), D)); if (advIs('kill')) v0 *= Math.sqrt(SURF[T.TEE].dec / SURF[T.GREEN].dec); else if (p.lie !== T.GREEN) v0 *= Math.sqrt(SURF[p.lie].dec / SURF[T.GREEN].dec) * .7 + .3;
    return { putt: true, yaw: yaw + ang, v0, tag: !det && ae <= w * .25 ? 'PURE' : '', special: p.armed ? spId(p) : null };
  }
  const sp = shotParams(p, kind, P, p.low); let carry = sp.carry * (1 + R() * (kind === 'chip' ? .085 - r * .004 : .055 - r * .003)), ang, curve = 0, tag = '';
  const inA = 2.6 - .18 * r;
  const k = kind === 'chip' ? .6 : 1;
  if (ae <= w) { ang = e / w * inA * DEG * k; if (ae < w * .25) tag = 'PURE'; }
  else { ang = sg * (inA + ex * 14 * miss) * DEG * k; curve = sg * ex * carry * .15 * miss * k; carry *= 1 - ex * .3; tag = ex > .1 ? (sg > 0 ? 'SLICE' : 'HOOK') : ''; }
  if (ae > .92) { carry *= .45; ang = sg * 20 * DEG; curve = 0; tag = 'SHANK'; }
  const out = { yaw: yaw + ang, carry: Math.max(yd(1.5), carry), T: sp.T, apex: sp.apex, curve, keep: sp.keep * (1 + R() * .22), tag: det ? '' : tag, special: p.armed ? spId(p) : null };
  if (out.special === 'night-drive' && tag === 'PURE') { out.carry *= 1.12; out.T *= 1.05; out.night = true; } // only a perfect strike earns it, so the aiming marker shows the normal carry
  if (out.special === 'picture-perfect') { out.spin = -1; out.spinPow = spinPower(p) * (ae <= w ? 1.8 : 1); }
  return out;
}
function puttMaxFor(d) { return yd([4, 8, 14, 24, 40].find(m => m >= toYd(d) * 1.35) || 60); }

/* ---------- tournament state ---------- */
const G = { players: [], holeIdx: 0, winds: [], cur: -1, phase: 'idle', ff: false, banner: null, fly: 0, cpu: null, order: [], po: null, winner: -1, practice: null, speed: 1, auto: false, mute: false, tgt: yd(100), aim: 0, puttMax: yd(8), relief: null, debug: {} };
let COURSE = null;
const hole = () => HOLES[G.holeIdx];
const curP = () => G.players[G.cur];
const pinDistP = p => Math.hypot(hole().pin[0] - p.x, hole().pin[1] - p.y);
const typeAt = (x, y) => typeAtC(COURSE, x, y);
const activeIdx = () => G.po ? G.po.alive.slice() : G.players.map((_, i) => i);
const regTotal = p => p.scores.reduce((a, b) => a + (b || 0), 0);
const parThru = n => HOLES.slice(CUP.base, CUP.base + Math.min(n, CUP.n)).reduce((a, h) => a + h.par, 0);
function newPlayer(s) { return { name: s.name, human: s.human, num: s.num, scores: [], pens: [], po: [], strokes: 0, penNow: 0, holed: false, teed: false, x: 0, y: 0, lie: T.TEE, prevX: 0, prevY: 0, prevLie: T.TEE, club: 0, low: false, specialUsed: false, armed: false, g: ROSTER.find(r => r.name === s.name) }; }
function randWinds() { const lw = liveWinds(); G.windKey = lw ? LIVE.key : null; return lw || HOLES.map(h => ({ mph: Math.round(h.windRange[0] + Math.random() * (h.windRange[1] - h.windRange[0])), dir: Math.random() * Math.PI * 2 })); }
const wind = () => { const w = G.winds[G.holeIdx] || { mph: 0, dir: 0 }; return { x: Math.sin(w.dir) * w.mph * WIND_K, y: Math.cos(w.dir) * w.mph * WIND_K, mph: w.mph, dir: w.dir }; };

function startTournament(slots, season = null) {
  if (G.net && !G.net.starting) netExit();
  G.season = season; G.practice = null; G.mode = null; G.ring = null; G.calib = false; document.body.classList.remove('calib'); $('#bReset').hidden = true; G.backlotDone = false; G.lotTime = null; G.saidCount = {}; G.players = slots.map(newPlayer); G.holeIdx = CUP.base; G.po = null; G.winner = -1; G.winds = randWinds(); G.order = G.players.map((_, i) => i); if (G.net) netWinds();
  startHole();
}
function prevScore(p) { if (G.po) return G.po.round === 1 ? p.scores[CUP.n - 1] : p.po[G.po.round - 2]; return p.scores[cupK() - 1]; }
function startHole() { liveWindSync();
  COURSE = buildCourse(G.holeIdx); const act = activeIdx();
  G.voiced = new Set(); act.forEach(i => { const p = G.players[i]; p.scr = false; p.strokes = 0; p.penNow = 0; p.holed = false; p.teed = false; [p.x, p.y] = hole().tee; p.lie = T.TEE; p.prevX = p.x; p.prevY = p.y; p.prevLie = T.TEE; });
  G.players.forEach((p, i) => { if (!act.includes(i)) p.holed = true; });
  if (cupK() > 0 || G.po) G.order = G.order.filter(i => act.includes(i)).sort((a, b) => prevScore(G.players[a]) - prevScore(G.players[b])); // stable: ties keep order
  else G.order = act.slice();
  if (G.mode === 'adv') advHole();
  G.cur = -1; G.relief = null; G.banner = null; beginFlyover(); show('game'); layout(); saveTournament();
}
function saveTournament() {
  if (G.net || G.practice || G.mode === 'rings' || G.mode === 'dash' || G.mode === 'adv') return;
  store.set(TKEY, { v: 2, home18: 1, cup: CUP.id, season: G.season || null, wid: CUP.id === 'world' ? WM.M.id : null, backlotDone: !!G.backlotDone, lotTime: G.lotTime || null, holeIdx: G.holeIdx, winds: G.winds, order: G.order, po: G.po, done: G.phase === 'holeDone', next: G.next || null,
    players: G.players.map(p => ({ name: p.name, human: p.human, num: p.num, specialUsed: !!p.specialUsed, item: p.item || null, hazy: p.hazy || 0, focus: p.focus || 0, scores: p.scores, pens: p.pens, po: p.po, strokes: p.strokes, penNow: p.penNow, holed: p.holed, teed: p.teed, x: p.x, y: p.y, lie: p.lie, prevX: p.prevX, prevY: p.prevY, prevLie: p.prevLie })) });
}
function resumeTournament(s) { setCup(s.cup); G.season = s.season || null;
  G.practice = null; G.players = s.players.map(q => Object.assign(newPlayer(q), q, { g: ROSTER.find(r => r.name === q.name), club: 0, low: false, armed: false }));
  G.holeIdx = s.holeIdx; G.winds = s.winds; G.order = s.order; G.po = s.po; G.winner = -1; G.next = s.next; G.backlotDone = !!s.backlotDone; G.lotTime = s.lotTime; COURSE = buildCourse(G.holeIdx);
  if (s.done) { G.phase = 'holeDone'; showHoleScreen(); return; }
  show('game'); layout(); G.cur = -1; G.relief = null; beginFlyover(true);
}

/* ---------- camera ---------- */
const cam = { x: 0, y: -10, z: 6, yaw: 0, pitch: .3, f: FOCAL }, camT = { x: 0, y: -10, z: 6, yaw: 0, pitch: .3, f: FOCAL };
let frame = { e: .23, f: 880, yb: 225 }, B = null;
/* Shot camera: behind the ball on the aim line, which puts it behind and a little right of the golfer (he stands left of the ball).
   Its distance is set so the golfer's rear sheet lands at exactly 1:1 (one sheet pixel = one screen pixel); the elevation is solved so
   the target sits high in the frame. Everything else (carts, flags, terrain, shadows) goes through the same projection. */
const RIG = { full: { f: 880, yb: 225, yt: 66 }, chip: { f: 520, yb: 225, yt: 70 }, putt: { f: 440, yb: 222, yt: 100 } };
function rigDist(f, yb) { return f * MPR / Math.cos(Math.atan((yb - HC0) / f)); } // camera-to-ball distance that gives sheet scale 1
function solveFrame(D, kind, x = 0, y = 0, yaw = 0) {
  const R = RIG[kind] || RIG.full, f = R.f, Dist = rigDist(f, R.yb), off = Math.atan((R.yb - HC0) / f), F = [Math.sin(yaw), Math.cos(yaw)];
  const lift = isPort() && kind === 'full' ? OY * .42 : 0, yt = R.yt - lift;
  const g0 = COURSE ? gz(x, y) : 0, dz = COURSE ? gz(x + F[0] * D, y + F[1] * D) - g0 : 0; let best = null;
  for (let e = 5 * DEG; e <= 58 * DEG; e += .25 * DEG) { const hc = Dist * Math.sin(e), Bk = Dist * Math.cos(e);
    if (COURSE && gz(x - F[0] * Bk, y - F[1] * Bk) + 1.4 > g0 + hc) continue; // keep the lens above the ground behind the ball
    const pitch = e - off, yT = HC0 + f * Math.tan(Math.atan2(hc - dz, Bk + D) - pitch), err = Math.abs(yT - yt) + (yT < 26 - lift ? 400 : 0);
    if (!best || err < best.err) best = { e, err, f, yb: R.yb, Dist, hc, back: Bk, pitch }; }
  return best || { e: 20 * DEG, f, yb: R.yb, Dist, hc: Dist * Math.sin(20 * DEG), back: Dist * Math.cos(20 * DEG), pitch: 20 * DEG - off };
}
function frameFor(p) { const k = shotKind(p); frame = solveFrame(k === 'putt' ? clamp(G.tgt, 1.5, 40) : clamp(Math.max(G.tgt, 20), 20, 260), k, p.x, p.y, G.aim); }
function aimCamTarget(snap) {
  const p = curP(); if (!p) return; const F = [Math.sin(G.aim), Math.cos(G.aim)]; if (overOn(p)) { overCam(p, F); if (snap) Object.assign(cam, camT); return; }
  Object.assign(camT, { x: p.x - F[0] * frame.back, y: p.y - F[1] * frame.back, z: frame.hc + gz(p.x, p.y), yaw: G.aim, pitch: frame.pitch, f: frame.f }); if (snap) Object.assign(cam, camT);
}
/* Overhead aiming: while a player lines up a full shot or a chip the camera looks down the aim line from above, with the ball low on the screen
   and the landing spot high on it, however far the shot goes. Pressing SWING drops it back behind the golfer. VIEW (or V) switches it off and on. */
const OV = { on: false, t: 9, pitch: 64 * DEG, f: 430 };
const overCan = p => !!(p && p.human && !G.auto && shotKind(p) !== 'putt' && !G.ring && !G.calib && !advIs('kill'));
const overOn = p => settings.overAim !== false && G.phase === 'aim' && overCan(p);
function overCam(p, F) {
  const port = isPort(), yb = H * (port ? .69 : .84), yt = H * (port ? .38 : .33), a = OV.pitch + Math.atan((yb - HC) / OV.f), b = OV.pitch + Math.atan((yt - HC) / OV.f), ca = 1 / Math.tan(a), cb = 1 / Math.tan(b), e = estimate();
  const D = Math.max(G.tgt, (e.carry + e.roll) * .88 || 0, yd(18)), g = gz(p.x, p.y), dz = clamp(gz(p.x + F[0] * D, p.y + F[1] * D) - g, -D * .3, D * .3), h = Math.max((D + dz * cb) / (cb - ca), 6);
  Object.assign(camT, { x: p.x - F[0] * h * ca, y: p.y - F[1] * h * ca, z: g + h, yaw: G.aim, pitch: OV.pitch, f: OV.f });
}
function overSync(dt) { const p = curP(), on = overOn(p); OV.t += dt; if (on === OV.on) return; OV.on = on; OV.t = 0; if (p && ['aim', 'power', 'return'].includes(G.phase)) aimCamTarget(); }
function overToggle() { const p = curP(); if (G.phase !== 'aim' || !overCan(p)) return; settings.overAim = settings.overAim === false; saveSettings(); Snd.play('ui'); syncControls(); }
function overFeet(p) { const c = { ...cam }; Object.assign(cam, camT); basis(); const f = solveFeet(p); Object.assign(cam, c); basis(); return f; } // stand him where the shot camera will want him, while the lens is still on its way down
function drawOverBall(p) { const q = projG(p.x, p.y); if (!q) return; const x = Math.round(q.x), y = Math.round(q.y), r = 6 + (settings.reduce ? 0 : Math.sin(performance.now() / 260)); ctx.strokeStyle = '#17121f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, r, r * .9, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#17121f'; ctx.fillRect(x - 3, y - 3, 6, 6); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, 4, 4); }
function basis() { const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch); B = { d: [sy * cp, cy * cp, -sp], r: [cy, -sy, 0], u: [sy * sp, cy * sp, cp] }; }
function proj(x, y, z) { const rx = x - cam.x, ry = y - cam.y, rz = z - cam.z, zc = rx * B.d[0] + ry * B.d[1] + rz * B.d[2]; if (zc < .3) return null;
  const xc = rx * B.r[0] + ry * B.r[1], yc = rx * B.u[0] + ry * B.u[1] + rz * B.u[2]; return { x: W / 2 + cam.f * xc / zc, y: HC - cam.f * yc / zc, s: cam.f / zc, z: zc }; }
const gz = (x, y) => gzC(COURSE, x, y);
function projG(x, y, dz = 0) { return proj(x, y, gz(x, y) + dz); }
function unproj(sx, sy, h0 = 0) { const v = (sy - HC) / cam.f, hx = (sx - W / 2) / cam.f, dx = B.d[0] - B.u[0] * v + B.r[0] * hx, dy = B.d[1] - B.u[1] * v + B.r[1] * hx, dz = B.d[2] - B.u[2] * v;
  if (dz >= -1e-4) return null; let t = (h0 - cam.z) / dz; for (let k = 0; k < 3; k++) { const h = gz(cam.x + dx * t, cam.y + dy * t); t = (h - cam.z) / dz; } return [cam.x + dx * t, cam.y + dy * t]; }

/* ---------- pixel art ---------- */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function makeSaguaro(v) {
  const [c, x] = cv(22, 50), D = '#24532c', M = '#3b8444', L = '#86cc70', R = '#2d6634';
  const col = (px, py, w, h) => { x.fillStyle = M; x.fillRect(px, py, w, h); x.fillStyle = L; x.fillRect(px, py + 1, 1, h - 1); x.fillStyle = R; x.fillRect(px + w - 2, py + 1, 2, h - 1); x.fillStyle = D; x.fillRect(px + w - 1, py + 2, 1, h - 2);
    for (let r = px + 2; r < px + w - 2; r += 2) { x.fillStyle = 'rgba(20,60,25,.35)'; x.fillRect(r, py + 2, 1, h - 3); } x.fillStyle = M; x.fillRect(px + 1, py - 1, w - 2, 1); };
  col(8, 2, 7, 48); [[[2, 14, 6, 16], [2, 26, 7, 4]], [[15, 18, 6, 14], [13, 28, 6, 4], [1, 10, 6, 12], [3, 20, 6, 4]], [[15, 8, 6, 20], [13, 24, 6, 4]]][v].forEach(a => col(...a));
  x.fillStyle = '#ffe2a8'; x.fillRect(10, 1, 2, 1); return c;
}
function makeRock(v) { const [c, x] = cv(26, 16), sh = v ? [[2, 6, 22, 10], [5, 3, 14, 4], [8, 1, 8, 2]] : [[1, 7, 24, 9], [4, 4, 12, 4], [14, 5, 9, 3]];
  sh.forEach(s => { x.fillStyle = '#a94a28'; x.fillRect(...s); x.fillStyle = '#e08a4a'; x.fillRect(s[0], s[1], s[2] * .5, 2); x.fillStyle = '#6e2a1a'; x.fillRect(s[0] + s[2] * .6, s[1] + 2, s[2] * .4, s[3] - 2); });
  x.fillStyle = '#4a1a10'; x.fillRect(1, 15, 24, 1); return c; }
function makeMesa() { const [c, x] = cv(32, 30); x.fillStyle = '#a94a28'; x.fillRect(3, 6, 26, 24); x.fillRect(6, 2, 18, 5); x.fillRect(9, 0, 10, 3);
  for (let y = 4; y < 30; y += 5) { x.fillStyle = '#d9703c'; x.fillRect(3, y, 12, 2); x.fillStyle = '#7a301c'; x.fillRect(18, y + 2, 11, 2); }
  x.fillStyle = '#ef9a5a'; x.fillRect(4, 6, 2, 22); x.fillStyle = '#5a2214'; x.fillRect(26, 6, 3, 24); return c; }
function makeTree() { const [c, x] = cv(40, 34); x.fillStyle = '#5a3d26'; x.fillRect(18, 16, 4, 18); x.fillRect(14, 20, 4, 2); x.fillRect(22, 18, 5, 2);
  const blob = (cx, cy, r, col) => { x.fillStyle = col; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j) * 1.5); x.fillRect(cx - w, cy + j, w * 2, 1); } };
  blob(20, 11, 8, '#4f6b2a'); blob(12, 13, 6, '#4f6b2a'); blob(28, 13, 6, '#4f6b2a'); blob(17, 9, 5, '#7c9a3a'); blob(10, 11, 3, '#8fae46'); blob(27, 10, 3, '#6c8a34');
  for (let i = 0; i < 40; i++) { const px = 4 + Math.floor(hash2(i, 4) * 32), py = 3 + Math.floor(hash2(i, 5) * 18); x.fillStyle = hash2(i, 6) < .5 ? '#a8c25a' : '#3d5522'; if (x.getImageData(px, py, 1, 1).data[3]) x.fillRect(px, py, 1, 1); }
  return c; }
const CART = { len: 2.5, h: 1.79, seat: .89, ppm: 50 }; // the uploaded 3D cart: 2.5 m long, canopy 1.79 m, cushion 0.89 m // standard two-seat cart: 2.4 m long, roof 1.9 m, seat 0.85 m, wheels 0.46 m
function makeCart(v) { // side view, nose right; drawn at 50 px/m so seats, wheel and roof fit a 1.8 m golfer
  const k = CART.ppm, Wd = Math.round(CART.len * k) + 4, Ht = Math.round(CART.h * k) + 2, [c, x] = cv(Wd, Ht), R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
  const gy = Ht - 1, m = v => v * k, body = v ? '#e8e2d2' : '#f2efe6', bodyD = v ? '#c8c0a8' : '#d8d2c0', roof = v ? '#2f6a3a' : '#f4f0e6', roofD = v ? '#1f4a28' : '#cfc8b4';
  const disc = (cx, cy, r, col) => { x.fillStyle = col; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); x.fillRect(Math.round(cx - w), Math.round(cy + j), w * 2 + 1, 1); } };
  const wheel = cx => { const cy = gy - m(.23); disc(cx, cy, Math.round(m(.23)), '#1c1c1e'); disc(cx, cy, Math.round(m(.19)), '#2c2c30'); disc(cx, cy, Math.round(m(.1)), '#9a9aa0'); disc(cx - 1, cy - 1, Math.round(m(.04)), '#d0d0d8'); };
  R(bodyD, m(.15), gy - m(.62), m(2.2), m(.22));                                // floor pan + skirt
  R(body, m(.1), gy - m(.78), m(.5), m(.3)); R(body, m(1.75), gy - m(.8), m(.6), m(.34)); // rear basket deck, nose
  R(bodyD, m(1.75), gy - m(.5), m(.6), m(.06)); R('#ffe9a0', m(2.27), gy - m(.72), m(.08), m(.08)); // bumper line, headlight
  R(body, m(.7), gy - m(.62), m(1.05), m(.1));                                  // footwell sill
  R('#3a3a40', m(.62), gy - m(.98), m(.62), m(.14)); R('#4a4a52', m(.62), gy - m(1.38), m(.12), m(.44)); // seat cushion (0.85 m) + back
  R('#55555e', m(.64), gy - m(1.0), m(.58), m(.03));
  R('#2a2a2e', m(1.42), gy - m(1.26), m(.05), m(.56)); R('#2a2a2e', m(1.3), gy - m(1.3), m(.3), m(.07)); // steering column + wheel
  R('#3a3a40', m(.42), gy - m(1.82), m(.06), m(1.1)); R('#3a3a40', m(1.86), gy - m(1.82), m(.06), m(1.06)); // roof struts
  R('#7ab0d8', m(1.7), gy - m(1.74), m(.1), m(.6)); R('rgba(255,255,255,.5)', m(1.72), gy - m(1.7), m(.03), m(.4)); // windshield
  R(roof, m(.32), gy - m(1.9), m(1.76), m(.1)); R(roofD, m(.32), gy - m(1.81), m(1.76), m(.03));
  R('#6a4a2a', m(.12), gy - m(1.35), m(.26), m(.6)); R('#8a6a3a', m(.14), gy - m(1.33), m(.06), m(.56)); // bag on the back
  ['#c8ccd8', '#a8acb8', '#e0e4ec'].forEach((col, i) => { R(col, m(.16 + i * .07), gy - m(1.55 - i * .04), m(.02), m(.24)); R(col, m(.14 + i * .07), gy - m(1.57 - i * .04), m(.06), m(.04)); });
  wheel(m(.5)); wheel(m(1.95));
  return c;
}
function makeSky(golden, bare, E) { // bare: no clouds (the live sky adds its own)
  const PW = 2048, PH = 150, [c, x] = cv(PW, PH), g = x.createLinearGradient(0, 0, 0, PH);
  if (golden) { g.addColorStop(0, '#3d2f7e'); g.addColorStop(.4, '#b9578a'); g.addColorStop(.75, '#ff8a4a'); g.addColorStop(1, '#ffd27a'); }
  else { g.addColorStop(0, '#4b3f96'); g.addColorStop(.45, '#a35a98'); g.addColorStop(.8, '#f08f6a'); g.addColorStop(1, '#ffc27a'); }
  x.fillStyle = g; x.fillRect(0, 0, PW, PH);
  const sx = PW * 249 / 360, sy = golden ? PH - 18 : PH - 44;
  for (let r = golden ? 90 : 60; r > 10; r -= 10) { x.fillStyle = `rgba(255,220,150,${golden ? .09 : .06})`; x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill(); }
  x.fillStyle = golden ? '#ffe9a0' : '#fff1c4'; x.fillRect(sx - 9, sy - 8, 18, 18); x.fillRect(sx - 11, sy - 6, 22, 14);
  for (let i = 0; i < (bare ? 0 : 26); i++) { const cx = hash2(i, 3) * PW, cy = 10 + hash2(i, 5) * 60, w = 30 + hash2(i, 9) * 70;
    for (let k = 0; k < 6; k++) { const bx = cx + (hash2(i, k) - .5) * w, by = cy + (hash2(k, i) - .5) * 8, bw = 14 + hash2(i + k, 2) * 24;
      x.fillStyle = golden ? '#c8648a' : '#c77aa0'; x.fillRect(bx, by + 4, bw, 5); x.fillStyle = golden ? '#ffc890' : '#ffd6b0'; x.fillRect(bx + 2, by, bw - 4, 5); } }
  const ridge = (base, amp, sc, col, rim, off) => { for (let px = 0; px < PW; px++) {
    const n = vnoise(px / sc + off, 0) * .65 + vnoise(px / (sc / 3) + off, 9) * .35, n2 = vnoise((px - 1) / sc + off, 0) * .65 + vnoise((px - 1) / (sc / 3) + off, 9) * .35, top = Math.round(PH - base - n * amp);
    x.fillStyle = col; x.fillRect(px, top, 1, PH - top); if (n > n2) { x.fillStyle = rim; x.fillRect(px, top, 1, 2); } } };
  if (E) { window.ENV.ridges(x, PW, PH, E, 'gold'); return { c, PW, PH }; }
  ridge(4, 46, 120, golden ? '#7a4a8e' : '#8a5a9e', golden ? '#ffb07a' : '#e7a2a8', 3); ridge(0, 24, 60, golden ? '#4f2c60' : '#5f3a72', golden ? '#ff9060' : '#c27a8c', 17);
  x.fillStyle = golden ? '#c06a50' : '#b07468'; x.fillRect(0, PH - 3, PW, 3); return { c, PW, PH };
}

/* ---------- LIVE SKY: the course follows the player's own clock and weather ----------
   Where the player is (asked once, only if they allow it; Scottsdale, AZ otherwise) -> Open-Meteo (free, no key):
   current weather, wind, sunrise and sunset. Weather codes and the sun curve adapted from amirmushichge/lofi-weather (MIT).
   Rain, wind and thunder loops: "Weather Elements" by heltonyan (CC BY 4.0). */
const WX_CODES = {
  0: ['CLEAR', 'clear', 0], 1: ['MOSTLY CLEAR', 'clear', .22], 2: ['PARTLY CLOUDY', 'cloud', .5], 3: ['OVERCAST', 'cloud', .95],
  45: ['FOG', 'fog', .85], 48: ['FOG', 'fog', .85], 51: ['DRIZZLE', 'drizzle', .3], 53: ['DRIZZLE', 'drizzle', .5], 55: ['DRIZZLE', 'drizzle', .75],
  56: ['FREEZING DRIZZLE', 'drizzle', .4], 57: ['FREEZING DRIZZLE', 'drizzle', .7], 61: ['LIGHT RAIN', 'rain', .35], 63: ['RAIN', 'rain', .65], 65: ['HEAVY RAIN', 'rain', 1],
  66: ['FREEZING RAIN', 'rain', .45], 67: ['FREEZING RAIN', 'rain', .85], 71: ['LIGHT SNOW', 'snow', .35], 73: ['SNOW', 'snow', .65], 75: ['HEAVY SNOW', 'snow', 1], 77: ['SNOW', 'snow', .3],
  80: ['SHOWERS', 'rain', .5], 81: ['SHOWERS', 'rain', .75], 82: ['DOWNPOUR', 'rain', 1], 85: ['SNOW SHOWERS', 'snow', .55], 86: ['SNOW SHOWERS', 'snow', 1],
  95: ['THUNDERSTORM', 'storm', .85], 96: ['THUNDERSTORM', 'storm', 1], 99: ['THUNDERSTORM', 'storm', 1]
};
const WX_AZ = { lat: 33.49, lon: -111.93, name: 'SCOTTSDALE, AZ' }, WX_KEY = 'gwt:wx', WX_POS = 'gwt:wxpos', WX_TTL = 15 * 60 * 1000;
const LIVE = { src: null, name: '', data: null, at: 0, busy: false, asked: false, label: 'CLEAR', kind: 'clear', tempF: null, mph: null, from: null,
  T: { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, night: 0, gold: 0 }, V: { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, night: 0, gold: 0 },
  drops: [], flash: 0, nextBolt: 0, aud: null };
const liveKey = () => CUP.loc ? CUP.loc.lat.toFixed(2) + ',' + CUP.loc.lon.toFixed(2) : 'me'; // every course uses the live sky of where it is; the fictional Desert Cup borrows Scottsdale's
const liveOn = () => settings.liveSky !== false && !!LIVE.data && LIVE.key === liveKey();
function liveSwap() { const k = liveKey(); if (LIVE.key === k && LIVE.data) return; LIVE.cache = LIVE.cache || {}; if (LIVE.data && LIVE.key) LIVE.cache[LIVE.key] = { data: LIVE.data, at: LIVE.at, src: LIVE.src, name: LIVE.name };
  const c = LIVE.cache[k]; Object.assign(LIVE, { key: k }, c && Date.now() - c.at < 2 * 3600e3 ? c : { data: null, at: 0, src: null, name: '' }); if (LIVE.data) { liveTargets(); liveSun(); liveSnap(); } liveRefresh(false); syncLiveUi(); }
const wxMin = iso => { const m = /T(\d\d):(\d\d)/.exec(iso || ''); return m ? +m[1] * 60 + +m[2] : null; };
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
function liveNow() { const off = LIVE.data ? LIVE.data.utc_offset_seconds : -new Date().getTimezoneOffset() * 60, d = new Date(Date.now() + off * 1000);
  const h = d.getUTCHours(), m = d.getUTCMinutes(); return { min: h * 60 + m + d.getUTCSeconds() / 60, text: ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM') }; }
function liveTargets() { const D = LIVE.data; if (!D) return; const c = D.current || {}, [label, kind, amt] = WX_CODES[c.weather_code] || WX_CODES[1], T = LIVE.T;
  LIVE.label = label; LIVE.kind = kind; LIVE.tempF = c.temperature_2m != null ? Math.round(c.temperature_2m) : null; LIVE.mph = c.wind_speed_10m != null ? c.wind_speed_10m : null; LIVE.from = c.wind_direction_10m != null ? c.wind_direction_10m : null;
  T.cloud = kind === 'clear' || kind === 'cloud' ? amt : kind === 'fog' ? .85 : clamp(.75 + amt * .25, 0, 1);
  if (c.cloud_cover != null) T.cloud = kind === 'clear' || kind === 'cloud' ? Math.max(amt * .8, c.cloud_cover / 100) : Math.max(T.cloud, c.cloud_cover / 100);
  const rainy = kind === 'rain' || kind === 'storm'; T.rain = rainy ? Math.max(amt, clamp((c.precipitation || 0) / 6, 0, 1)) : kind === 'drizzle' ? amt * .45 : 0;
  T.snow = kind === 'snow' ? amt : 0; T.fog = kind === 'fog' ? amt : kind === 'drizzle' ? .2 : kind === 'snow' ? amt * .25 : 0; T.storm = kind === 'storm' ? 1 : 0; }
function liveSun() { const D = LIVE.data, T = LIVE.T; if (!D) return; const m = liveNow().min, rise = wxMin(D.daily && D.daily.sunrise[0]) ?? 390, set = wxMin(D.daily && D.daily.sunset[0]) ?? 1110;
  const day = sstep(rise - 35, rise + 25, m) * (1 - sstep(set - 25, set + 35, m)); T.night = 1 - day;
  T.gold = Math.max(Math.exp(-(((m - rise - 25) / 55) ** 2)), Math.exp(-(((m - set + 25) / 55) ** 2))) * (1 - T.cloud * .75); }
function liveSnap() { Object.assign(LIVE.V, LIVE.T); }
function liveSave() { store.set(WX_KEY, { key: LIVE.key, at: LIVE.at, src: LIVE.src, name: LIVE.name, data: LIVE.data }); }
async function liveFetch(lat, lon, src, name) { const key = liveKey();
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(2) + '&longitude=' + lon.toFixed(2) +
    '&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset&timezone=auto&forecast_days=1&wind_speed_unit=mph&temperature_unit=fahrenheit';
  const r = await fetch(url); if (!r.ok) throw new Error(r.status); const d = await r.json(); if (key !== liveKey()) return; LIVE.key = key; // the course changed while this was loading
  LIVE.data = d; LIVE.at = Date.now(); LIVE.src = src; LIVE.name = name || String(d.timezone || '').split('/').pop().replace(/_/g, ' ').toUpperCase(); liveTargets(); liveSun(); if (!G.phase || G.phase === 'idle' || src === 'course') liveSnap(); liveSave(); liveWindSync(); syncLiveUi(); }
function livePos() { return new Promise(res => { if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { maximumAge: 3600e3, timeout: 9000, enableHighAccuracy: false }); }); }
async function liveRefresh(ask) { // ask: allowed to show the browser's location prompt (only after a tap)
  if (settings.liveSky === false || LIVE.busy) return; if (LIVE.data && Date.now() - LIVE.at < WX_TTL && !(ask && LIVE.src === 'az' && !LIVE.asked)) return;
  LIVE.busy = true; const k0 = liveKey(); try { if (CUP.loc) { await liveFetch(CUP.loc.lat, CUP.loc.lon, 'course', CUP.wx || CUP.club.toUpperCase()); return; } let pos = store.get(WX_POS, null), src = 'gps';
    if (!pos || ask) { let st = 'prompt'; try { st = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch (e) { }
      if (st === 'granted' || (ask && st !== 'denied')) { if (ask) LIVE.asked = true; const p = await livePos(); if (p) { pos = { lat: Math.round(p.lat * 100) / 100, lon: Math.round(p.lon * 100) / 100 }; store.set(WX_POS, pos); } } }
    if (!pos) { pos = WX_AZ; src = 'az'; }
    await liveFetch(pos.lat, pos.lon, src, src === 'az' ? WX_AZ.name : null);
  } catch (e) { syncLiveUi(); } finally { LIVE.busy = false; if (k0 !== liveKey()) liveRefresh(false); } }
function liveBoot() { const c = store.get(WX_KEY, null); if (c && c.data && c.key === liveKey() && Date.now() - c.at < 6 * 3600e3) { Object.assign(LIVE, { key: c.key, data: c.data, at: c.at, src: c.src, name: c.name }); liveTargets(); liveSun(); liveSnap(); }
  liveRefresh(false); setInterval(() => { if (!document.hidden) liveRefresh(false); }, 5 * 60e3); syncLiveUi(); }
/* real wind for a new round: the reading, a little gustier per hole, capped so a gale stays playable */
function liveWinds() { if (!liveOn() || LIVE.mph == null) return null; const to = ((LIVE.from || 0) + 180) * DEG;
  return HOLES.map(h => ({ mph: Math.round(clamp(LIVE.mph + (Math.random() - .5) * 4, 0, 25)), dir: to - (h.bearing || 0) + (Math.random() - .5) * .5 })); } // real courses: true compass wind for the way each hole faces
function liveWindSync() { if (G.net || !CUP.loc || !liveOn() || G.practice || G.mode || G.windKey === LIVE.key || !G.players.length || G.players.some(p => p.teed && !p.holed)) return; const w = liveWinds(); if (w) { G.winds = w; G.windKey = LIVE.key; } }
function liveLine() { if (!liveOn()) return ''; return liveNow().text + ' · ' + LIVE.label + (LIVE.tempF != null ? ' ' + LIVE.tempF + '°F' : ''); }
function syncLiveUi() { const w = $('#cupWx'); if (w) w.textContent = settings.liveSky === false ? '' : liveOn() ? 'Right now in ' + titleCase(LIVE.name).replace(/, (\w\w)$/, (m, a) => ', ' + a.toUpperCase()) + ': ' + liveNow().text + ', ' + LIVE.label.toLowerCase() + (LIVE.tempF != null ? ', ' + LIVE.tempF + '°F' : '') + (LIVE.mph != null ? ', wind ' + Math.round(LIVE.mph) + ' mph' : '') : 'Checking the weather there…'; const n = $('#liveNote'); if (!n) return;
  n.textContent = settings.liveSky === false ? 'Off: the course keeps its own desert sky.' : !LIVE.data ? 'Getting your sky…' : (LIVE.src === 'az' ? 'Location off, using ' : LIVE.src === 'course' ? 'Live at ' : 'Live from ') + LIVE.name + ': ' + liveLine(); }
function makeNightSky(E) {
  const PW = 2048, PH = 150, [c, x] = cv(PW, PH), g = x.createLinearGradient(0, 0, 0, PH);
  g.addColorStop(0, '#0c0a24'); g.addColorStop(.55, '#1e1a4a'); g.addColorStop(.9, '#3a2a5e'); g.addColorStop(1, '#5a3a6a'); x.fillStyle = g; x.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 260; i++) { const sx = hash2(i, 11) * PW, sy = hash2(i, 13) * 100, b = hash2(i, 17); x.fillStyle = b > .9 ? '#ffffff' : b > .6 ? '#c9c4ff' : '#7a74b8'; x.fillRect(Math.round(sx), Math.round(sy), b > .96 ? 2 : 1, b > .96 ? 2 : 1); }
  const mx = PW * 110 / 360, my = 34; x.fillStyle = 'rgba(200,200,255,.08)'; for (let r = 40; r > 10; r -= 8) { x.beginPath(); x.arc(mx, my, r, 0, 7); x.fill(); }
  const ph = (((Date.now() / 864e5 - 10962.76) / 29.530588) % 1 + 1) % 1, tm = Math.cos(ph * 2 * Math.PI); // tonight's real moon phase
  for (let dy = -9; dy <= 9; dy++) { const hw = Math.sqrt(90 - dy * dy); x.fillStyle = '#2a2650'; x.fillRect(Math.round(mx - hw), my + dy, Math.round(hw * 2), 1); const l = ph < .5 ? hw * tm : -hw, r = ph < .5 ? hw : -hw * tm; if (r - l >= 1) { x.fillStyle = '#f4f0dc'; x.fillRect(Math.round(mx + l), my + dy, Math.round(r - l), 1); } }
  if (ph > .3 && ph < .7) { x.fillStyle = '#c9c4ae'; x.fillRect(mx - 3, my - 3, 3, 3); x.fillRect(mx + 2, my + 2, 2, 2); }
  if (E) { window.ENV.ridges(x, PW, PH, E, 'night'); return { c, PW, PH }; }
  const ridge = (base, amp, sc, col, rim, off) => { for (let px = 0; px < PW; px++) { const n = vnoise(px / sc + off, 0) * .65 + vnoise(px / (sc / 3) + off, 9) * .35, n2 = vnoise((px - 1) / sc + off, 0) * .65 + vnoise((px - 1) / (sc / 3) + off, 9) * .35, top = Math.round(PH - base - n * amp);
    x.fillStyle = col; x.fillRect(px, top, 1, PH - top); if (n > n2) { x.fillStyle = rim; x.fillRect(px, top, 1, 1); } } };
  ridge(4, 46, 120, '#2a2350', '#4a4a8a', 3); ridge(0, 24, 60, '#1a1636', '#3a3a6e', 17);
  for (let i = 0; i < 40; i++) { const lx = hash2(i, 21) * PW; x.fillStyle = hash2(i, 23) > .5 ? '#ffd27a' : '#ffefc0'; x.fillRect(Math.round(lx), PH - 6 - Math.round(hash2(i, 25) * 4), 1, 1); } // distant town lights
  x.fillStyle = '#2a1e3e'; x.fillRect(0, PH - 3, PW, 3); return { c, PW, PH };
}
/* Live skies: day, golden hour and night are painted without clouds and cross-fade; clouds are their own drifting layer,
   as thick as the real cloud cover and moving with the real wind. */
function skyRidges(x, PW, PH, back, backRim, front, frontRim, base) { const ridge = (b, amp, sc, col, rim, off) => { for (let px = 0; px < PW; px++) {
    const n = vnoise(px / sc + off, 0) * .65 + vnoise(px / (sc / 3) + off, 9) * .35, n2 = vnoise((px - 1) / sc + off, 0) * .65 + vnoise((px - 1) / (sc / 3) + off, 9) * .35, top = Math.round(PH - b - n * amp);
    x.fillStyle = col; x.fillRect(px, top, 1, PH - top); if (n > n2) { x.fillStyle = rim; x.fillRect(px, top, 1, 2); } } };
  ridge(4, 46, 120, back, backRim, 3); ridge(0, 24, 60, front, frontRim, 17); x.fillStyle = base; x.fillRect(0, PH - 3, PW, 3); }
function envSky(E) { return E.skies || (E.skies = { D: makeDaySky(E), G: makeSky(true, true, E), N: makeNightSky(E) }); }
function makeDaySky(E) { const PW = 2048, PH = 150, [c, x] = cv(PW, PH), bands = ['#0f5fdc', '#1a70e6', '#2a82ee', '#3f95f4', '#58a8f8', '#74baf9', '#94ccfa', '#b6ddfa', '#d6ecf8'];
  for (let y = 0; y < PH; y++) { const f = clamp((y - 8) / 118, 0, .9999) * (bands.length - 1), i = Math.floor(f), t = f - i; for (let k = 0; k < 4; k++) { x.fillStyle = bands[t > (BAYER4[(y & 3) * 4 + k] + .5) / 16 ? i + 1 : i]; if (k === 0) { x.fillRect(0, y, 4, 1); } else x.fillRect(k, y, 1, 1); } }
  for (let w = 4; w < PW; w *= 2) x.drawImage(c, 0, 0, w, PH, w, 0, w, PH); // 4 px dither tile, doubled across the panorama
  const sx = PW * 249 / 360, sy = 26; for (let r = 44; r > 12; r -= 8) { x.fillStyle = 'rgba(255,250,215,.13)'; x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill(); }
  x.fillStyle = '#fffbe0'; x.fillRect(sx - 7, sy - 9, 14, 18); x.fillRect(sx - 9, sy - 7, 18, 14);
  if (E) window.ENV.ridges(x, PW, PH, E, 'day'); else skyRidges(x, PW, PH, '#8f8cc0', '#c3b8dc', '#8a6484', '#d09a8c', '#c98f66'); return { c, PW, PH }; }
const CLOUDS = {}, CLOUD_COL = { day: ['#8cb2ea', '#d3e5fa', '#ffffff'], gold: ['#b9577f', '#f0987a', '#ffd79a'], night: ['#1c1a42', '#2b2a5c', '#3f4280'] };
function cloudLayer(kind, lvl) { const key = kind + lvl; if (CLOUDS[key]) return CLOUDS[key]; const PW = 2048, PH = 150, [c, x] = cv(PW, PH), [lo, mid, hi] = CLOUD_COL[kind], n = [9, 26, 60][lvl], big = [1, 1.25, 1.7][lvl];
  const put = (X, Y, w, h, col) => { x.fillStyle = col; X = ((Math.round(X) % PW) + PW) % PW; Y = Math.round(Y); w = Math.round(w); h = Math.round(h); x.fillRect(X, Y, w, h); if (X + w > PW) x.fillRect(X - PW, Y, w, h); };
  const heap = (cx, base, w, h, sd) => { const N = 5 + Math.floor(w / 9), P = []; for (let k = 0; k < N; k++) { const u = (k + .5) / N, r = Math.max(3, h * (.28 + .3 * Math.sin(u * Math.PI)) * (.75 + hash2(sd, k) * .5)), lift = Math.sin(u * Math.PI) ** 1.3 * h * (.35 + hash2(sd, k + 40) * .4); P.push([cx + (u - .5) * w, base - lift, r]); P.push([cx + (u - .5) * w * .9, base - lift * .3, r * .8]); } // cumulus: a heap of balls on a flat base, blue underneath, white on top
    const blob = (X, Y, r, col, cut) => { for (let y = -Math.ceil(r); y <= r; y += 2) { const hw = Math.sqrt(Math.max(0, r * r - y * y)); if (hw < 1 || Y + y > base + 1 || (cut != null && y > cut * r)) continue; put(Math.round((X - hw) / 2) * 2, Math.round((Y + y) / 2) * 2, Math.max(2, Math.round(hw) * 2), 2, col); } };
    for (const [X, Y, r] of P) blob(X, Y, r + 1, lo); for (const [X, Y, r] of P) blob(X - 1, Y - r * .22, r * .84, mid, .62); for (const [X, Y, r] of P) blob(X - r * .2, Y - r * .36, r * .56, hi, .3); };
  for (let i = 0; i < n; i++) { const far = i % 3 === 0; heap((i + hash2(i, 31) * .8) / n * PW, far ? 104 + hash2(i, 37) * 8 : 24 + hash2(i, 37) * (lvl === 2 ? 66 : 56), (34 + hash2(i, 41) * 60) * big * (far ? 1.35 : 1), (12 + hash2(i, 43) * 14) * big * (far ? 1.5 : .8), i + lvl * 90); }
  return (CLOUDS[key] = c); }
function drawSky(hz) { const live = liveOn(), V = LIVE.V, E = hole().env, ES = E && envSky(E), base = ES ? ES.D : live ? ART.skyD || (ART.skyD = makeDaySky()) : hole().golden ? ART.sky2 : ART.sky, PW = base.PW, PH = base.PH; if (hz <= -PH) return;
  const at = -(cam.yaw + (hole().bearing || 0)) * PW / (2 * Math.PI), top = Math.round(hz) - PH + 3, wrap = v => ((v % PW) + PW) % PW;
  const lay = (img, a, topCol, shift = 0) => { if (a <= .01) return; ctx.globalAlpha = Math.min(1, a); if (topCol && top > 0) { ctx.fillStyle = topCol; ctx.fillRect(0, 0, W, top); } for (let x = Math.round(wrap(W / 2 + at + shift)) - PW; x < W; x += PW) if (x + PW > 0) ctx.drawImage(img, x, top); ctx.globalAlpha = 1; };
  if (!live && ES) { lay(base.c, 1, '#0f5fdc'); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, Math.max(0, top + PH - 34)); ctx.clip(); lay(cloudLayer('day', 1), 1, null, performance.now() / 600 * (settings.reduce ? 0 : 1)); ctx.restore(); return; }
  if (!live) { lay(base.c, 1, hole().golden ? '#3d2f7e' : '#4b3f96'); return; }
  const g = sstep(.12, .7, V.gold), n = sstep(.3, .8, V.night); if (n < .99 && g < .99) lay(base.c, 1, '#0f5fdc'); if (n < .99) lay((ES ? ES.G : ART.skyG || (ART.skyG = makeSky(true, true))).c, g, '#3d2f7e'); lay((ES ? ES.N : ART.skyN || (ART.skyN = makeNightSky())).c, n, '#0c0a24');
  const oc = clamp((V.cloud - .55) * 1.7, 0, .72); if (oc > .02) { ctx.fillStyle = n > .5 ? `rgba(30,30,52,${(oc * .7).toFixed(3)})` : `rgba(142,150,166,${oc.toFixed(3)})`; ctx.fillRect(0, 0, W, Math.max(0, top + PH)); } // overcast greys the blue out
  const lvl = V.cloud > .8 ? 2 : V.cloud > .35 ? 1 : 0, drift = performance.now() / 1000 * (.5 + (LIVE.mph || 0) * .22) * (settings.reduce ? 0 : 1); // clouds sit in front of the ridge line only where the sky is
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, Math.max(0, top + PH - 34)); ctx.clip(); const cl = (k, a) => lay(cloudLayer(k, lvl), a, null, drift); cl('day', (1 - g) * (1 - n)); cl('gold', g * (1 - n)); cl('night', n); ctx.restore(); }
function liveTick(dt) { if (!liveOn()) return; liveSun(); const k = 1 - Math.exp(-dt * 1.2); for (const key in LIVE.T) LIVE.V[key] = lerp(LIVE.V[key], LIVE.T[key], k);
  LIVE.flash = Math.max(0, LIVE.flash - dt * 2.4);
  if (LIVE.V.storm > .5 && $('#game').classList.contains('on') && !settings.reduce) { const t = performance.now() / 1000; if (!LIVE.nextBolt) LIVE.nextBolt = t + 4 + Math.random() * 6;
    if (t > LIVE.nextBolt) { LIVE.nextBolt = t + 7 + Math.random() * 12; LIVE.flash = 1; setTimeout(() => liveThunder(), 400 + Math.random() * 1400); } } }
function liveGrade() { // weather and daylight laid over the course (the HUD stays clean)
  if (!liveOn()) return; const V = LIVE.V; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (V.cloud > .05) { ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${(Math.max(0, V.cloud - .45) * .5).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(150,150,170,${(Math.max(0, V.cloud - .45) * .4).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  if (V.gold > .05 && V.night < .6) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,130,50,${(V.gold * .45).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  if (V.night > .02) liveNight(V, clamp(Math.round(LIVE.hz == null ? 0 : LIVE.hz), 0, H));
  if (V.fog > .05) { ctx.globalCompositeOperation = 'source-over'; const g = ctx.createLinearGradient(0, 0, 0, H); const a = V.fog * (V.night > .5 ? .35 : .55);
    g.addColorStop(0, `rgba(205,200,220,${(a * .9).toFixed(3)})`); g.addColorStop(.45, `rgba(215,210,228,${a.toFixed(3)})`); g.addColorStop(1, `rgba(205,200,220,${(a * .35).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  ctx.globalCompositeOperation = 'source-over'; liveBeams(V);
  const wx = clamp((LIVE.mph || 0) / 25, 0, 1) * (Math.sin(((LIVE.from || 0) + 180) * DEG - cam.yaw) || 0); // wind across the view leans the rain
  const want = Math.round(V.rain * 170 + V.snow * 120), D = LIVE.drops; while (D.length < want) D.push({ x: Math.random() * W, y: Math.random() * H, s: .6 + Math.random() * .8 }); if (D.length > want) D.length = want;
  if (D.length) { const dt = 1 / 60, snow = V.snow > V.rain; ctx.fillStyle = snow ? 'rgba(255,255,255,.85)' : V.night > .5 ? 'rgba(170,180,230,.5)' : 'rgba(215,225,255,.55)';
    for (const d of D) { if (snow) { d.y += 38 * d.s * dt; d.x += (wx * 40 + Math.sin(d.y / 14 + d.s * 9) * 10) * dt; ctx.fillRect(Math.round(d.x), Math.round(d.y), d.s > 1 ? 2 : 1, d.s > 1 ? 2 : 1); }
      else { d.y += 330 * d.s * dt; d.x += wx * 140 * d.s * dt; const len = 6 + d.s * 6; for (let i = 0; i < len; i += 2) ctx.fillRect(Math.round(d.x - wx * i * .45), Math.round(d.y - i), 1, 2);
        if (d.y > H * .62 && Math.random() < .02) ctx.fillRect(Math.round(d.x) - 1, Math.round(d.y), 3, 1); }
      if (d.y > H + 4) { d.y = -10 - Math.random() * 20; d.x = Math.random() * W; } if (d.x < -12) d.x += W + 12; else if (d.x > W + 12) d.x -= W + 12; } }
  if (LIVE.flash > 0) { ctx.fillStyle = `rgba(235,235,255,${(LIVE.flash * (LIVE.flash > .7 ? .85 : .35)).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore(); }
/* rain / wind loops under play and a crack of thunder now and then */
function liveAudio() { const on = liveOn() && $('#game').classList.contains('on') && !BL.on && settings.sfx && !settings.mute && !G.mute && !document.hidden;
  if (!LIVE.aud) { if (!on) return; const mk = f => { const a = new Audio('sfx/' + f + '.mp3'); a.loop = true; a.preload = 'none'; a.volume = 0; return a; };
    LIVE.aud = { rl: mk('we-rain-light'), rh: mk('we-rain-heavy'), wl: mk('we-wind-light'), wh: mk('we-wind-heavy') }; }
  const V = LIVE.T, mph = LIVE.mph || 0, want = { rl: on ? clamp(V.rain * 1.6, 0, 1) * (V.rain > .7 ? .25 : .5) : 0, rh: on && V.rain > .6 ? clamp((V.rain - .6) * 1.6, 0, .5) : 0,
    wl: on && mph > 8 ? clamp((mph - 8) / 20, 0, .35) : 0, wh: on && mph > 20 ? clamp((mph - 20) / 20, 0, .35) : 0 };
  for (const k in LIVE.aud) { const a = LIVE.aud[k], v = want[k]; a.volume = v; if (v > .01 && a.paused) a.play().catch(() => { }); else if (v <= .01 && !a.paused) a.pause(); } }
function liveThunder() { if (!liveOn() || !settings.sfx || settings.mute || G.mute || !$('#game').classList.contains('on')) return; const a = new Audio('sfx/we-thunder' + (Math.random() < .5 ? 1 : 2) + '.mp3'); a.volume = .55; a.play().catch(() => { }); }

/* ---------- night lights: towers along each hole; at night only their beams light the ground ----------
   Stepped light pools (a few hard levels instead of a smooth fade), after NullTale/LutLight2D's pixel-light idea; drawn from scratch here. */
function makeTower() { // 14 x 90 px: lattice pole, cross arm, 2 x 4 lamp bank
  const [c, x] = cv(14, 90); x.fillStyle = '#4a4e5e'; x.fillRect(6, 10, 3, 80); x.fillStyle = '#7a8094'; x.fillRect(6, 10, 1, 80);
  for (let y = 14; y < 88; y += 6) { x.fillStyle = '#3a3e4c'; x.fillRect(5, y, 5, 1); }
  x.fillStyle = '#2a2d38'; x.fillRect(0, 0, 14, 10); x.fillStyle = '#5a6070'; x.fillRect(0, 0, 14, 1);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { x.fillStyle = '#d8d4c0'; x.fillRect(1 + i * 3, 2 + j * 4, 2, 3); }
  x.fillStyle = '#3a3e4c'; x.fillRect(4, 88, 7, 2); return c; }
function holeLights(h, C) { // tower spots and the pool each one throws, from the tee down the line to the green
  const pts = [h.tee, h.teeAim || h.pin, h.pin].filter(Boolean), segs = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > .5) { segs.push({ a, b, d, L }); L += d; } }
  const at = s => { for (const g of segs) if (s <= g.L + g.d) { const t = (s - g.L) / g.d, ux = (g.b[0] - g.a[0]) / g.d, uy = (g.b[1] - g.a[1]) / g.d; return { x: g.a[0] + ux * t * g.d, y: g.a[1] + uy * t * g.d, ux, uy }; } const g = segs[segs.length - 1]; return { x: g.b[0], y: g.b[1], ux: (g.b[0] - g.a[0]) / g.d, uy: (g.b[1] - g.a[1]) / g.d }; };
  const out = [], place = (q, side, off, poolOff, r) => { const nx = q.uy * side, ny = -q.ux * side; let tx = q.x + nx * off, ty = q.y + ny * off;
    for (let k = 0; k < 4 && C && (typeAtC(C, tx, ty) === T.WASH || typeAtC(C, tx, ty) === T.GREEN || typeAtC(C, tx, ty) === T.FAIR); k++) { tx += nx * 6; ty += ny * 6; }
    out.push({ x: tx, y: ty, px: q.x + nx * poolOff, py: q.y + ny * poolOff, r }); };
  const s0 = at(0); place({ x: s0.x - s0.ux * 4, y: s0.y - s0.uy * 4, ux: s0.ux, uy: s0.uy }, -1, 15, -3, 11);
  let side = 1; for (let s = 45; s < L - 30; s += 62) { place(at(s), side, 27, 5 * side, 30); side = -side; }
  const e = at(L); place({ x: e.x + e.ux * 8, y: e.y + e.uy * 8, ux: e.ux, uy: e.uy }, 1, 22, 2, 24); place({ x: e.x + e.ux * 8, y: e.y + e.uy * 8, ux: e.ux, uy: e.uy }, -1, 22, -2, 24);
  return out; }
const LT = { cv: null, x: null };
function liveLightsOn() { return liveOn() ? clamp((LIVE.V.night - .2) / .3, 0, 1) : 0; }
function poolPoly(L, r) { const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, q = projG(L.px + Math.cos(a) * r, L.py + Math.sin(a) * r); if (q) pts.push(q); } return pts.length > 5 ? pts : null; }
function fillPoly(x, pts) { x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(Math.round(q.x), Math.round(q.y)) : x.moveTo(Math.round(q.x), Math.round(q.y))); x.closePath(); x.fill(); }
function liveNight(V, hz) { // the night layer with holes cut where the beams land, multiplied over the course
  const on = liveLightsOn(), lights = COURSE && COURSE.lights;
  if (!LT.cv || LT.cv.width !== W || LT.cv.height !== H) { [LT.cv, LT.x] = cv(W, H); }
  const x = LT.x; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
  x.fillStyle = `rgba(52,62,140,${(V.night * .25).toFixed(3)})`; x.fillRect(0, 0, W, hz); x.fillStyle = `rgba(52,62,140,${(V.night * .8).toFixed(3)})`; x.fillRect(0, hz, W, H - hz);
  const pools = [];
  if (on > 0 && lights) { x.globalCompositeOperation = 'destination-out';
    for (const L of lights) { const steps = [[1, .4], [.78, .62], [.55, .85]]; // outer to inner: radius share, how much night is lifted
      for (const [k, lift] of steps) { const pts = poolPoly(L, L.r * k); if (!pts) continue; x.fillStyle = `rgba(0,0,0,${(lift * on).toFixed(3)})`; fillPoly(x, pts); if (k === .55) pools.push(pts); } } }
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(LT.cv, 0, 0); ctx.globalCompositeOperation = 'source-over';
  if (pools.length) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,248,225,${(.22 * on).toFixed(3)})`; for (const p of pools) fillPoly(ctx, p); ctx.globalCompositeOperation = 'source-over'; } }
let lifeT = 0;
function lifeAir() { const now = performance.now(), dt = Math.min(.05, (now - lifeT) / 1000); lifeT = now; if (paused) return; const h = hole(), V = liveOn() ? LIVE.V : { night: 0, rain: 0, snow: 0 }, w = G.winds[G.holeIdx] || { mph: 0, dir: 0 }; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  window.LIFE.air(ctx, { W, H, dt, hz: clamp(LIVE.hz || 90, 30, H), env: h.env, night: V.night, wet: Math.max(V.rain, V.snow), tempF: liveOn() ? LIVE.tempF : null, month: (new Date().getMonth() + (h.env && h.env.lat < 0 ? 6 : 0)) % 12, wind: clamp(w.mph / 20, 0, 1) * Math.sin(w.dir - cam.yaw), reduce: settings.reduce, still: G.mode === 'dash' }); ctx.restore(); }
function liveGolfer(p) { // bring the golfer back up out of the night: bright in a light pool, a rim of moonlight outside it
  if (!liveOn() || LIVE.V.night < .3 || !p || !p.feet || !['aim', 'power', 'return', 'swing', 'flight', 'handoff'].includes(G.phase)) return;
  const inPool = COURSE.lights && COURSE.lights.some(L => Math.hypot(L.px - p.feet.x, L.py - p.feet.y) < L.r * .9); ctx.save(); ctx.globalAlpha = LIVE.V.night * (inPool ? .82 : .35); drawGolfer(true); ctx.restore(); }
function liveBeams(V) { // lamp heads glow; beams show more in rain and fog
  const on = liveLightsOn(), lights = COURSE && COURSE.lights; if (!on || !lights) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter';
  const haze = clamp(.025 + V.rain * .05 + V.fog * .07 + V.snow * .04, 0, .12) * on;
  for (const L of lights) { const head = projG(L.x, L.y); if (!head || head.z < 2) continue; head.y -= 19 * head.s; // the tower is an upright sprite, so its lamps sit a sprite-height above its foot
    const pts = poolPoly(L, L.r * .4);
    if (pts && haze > .005) { let lo = pts[0], hi = pts[0]; for (const q of pts) { if (q.x < lo.x) lo = q; if (q.x > hi.x) hi = q; } const bg = ctx.createLinearGradient(head.x, head.y, (lo.x + hi.x) / 2, (lo.y + hi.y) / 2); bg.addColorStop(0, `rgba(255,246,215,${(haze * 2.6).toFixed(3)})`); bg.addColorStop(.35, `rgba(255,246,215,${haze.toFixed(3)})`); bg.addColorStop(1, 'rgba(255,246,215,0)'); ctx.fillStyle = bg;
      ctx.beginPath(); ctx.moveTo(Math.round(head.x), Math.round(head.y)); ctx.lineTo(Math.round(lo.x), Math.round(lo.y)); ctx.lineTo(Math.round(hi.x), Math.round(hi.y)); ctx.closePath(); ctx.fill(); }
    const s = clamp(Math.round(head.s * 1.6), 1, 6); ctx.fillStyle = `rgba(255,250,225,${(.95 * on).toFixed(3)})`; ctx.fillRect(Math.round(head.x - s * 1.5), Math.round(head.y - s / 2), s * 3, s);
    ctx.fillStyle = `rgba(255,235,170,${(.16 * on).toFixed(3)})`; ctx.fillRect(Math.round(head.x - s * 2), Math.round(head.y - s), s * 4, s * 2); }
  ctx.restore(); }
/* ---------- the ball: round, shaded pixel sprite per size, lit from the upper left ---------- */
const BALLSPR = {};
function ballSprite(d) { if (BALLSPR[d]) return BALLSPR[d]; const [c, x] = cv(d, d), r = d / 2, L = [-.48, -.62, .62], ln = Math.hypot(...L), TONES = ['#ffffff', '#eeecf8', '#cfcbe6', '#a39ec8', '#76719e'];
  if (d <= 3) { x.fillStyle = TONES[1]; x.fillRect(1, 0, 1, 3); x.fillRect(0, 1, 3, 1); x.fillStyle = TONES[0]; x.fillRect(1, 0, 1, 1); x.fillRect(0, 1, 1, 1); x.fillStyle = TONES[3]; x.fillRect(2, 1, 1, 1); x.fillRect(1, 2, 1, 1); return (BALLSPR[d] = c); }
  for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) { const px = (i + .5 - r) / r, py = (j + .5 - r) / r, q = px * px + py * py; if (q > 1) continue;
    const nz = Math.sqrt(1 - q), lam = (px * L[0] + py * L[1] + nz * L[2]) / ln; let t = lam > .82 ? 0 : lam > .55 ? 1 : lam > .25 ? 2 : lam > 0 ? 3 : 4;
    if (q > .72 && px + py > .3) t = Math.max(t, 3); if (d >= 9 && t <= 2 && ((i * 3 + j * 5) % 7 === 0)) t = Math.min(4, t + 1); // dimples
    x.fillStyle = TONES[t]; x.fillRect(i, j, 1, 1); }
  if (d >= 5) { x.fillStyle = '#ffffff'; x.fillRect(Math.round(d * .28), Math.round(d * .24), d >= 9 ? 2 : 1, d >= 9 ? 2 : 1); }
  return (BALLSPR[d] = c); }

/* ---------- renderer ---------- */
const cvs = $('#cv'), ctx = cvs.getContext('2d'), SS = 2; ctx.imageSmoothingEnabled = false;
/* The ground stays chunky, but the screen holds SS times as many pixels so golfers, trees and lettering are drawn at their full size. All drawing code keeps using course pixels. */
{ const st = ctx.setTransform.bind(ctx); ctx.setTransform = (a, b, c, d, e, f) => st(a * SS, b * SS, c * SS, d * SS, e * SS, f * SS); cvs.width *= SS; cvs.height *= SS; ctx.imageSmoothingEnabled = false; ctx.setTransform(1, 0, 0, 1, 0, 0); }
let [gcan, gctx] = cv(W, H), gimg = gctx.createImageData(W, H), g32 = new Uint32Array(gimg.data.buffer);
/* The view is always 288 px tall; on wide landscape phones it gets wider (up to 640) so the course fills the screen instead of sitting between black bars. */
/* Upright phones get a full-screen view instead: W is ~300, H is the whole screen height, and OY rows of extra course and sky sit above the
   usual 288-row play band (the camera rig, meter and canvas HUD keep their band coordinates; the projection centre just moves down by OY).
   Whatever is left below the band sits under the thumb controls. */
function setView(nw, nh = PH, oy = 0) { OY = oy; HC = HC0 + oy; if (nw === W && nh === H) return; W = nw; H = nh; [gcan, gctx] = cv(W, H); gimg = gctx.createImageData(W, H); g32 = new Uint32Array(gimg.data.buffer); const c = $('#cv'); c.width = W * SS; c.height = H * SS; ctx.imageSmoothingEnabled = false; ctx.setTransform(1, 0, 0, 1, 0, 0); }
/* ---------- Pixel Plays look (after amirmushichge/pixel-plays, MIT): hue-shifted ramps (shadows drift violet, lights drift warm),
   4x4 Bayer dither between closely spaced tones on the ground, and a split-tone grade over the whole scene. ---------- */
const PPL = { on: true, bay: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => Math.round((v + .5) / 16 * 8 - 4)), lut: null };
function ppLut() { const L = new Uint32Array(32768), COOL = [22, 44, 78], WARM = [255, 246, 190];
  for (let k = 0; k < 32768; k++) { let r = (k >> 10) * 8.226, g = (k >> 5 & 31) * 8.226, b = (k & 31) * 8.226; const l = (r * .3 + g * .59 + b * .11) / 255;
    const kc = l < .4 ? (.4 - l) * .4 : 0, kw = l > .7 ? (l - .7) * .35 : 0, T = kc ? COOL : WARM, kk = kc || kw;
    r += (T[0] - r) * kk; g += (T[1] - g) * kk; b += (T[2] - b) * kk; L[k] = rgb(r, g, b); }
  return L; }
function ppGround(row, py) { const L = PPL.lut || (PPL.lut = ppLut()), by = (py & 3) * 4, B = PPL.bay;
  for (let px = 0, i = row; px < W; px++, i++) { const c = g32[i]; if (!c) continue; const d = B[by + (px & 3)];
    const r = (c & 255) + d, g = (c >> 8 & 255) + d, b = (c >> 16 & 255) + d;
    g32[i] = L[(r < 0 ? 0 : r > 255 ? 31 : r >> 3) << 10 | (g < 0 ? 0 : g > 255 ? 31 : g >> 3) << 5 | (b < 0 ? 0 : b > 255 ? 31 : b >> 3)]; } }
function ppGrade() { if (!PPL.on) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = 'rgb(16,22,48)'; ctx.fillRect(0, 0, W, H); // shadows never go black: they bottom out in violet
  ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = 'rgba(255,236,180,.12)'; ctx.fillRect(0, 0, W, H); // warm light over everything
  ctx.restore(); }
/* ---------- lighting (light.js) ---------- */
const LT_ = window.LIGHT, GB = LT_.buf(), lightLvl = () => settings.light === false ? 0 : Math.min(LT_.cap, G.mode === 'dash' ? LT_.capR : 2);
const LX = { lvl: 0, sx: 0, sy: 0, on: 0, soft: 0, night: 0, gold: 0, cloud: 0, wet: 0, chop: .2, wa: 0, wt: 0, dirty: false };
function lightFrame() { const h = hole(), live = liveOn(), V = live ? LIVE.V : null, f = sunFall(h.bearing); SUN[0] = f[0]; SUN[1] = f[1]; LX.lvl = lightLvl(); LX.night = V ? V.night : 0; LX.gold = V ? V.gold : h.golden ? .8 : 0; LX.cloud = V ? Math.max(V.cloud, V.rain, V.snow, V.fog) : .15; LX.wet = V ? V.rain : 0; if (!LX.lvl) return; 
  const el = lerp(Math.atan(1 / (h.shadow || 1.8)), .2, LX.gold * .6), w = G.winds[G.holeIdx] || { mph: 5, dir: 0 }; LT_.sun(249 * DEG - (h.bearing || 0), Math.round(el * 25) / 25, Math.round(clamp(LX.cloud * .8 + LX.night * .8, 0, 1) * 5) / 5); LX.chop = clamp(w.mph / 22, .08, 1); LX.wa = w.dir;
  const E = h.env, ES = E && envSky(E), n = Math.round(sstep(.3, .8, LX.night) * 6) / 6, g = Math.round(sstep(.12, .7, LX.gold) * 6) / 6, day = ES ? ES.D : ART.skyD || (ART.skyD = makeDaySky()); if (LX.lvl > 1) LT_.sky([[day.c, 1, '#0f5fdc'], [(ES ? ES.G : ART.skyG || (ART.skyG = makeSky(true, true))).c, g, '#3d2f7e'], [(ES ? ES.N : ART.skyN || (ART.skyN = makeNightSky())).c, n, '#0c0a24']], (E ? E.id + (E.region || '') : 'x') + n + '|' + g + '|' + Math.round(LX.cloud * 5), { sunU: 249 / 360, sunEl: g > .5 ? .06 : .38, sun: (1 - n) * clamp(1.25 - LX.cloud, 0, 1), cloud: Math.round(LX.cloud * 5) / 5, warm: 1 - g * .35 });   { const id = E ? E.id : 'desert', Fw = [Math.sin(cam.yaw), Math.cos(cam.yaw)]; LT_.figLight({ right: -(SUN[0] * Fw[1] - SUN[1] * Fw[0]), near: SUN[0] * Fw[0] + SUN[1] * Fw[1], day: (1 - LX.night) * clamp(1.15 - LX.cloud * .8, 0, 1), warm: LX.gold, gnd: id === 'desert' ? [1.1, 1, .8] : id === 'tundra' ? [1, 1, 1.02] : [.98, 1.08, .82] }); } }
function lightWater(fast) { LT_.water(g32, GB, settings.reduce ? 0 : performance.now() / 1000, { chop: LX.chop, wa: LX.wa, bearing: hole().bearing || 0, fast }); if (PPL.on) { const L = PPL.lut || (PPL.lut = ppLut()), B = PPL.bay; for (let n = 0; n < GB.n; n++) { const i = GB.i[n], c = g32[i], d = B[((i / W | 0) & 3) * 4 + (i % W & 3)], r = (c & 255) + d, g = (c >> 8 & 255) + d, b = (c >> 16 & 255) + d; g32[i] = L[(r < 0 ? 0 : r > 255 ? 31 : r >> 3) << 10 | (g < 0 ? 0 : g > 255 ? 31 : g >> 3) << 5 | (b < 0 ? 0 : b > 255 ? 31 : b >> 3)]; } } }
function renderGround() { // mode-7 floor displaced by the heightmap (3 fixed-point steps per pixel)
  const { d, r, u } = B, horizon = HC - cam.f * Math.tan(cam.pitch), start = clamp(Math.floor(horizon) + 1, 0, H), C = COURSE, tex = C.tex, texIn = C.texIn, ed = C.edge, grd = C.grid, hg = C.hgt, dt = C.hole.env ? envTile(C.hole.env) : ART.dtile, tw = C.tw, th = C.th, x0 = C.x0, y0 = C.y0, cz = cam.z, Q = C.W, qw = Q ? Q.w : 0, qh = Q ? Q.h : 0, qz = Q && Q.z, qb = Q ? Q.base : 0, qt = Q && Q.tex, q0 = Q ? Q.c[0] : 0, q1 = Q ? Q.c[1] : 0, q2 = Q ? Q.c[2] : 0, q3 = Q ? Q.d[0] : 0, q4 = Q ? Q.d[1] : 0, q5 = Q ? Q.d[2] : 0;
  const K = renderGround.k || (renderGround.k = { p: [] }), P = [cam.x, cam.y, cam.z, cam.yaw * 10, cam.pitch * 10, cam.f / 100]; // camera at rest: keep the last ground (saves phone battery)
  if (K.C === C && K.b === g32 && K.on === PPL.on && K.oy === OY && P.every((v, i) => Math.abs(v - K.p[i]) < .002) && K.lk === LT_.S.key + LX.lvl) { const now = performance.now(); LX.dirty = false; if (LX.lvl > 1 && GB.n > 40 && !settings.reduce && now - LX.wt > 95) { LX.wt = now; lightWater(); gctx.putImageData(gimg, 0, 0); } return K.hz; }
  LX.dirty = true; const lv = LX.lvl, mats = lv ? LT_.OF.map(k => LT_.MAT[k]) : null, spOn = lv && LX.night < .6 && LT_.gloss(cam.yaw, cam.pitch, LX.wet), sunK = (1 - LX.night) * clamp(1.15 - LX.cloud * .8, 0, 1) * 85; GB.n = 0; LT_.grow(GB, W * H);
  Object.assign(K, { lk: LT_.S.key + LX.lvl, C, b: g32, on: PPL.on, oy: OY, p: P, hz: horizon });
  g32.fill(0, 0, start * W);
  for (let py = start; py < H; py++) {
    const v = (py + .5 - HC) / cam.f, dz = d[2] - u[2] * v; if (dz >= -1e-5) { g32.fill(0, py * W, py * W + W); continue; }
    const bx = d[0] - u[0] * v + r[0] * (.5 - W / 2) / cam.f, by = d[1] - u[1] * v + r[1] * (.5 - W / 2) / cam.f, sx = r[0] / cam.f, sy = r[1] / cam.f, row = py * W, t0 = -cz / dz, len = Math.hypot(bx + sx * W / 2, by + sy * W / 2, dz);
    const foot = Math.max(t0, 0) * len / cam.f, lod = Math.pow(2, Math.floor(Math.log2(clamp(1 / Math.max(foot, .008), .25, 70)))), lk = lv ? clamp(1.1 - foot * 1.1, .3, 1) : 0, il = 1 / len; let ph = 0, pk = 0; // the pixel before is the best first guess at this one's height
    for (let px = 0; px < W; px++) { let ty = -1;
      const dx = bx + sx * px, dy = by + sy * px; let t = pk ? (ph - cz) / dz : t0, ix = 0, iy = 0, fx = 0, fy = 0; if (t <= 0) t = t0;
      for (let k = pk; k < 3; k++) { fx = (cam.x + dx * t - x0) * TPM; fy = (cam.y + dy * t - y0) * TPM; ix = Math.floor(fx); iy = Math.floor(fy); let h = 0; if (ix >= 0 && iy >= 0 && ix < tw && iy < th) h = hg[iy * tw + ix]; else if (Q) { const X = cam.x + dx * t, Y = cam.y + dy * t; let a = Math.floor(q0 + q1 * X + q2 * Y), b = Math.floor(q3 + q4 * X + q5 * Y); a = a < 0 ? 0 : a >= qw ? qw - 1 : a; b = b < 0 ? 0 : b >= qh ? qh - 1 : b; h = (qz[b * qw + a] - qb) * U; } const nt = (h - cz) / dz; t = nt > 0 ? nt : t; ph = h; } pk = 1;
      if (ix >= 0 && iy >= 0 && ix < tw && iy < th) { const kk = iy * tw + ix; ty = grd[kk];
        if (t * len / cam.f < .06) { // near field: a texel spans 8+ px, so give it hard sub-texel edges and per-pixel grain
          const e = ed[kk], ux = fx - ix, uy = fy - iy, onE = e && ((e & 1 && ux < .2) || (e & 2 && ux > .8) || (e & 4 && uy < .2) || (e & 8 && uy > .8)); let c = onE ? tex[kk] : texIn[kk];
          const gt = grd[kk], amp = gt === T.GREEN ? .035 : gt === T.SAND || gt === T.PATH ? .05 : gt === T.DESERT || gt === T.ROCK || gt === T.HARD ? .11 : .075;
          const n = hash2(Math.floor(fx * 9), Math.floor(fy * (gt === T.GREEN || gt === T.SAND ? 9 : 4.5))) - .5, m = 1 + n * 2 * amp;
          g32[row + px] = rgb((c & 255) * m, ((c >> 8) & 255) * m, ((c >> 16) & 255) * m);
        } else g32[row + px] = tex[kk];
      } else { let c = 0; if (Q) { const X = cam.x + dx * t, Y = cam.y + dy * t, a = Math.floor(q0 + q1 * X + q2 * Y), b = Math.floor(q3 + q4 * X + q5 * Y); if (a >= 0 && b >= 0 && a < qw && b < qh) { c = qt[b * qw + a]; ty = Q.type[b * qw + a]; if (t * len / cam.f < .16) { const m = .93 + .14 * hash2(Math.floor(fx * 4), Math.floor(fy * 4)); c = rgb((c & 255) * m, ((c >> 8) & 255) * m, ((c >> 16) & 255) * m); } } else { const k = (b < 0 ? 0 : b >= qh ? qh - 1 : b) * qw + (a < 0 ? 0 : a >= qw ? qw - 1 : a); if (Q.type[k] === T.WATER) { ty = T.WATER; c = (ix * 7 + iy * 13 & 31) < 3 ? 0xffe8d07f : 0xff9f6f25; } } } g32[row + px] = c || dt[((iy & 127) << 7) | (ix & 127)]; }
      if (lv) { if (ty === T.WATER && lv > 1) { const n = GB.n++; GB.i[n] = row + px; GB.x[n] = cam.x + dx * t; GB.y[n] = cam.y + dy * t; GB.dx[n] = dx * il; GB.dy[n] = dy * il; GB.dz[n] = dz * il; GB.f[n] = foot; GB.c[n] = g32[row + px]; }
        else { const m = mats[ty < 0 || ty > 12 ? 0 : ty], q = ((cam.y + dy * t) * lod + 262144 & 127) << 7 | (cam.x + dx * t) * lod + 262144 & 127, k = 1 + (m.lit[q] - 1) * lk, h = spOn ? m.sp[q] * sunK : 0, c = g32[row + px], r_ = (c & 255) * k + h, g_ = (c >> 8 & 255) * k + h * .92, b_ = (c >> 16 & 255) * (k * .8 + .2) + h * .7; g32[row + px] = 0xff000000 | (b_ > 255 ? 255 : b_) << 16 | (g_ > 255 ? 255 : g_) << 8 | (r_ > 255 ? 255 : r_); } }
    }
    if (PPL.on) ppGround(row, py);
  }
  if (GB.n && lv > 1) { LX.wt = performance.now(); lightWater(true); }
  if (Q && start > 1) hillsAbove(C, Q, start);
  gctx.putImageData(gimg, 0, 0); return horizon;
}
/* Ground higher than the lens sits above the flat horizon line. Walk out along every screen column and stack those slopes up against the sky, near to far. */
function hillsAbove(C, Q, start) { const { d, r, u } = B, hd = Math.hypot(d[0], d[1]) || 1, F = [d[0] / hd, d[1] / hd], tex = Q.tex; let topRow = start;
  for (let px = 0; px < W; px++) { const s = (px + .5 - W / 2) / cam.f, dx = F[0] + r[0] * s, dy = F[1] + r[1] * s; let ym = start;
    for (let t = 14; t < 900; t *= 1.035) { const x = cam.x + dx * t, y = cam.y + dy * t; let z, c, i = Math.floor((x - C.x0) * TPM), j = Math.floor((y - C.y0) * TPM); if (i >= 0 && j >= 0 && i < C.tw && j < C.th) { z = C.hgt[j * C.tw + i]; if (z <= cam.z - t * .03) continue; c = C.tex[j * C.tw + i]; } else { const a = Math.floor(Q.c[0] + Q.c[1] * x + Q.c[2] * y), b = Math.floor(Q.d[0] + Q.d[1] * x + Q.d[2] * y); if (a < 0 || b < 0 || a >= Q.w || b >= Q.h) break; const k = b * Q.w + a; z = (Q.z[k] - Q.base) * U; if (z <= cam.z - t * .03) continue; c = tex[k]; }
      const X = x - cam.x, Y = y - cam.y, Z = z - cam.z, zc = X * d[0] + Y * d[1] + Z * d[2]; if (zc < 1) continue; const sy = Math.max(0, Math.round(HC - cam.f * (X * u[0] + Y * u[1] + Z * u[2]) / zc)); if (sy >= ym) continue; c = rgb((c & 255) * .56 + 98, (c >> 8 & 255) * .56 + 94, (c >> 16 & 255) * .56 + 86); for (let v = sy; v < ym; v++) g32[v * W + px] = c; ym = sy; }
    if (ym < topRow) topRow = ym; }
  if (PPL.on) for (let v = topRow; v < start; v++) ppGround(v * W, v); }
/* One sun for the whole property: it stands at compass 249 degrees, where the sky paints it, so every hole turns under the same light. SUN is the way shadows fall on the hole being played. */
const SUN = [.93, .36];
function drawShadow(x, y, h, hw, kind) {
  const L = h * hole().shadow, px = -SUN[1], py = SUN[0];
  if (LX.lvl) { const q = projG(x, y); if (!q) return; const k = 1 - Math.max(LX.cloud - .3, 0) * .75, w = kind === 'tree' ? hw * 1.25 : hw, t = projG(x + SUN[0] * L, y + SUN[1] * L), s = projG(x + px * w, y + py * w); if (kind !== 'tower' && kind !== 'fence') LT_.contact(ctx, q, kind === 'tree' ? hw * .8 : Math.max(hw * 1.35, .25), .55); if (!t || !s || (q.x < -60 && t.x < -60) || (q.x > W + 60 && t.x > W + 60)) return; LT_.shadow(ctx, q, t, s, kind === 'tree' ? 'tree' : 'box', .62 * k * (1 - LX.night * .5)); return; }
  const pts = [[x + px * hw, y + py * hw], [x - px * hw, y - py * hw], [x + SUN[0] * L - px * hw * .5, y + SUN[1] * L - py * hw * .5], [x + SUN[0] * L + px * hw * .5, y + SUN[1] * L + py * hw * .5]].map(q => projG(q[0], q[1]));
  if (pts.some(q => !q)) return; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.fill();
}
const halfOf = im => { const [c, x] = cv(Math.max(1, im.width >> 1), Math.max(1, im.height >> 1)); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; };
function bill(img, p, hYd, wYd) { const hp = hYd * p.s, wp = wYd ? wYd * p.s : img.width * hp / img.height; if (hp < 1.5) return; while (img.height > hp * SS * 1.7 && img.height > 6 && !(img instanceof Image)) img = img._half || (img._half = halfOf(img)); ctx.drawImage(img, Math.round(p.x - wp / 2), Math.round(p.y - hp), Math.max(1, Math.round(wp)), Math.round(hp)); }
function artOf(o) { // the sprite and size (metres) an object is drawn with, for reflections and light through leaves
  switch (o.k) { case 'tree': return o.tk ? [window.ENV.tree(o.tk, hole().env.season), o.top, o.w] : [ART.tree, o.top, o.r * 2.3]; case 'bush': return [window.ENV.tree('gorse'), o.h, o.w]; case 'cactus': return [ART.sag[o.v], o.h, 0]; case 'rock': return [ART.rock[o.v], o.h, 0]; case 'mesa': return [ART.mesa, o.h, o.w];
    case 'house': return [envHouse(o.v), o.h, o.w]; case 'joshua': return [ART.joshua[o.v], o.h, 0]; case 'shrub': return [ART.shrub[o.v], o.h, o.h * 1.5]; case 'scene': { const im = window.ENV.SCENE[o.n2]; return im ? [im, o.h, o.w] : null; } case 'crew': return reflArt(o.q.name); case 'dash': return o.n ? reflArt(o.n) : null; } return null; }
const waterAt = i => { let a = 0, b = GB.n - 1; while (a <= b) { const m = (a + b) >> 1, v = GB.i[m]; if (v === i) return true; if (v < i) a = m + 1; else b = m - 1; } return false; };
let lightT = 0;
function lightAir() { // after the world and its weather, before the HUD
  const now = performance.now(), dt = Math.min(.05, (now - lightT) / 1000), lv = LX.lvl; LT_.pace(now - lightT, G.mode === 'dash'); lightT = now; if (!lv) return; const h = hole(), hz = LIVE.hz, PW = 2048, t = settings.reduce ? 0 : now / 1000, day = 1 - sstep(.25, .6, LX.night), clear = clamp(1.25 - LX.cloud * 1.2, 0, 1); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (lv > 1) { let du = (249 * DEG - cam.yaw - (h.bearing || 0)) * PW / (2 * Math.PI); du = ((du + PW / 2) % PW + PW) % PW - PW / 2; const sx = W / 2 + du, g = sstep(.12, .7, LX.gold), sy = Math.round(hz) - 147 + lerp(26, 132, g), seen = clamp(1.35 - Math.abs(du) / W, 0, 1) * day * clear; LX.sx = sx; LX.sy = sy;
    if (hz > -20) LT_.haze(ctx, W, hz, t, (.05 + g * .22 + (hole().env && /subtrop|tropical|links/.test(h.env.id) ? .1 : 0)) * (1 - LX.night * .5), LX.night > .5 ? '120,130,190' : g > .4 ? '255,206,160' : '255,250,235');
    if (seen > .04 && hz > 8 && sy > -60) { LT_.shafts(ctx, cvs, W, H, sx, sy, seen * (.26 + g * .3), g > .4); LT_.bloom(ctx, sx, sy, 58 + g * 26, seen * .62); }
    LT_.glints(ctx, GB, W, { a: day * clear * (.35 + seen * .6), sx, t });
    if (!settings.reduce && !paused) LT_.dust(ctx, W, H, dt, { sx, sy, a: day * (.18 + clear * .3), wind: clamp((G.winds[G.holeIdx] || { mph: 0 }).mph / 20, 0, 1) * Math.sin((G.winds[G.holeIdx] || { dir: 0 }).dir - cam.yaw), col: h.env && h.env.id === 'desert' ? '255,214,150' : '255,246,200' });
    if (!settings.reduce) { const me = G.mode === 'dash' && DASH.on ? DASH.racers[DASH.spect != null ? DASH.spect : G.cur] : null, sp = me && me.st === 'drive' ? clamp((me.cart.v - 4) / 9, 0, 1) + (me.cart.turbo > 0 ? .5 : me.cart.boosting ? .3 : 0) : 0; LT_.blur(ctx, cvs, W, H, cam, G.phase === 'aim' || G.phase === 'power', sp, W / 2, hz); } }
  LT_.grade(ctx, W, H, h.env ? h.env.id : 'desert', LX.night); ctx.restore(); }
/* Depth on full shots: a lane laid on the real ground from the ball down the aim line, narrowing into the distance, with a line and a number every
   50 yards (25 on short ones). It is painted before the trees and flags, so they stand in front of it, and it stays put while the ball flies over it. */
const YL = { o: null };
function yardLane() {
  const p = curP(); if (!p || !p.human || G.auto || advIs('kill') || G.calib) { YL.o = null; return null; }
  if (['aim', 'power', 'return', 'swing'].includes(G.phase) && !(G.phase === 'swing' && YL.o && M.launched)) { if (shotKind(p) !== 'full') { YL.o = null; return null; } const e = estimate(); YL.o = { x: p.x, y: p.y, yaw: G.aim, max: e.carry + e.roll, land: e.land, spread: e.spread }; }
  return ['aim', 'power', 'return', 'swing', 'flight'].includes(G.phase) && !OV.on ? YL.o : null;
}
function drawYards() {
  const o = yardLane(); if (!o) return; const F = [Math.sin(o.yaw), Math.cos(o.yaw)], Rv = [F[1], -F[0]], st = yd(o.max < yd(110) ? 25 : 50), hw = yd(7), end = Math.min(o.max + st, yd(330)), at = (d, l) => { const x = o.x + F[0] * d, y = o.y + F[1] * d; return proj(x + Rv[0] * l, y + Rv[1] * l, gz(x, y)); }; // each line is level, at the height of the ground on the aim line
  ctx.lineCap = 'butt'; let top = 1e9; const seen = []; // the ground's skyline on the way out: what sits behind a rise is not drawn
  for (let d = yd(8), n = 0; d <= end; d += Math.max(yd(4), d * .07), n++) { const a = at(d, -hw), b = at(d, hw), c = at(d, 0); if (!a || !b || !c) continue; const vis = c.y < top + 1; top = Math.min(top, c.y); if (!vis || n % 2) continue;
    const d2 = Math.min(end, d + Math.max(yd(4), d * .07)), k = clamp(1 - d / (end * 1.25), .25, 1); for (const s of [-1, 1]) { const u = s < 0 ? a : b, v = at(d2, s * hw); if (!v || v.y > u.y) continue; ctx.strokeStyle = `rgba(255,255,255,${(.5 * k).toFixed(2)})`; ctx.lineWidth = clamp(u.s * .16, 1, 3); ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(v.x, v.y); ctx.stroke(); } }
  top = 1e9; let ly = 1e9; for (let d = st; d <= end; d += yd(5)) { const c = at(d, 0); if (!c) continue; const vis = c.y < top + 1; top = Math.min(top, c.y); const m = Math.round(toYd(d)); if (m % Math.round(toYd(st)) || !vis) continue;
    const a = at(d, -hw), b = at(d, hw); if (!a || !b) continue; const w = clamp(c.s * .14, 1, 2); ctx.fillStyle = 'rgba(15,40,20,.35)'; ctx.beginPath(); ctx.moveTo(a.x, a.y + 1); ctx.lineTo(c.x, c.y + 1); ctx.lineTo(b.x, b.y + 1); ctx.lineTo(b.x, b.y + 1 + w); ctx.lineTo(c.x, c.y + 1 + w); ctx.lineTo(a.x, a.y + 1 + w); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    if (ly - c.y > 14) { ly = c.y; const z = Math.round(clamp(8 + c.s * 1.6, 11, 15)); chunk(String(m), Math.round(Math.min(b.x + 5, W - 32)), Math.round(b.y - z * .7), z, '#ffffff', 'left'); } }
}
function drawFlightDepth() { // in the air: a line straight down from the ball to its shadow, and the ring you aimed at
  const o = YL.o; if (!o || G.phase !== 'flight' || ball.putt) return; const L = projG(o.land[0], o.land[1]); if (L) { const rx = clamp(o.spread * L.s, 9, 70), a = clamp(Math.sin(cam.pitch) * 1.1, .22, .8), pu = settings.reduce ? 0 : Math.sin(performance.now() / 180) * .06; ctx.fillStyle = 'rgba(255,120,30,.3)'; ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(L.x, L.y, rx * (1 + pu), rx * a * (1 + pu), 0, 0, 7); ctx.fill(); ctx.stroke(); }
  const g = gz(ball.x, ball.y), h = ball.z - g; if (h < .5) return; const s = projG(ball.x, ball.y), b = proj(ball.x, ball.y, ball.z); if (!s || !b) return; const x = Math.round(s.x), y0 = Math.round(b.y) + 3, y1 = Math.round(s.y), r = clamp(4 + h * .22, 4, 12);
  ctx.fillStyle = 'rgba(20,10,30,.4)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r * .4, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let y = y0; y < y1; y += 6) ctx.fillRect(x, y, 1, Math.min(3, y1 - y));
}
function drawWorld() {
  lightFrame(); const hz = renderGround(); LIVE.hz = hz; drawSky(hz); if (liveOn()) window.LIFE.sky(ctx, { W, hz, t: performance.now() / 1000, night: LIVE.V.night, cloud: Math.max(LIVE.V.cloud, LIVE.V.rain, LIVE.V.snow), lat: CUP.loc && CUP.loc.lat, yaw: cam.yaw });
  ctx.drawImage(gcan, 0, 0);
  if (hz > -40) { const hd = isPort() ? 78 : 50, g = ctx.createLinearGradient(0, Math.max(hz, 0), 0, hz + hd); const lv = liveOn(), hzc = lv && LIVE.V.night > .5 ? '70,66,130' : lv && LIVE.V.gold < .35 ? '214,226,232' : hole().golden || lv ? '255,170,110' : '255,190,140'; g.addColorStop(0, `rgba(${hzc},.55)`); g.addColorStop(1, `rgba(${hzc},0)`); ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, hz), W, hd + 2); }
  try { drawYards(); } catch (e) { console.warn(e); }
  ctx.fillStyle = hole().golden ? 'rgba(60,15,45,.38)' : 'rgba(70,20,50,.32)';
  const vis = [];
  const add = (o, z = 0) => { const p = o.k === 'house' ? proj(o.x, o.y, o.gz) : projG(o.x, o.y, z); if (!p || p.z < 2 || p.x < -90 || p.x > W + 90 || p.y < -10) return null; vis.push([o, p]); return p; };
  const lit = liveLightsOn() > 0; // the light poles only stand there once it is dark enough to switch them on
  for (const o of COURSE.objs) if ((lit || o.k !== 'tower') && !(o.k === 'marker' && advIs('kill')) && add(o)) drawShadow(o.x, o.y, o.k === 'tree' ? o.top * .9 : o.h, o.k === 'cactus' ? o.h * .07 : o.k === 'tree' ? o.r * .8 : o.k === 'house' ? o.w * .42 : o.k === 'joshua' ? o.h * .12 : o.k === 'mesa' ? o.w * .45 : o.k === 'rock' ? o.h * .8 : o.k === 'cart' ? .62 : o.k === 'truck' ? 1.3 : o.k === 'fence' ? .05 : o.k === 'ledge' ? o.w * .4 : o.k === 'shrub' ? o.h * .6 : o.k === 'culvert' ? 2.3 : o.k === 'marker' ? .18 : .1, o.k);
  if (COURSE.walls && COURSE.walls.length) wallVis(vis);
  if (COURSE.far.length) wholeVis(vis);
  if (G.ride && G.phase === 'flyover') { const q = rideAt(G.ride.t); if (add({ k: 'cart', x: q.x, y: q.y, v: 0, yaw: q.yaw })) drawShadow(q.x, q.y, CART.h, .62); }
  // crew waiting on the tee
  const wait = G.mode === 'dash' ? [] : G.players.map((q, i) => i).filter(i => i !== G.cur && !G.players[i].teed && !G.players[i].holed);
  { let lat = -4.2; wait.forEach((i, n) => { const S = SPR[G.players[i].name], bw = S.vis ? S.vis.w * MPF : .7, row = Math.floor(n / 5); if (n % 5 === 0) lat = -4.2 - row * .5; lat -= bw / 2;
      const [x, y] = COURSE.teeAt(lat, 8.6 + row * 1.8 + (n % 2) * .4); lat -= bw / 2 + .15; const o = { k: 'crew', x, y, q: G.players[i] }; if (add(o)) drawShadow(o.x, o.y, S.Hm || ADULT_M, bw * .3); }); }
  const pin = hole().pin; if (add({ k: 'flag', x: pin[0], y: pin[1] })) drawShadow(pin[0], pin[1], FLAG_M, .03);
  if (G.calib && curP()) { const p = curP(), F = [Math.sin(G.aim), Math.cos(G.aim)], R = [F[1], -F[0]], at = r => [p.x + R[0] * r, p.y + R[1] * r];
    { const [x, y] = at(-2.7); if (add({ k: 'crew', x, y, q: { name: 'Lil Jesse' } })) drawShadow(x, y, SPR['Lil Jesse'].Hm, .2); }
    { const [x, y] = at(1.1); if (add({ k: 'marker', x, y, h: .3, w: .36 })) drawShadow(x, y, .3, .18); }
    { const [x, y] = at(3.2); if (add({ k: 'cart', x, y, v: 0, yaw: G.aim + Math.PI / 2 })) drawShadow(x, y, CART.h, .62); } }
  if (G.mode === 'dash' && DASH.on) dashVis(add); else if (advIs('kill')) killVis(add); else G.players.forEach((q, i) => { if (q.holed || i === G.cur || !q.teed) return; add({ k: 'oball', x: q.x, y: q.y, q }); });
  if (advIs('worst') && G.adv.h.cur && G.adv.h.cur.first && !G.adv.h.cur.first.holed && G.adv.h.cur.s[0] === G.adv.h.cur.s[1]) { const q = G.adv.h.cur.first; add({ k: 'oball', x: q.x, y: q.y, q: curP() || G.players[0] }); }
  if (G.relief) add({ k: 'drop', x: G.relief.x, y: G.relief.y });
  vis.sort((a, b) => b[1].z - a[1].z);
  const lv = LX.lvl; if (lv > 1 && GB.n > 40) { const list = []; for (const [o, p] of vis) { const m = artOf(o); if (!m || p.x < -20 || p.x > W + 20) continue; const hp = m[1] * p.s; if (hp < 5) continue; let up = -1; for (const f of [.02, .15, .35, .7]) { const x = clamp(Math.round(p.x), 0, W - 1), y = Math.round(p.y + hp * f + 1); if (y >= 0 && y < H && waterAt(y * W + x)) { up = 0; break; } } if (up === 0) list.push([m[0], p, m[1], m[2], 0]); } LT_.reflect(ctx, W, H, GB, list, settings.reduce ? 0 : performance.now() / 1000, LX.chop, null, LX.dirty); }
  const F2 = [Math.sin(cam.yaw), Math.cos(cam.yaw)], back = lv ? clamp(-(F2[0] * SUN[0] + F2[1] * SUN[1]) * 1.3 - .1, 0, 1) * (1 - LX.night) * clamp(1.2 - LX.cloud, 0, 1) : 0; // 1: looking straight into the sun
  for (const [o, p] of vis) {
    if (back > .08 && (o.k === 'tree' || o.k === 'bush' || o.k === 'joshua' || o.k === 'shrub' || o.k === 'scene' && o.n2 === 'flowers')) { const m = artOf(o); if (m && m[1] * p.s > 9) { bill(m[0], p, m[1], m[2]); const th = LT_.thin(m[0]); if (th) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = back * .85; bill(th, p, m[1], m[2]); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } continue; } }
    if (o.k === 'wall') { drawWall(o, p); continue; }
    if (o.k === 'tower') bill(ART.tower || (ART.tower = makeTower()), p, o.h, o.w);
    else if (o.k === 'cactus') bill(ART.sag[o.v], p, o.h);
    else if (o.k === 'rock') bill(ART.rock[o.v], p, o.h);
    else if (o.k === 'mesa') bill(ART.mesa, p, o.h, o.w);
    else if (o.k === 'tree') o.tk ? bill(window.ENV.tree(o.tk, hole().env.season), p, o.top, o.w) : bill(ART.tree, p, o.top, o.r * 2.3);
    else if (o.k === 'bush') bill(window.ENV.tree('gorse'), p, o.h, o.w);
    else if (o.k === 'cart') drawCart3D(o, p);
    else if (o.k === 'fence') bill(ART.fence, p, o.h, o.w);
    else if (o.k === 'truck') drawCar3D(o, p);
    else if (o.k === 'crew') billGolfer(SPR[o.q.name], p);
    else if (o.k === 'stake') { const hp = Math.max(2, o.h * p.s); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(p.x), Math.round(p.y - hp), Math.max(1, Math.round(p.s * .08)), Math.round(hp)); }
    else if (o.k === 'marker') bill(ART.marker, p, o.h, o.w);
    else if (o.k === 'ledge') bill(ART.ledge[o.v], p, o.h, o.w);
    else if (o.k === 'shrub') bill(ART.shrub[o.v], p, o.h, o.h * 1.5);
    else if (o.k === 'ocotillo') bill(ART.ocotillo, p, o.h, o.h * .6);
    else if (o.k === 'joshua') bill(ART.joshua[o.v], p, o.h);
    else if (o.k === 'house') bill(envHouse(o.v), p, o.h, o.w);
    else if (o.k === 'culvert') bill(ART.culvert, p, o.h, o.w);
    else if (o.k === 'flag') drawFlag(p);
    else if (o.k === 'oflag') wholeFlag(o, p);
    else if (o.k === 'scene') { const im = window.ENV.SCENE[o.n2]; if (im) bill(im, p, o.h, o.w); }
    else if (o.k === 'dash') o.draw(p);
    else if (o.k === 'oball') { const d = Math.max(2, Math.round(BALL_D * p.s)); ctx.fillStyle = 'rgba(40,10,30,.45)'; ctx.fillRect(Math.round(p.x - d / 2), Math.round(p.y), d, 1); ctx.fillStyle = o.q.human ? '#ffe680' : '#bcd4ff'; ctx.fillRect(Math.round(p.x - d / 2), Math.round(p.y - d), d, d); }
    else if (o.k === 'drop') { const r = clamp(p.s * 1.2, 5, 16); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * .5, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = '#ff4a2a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p.x, p.y, r + 2, r * .5 + 1, 0, 0, 7); ctx.stroke(); txt(G.relief.label, p.x, p.y - r * .5 - 14, 8, '#fff', 'center'); }
  }
}
const FLAG_M = 2.13, BALL_D = .0427, CUP_D = .108; // 7 ft flagstick, 1.68 in ball, 4.25 in cup
const CAR_V = ['truck', 'sedan', 'suv', 'van', 'suv-luxury', 'hatchback-sports', 'taxi']; // course 'truck' objects: v picks the model
function drawCar3D(o, p) { // nearest pre-rendered view of a parked Kenney car, anchored at its ground center
  const S = CARS && CARS.models[CAR_V[(o.v || 0) % CAR_V.length]]; if (!S || !S.img) { bill(ART.truckSide[o.v || 0], p, o.h, o.w); return; }
  const vy = Math.atan2(o.x - cam.x, o.y - cam.y), th = ((((vy - (o.yaw || 0)) / DEG) % 360) + 360) % 360, el = Math.atan2(cam.z - gz(o.x, o.y), Math.hypot(o.x - cam.x, o.y - cam.y)) / DEG;
  let best = null, bd = 1e9; for (const f of S.frames) { const d = Math.min(Math.abs(f.theta - th), 360 - Math.abs(f.theta - th)) + Math.abs(f.elev - el) * .6; if (d < bd) { bd = d; best = f; } }
  const k = p.s / S.ppm; if (best.h * k < 2) return;
  ctx.drawImage(S.img, best.x, best.y, best.w, best.h, Math.round(p.x - best.ox * k), Math.round(p.y - best.oy * k), Math.max(1, Math.round(best.w * k)), Math.max(1, Math.round(best.h * k)));
}
function drawCart3D(o, p) { // nearest pre-rendered view of the 3D cart for this camera, anchored at its ground center
  const S = CART3D && CART3D.sets.course; if (!S || !S.img) { bill(ART.cart[o.v || 0], p, ART.cart[o.v || 0].height / CART.ppm, ART.cart[o.v || 0].width / CART.ppm); return; }
  const vy = Math.atan2(o.x - cam.x, o.y - cam.y), th = ((((vy - (o.yaw || 0)) / DEG) % 360) + 360) % 360, el = Math.atan2(cam.z - gz(o.x, o.y), Math.hypot(o.x - cam.x, o.y - cam.y)) / DEG;
  let best = null, bd = 1e9; for (const f of S.frames) { const d = Math.min(Math.abs(f.theta - th), 360 - Math.abs(f.theta - th)) + Math.abs(f.elev - el) * .6; if (d < bd) { bd = d; best = f; } }
  const k = p.s / S.ppm; if (best.h * k < 2) return;
  ctx.drawImage(S.img, best.x, best.y, best.w, best.h, Math.round(p.x - best.ox * k), Math.round(p.y - best.oy * k), Math.max(1, Math.round(best.w * k)), Math.max(1, Math.round(best.h * k)));
}
/* a golfer's art, relit by light.js when the lighting is on; otherwise exactly as drawn */
function figDraw(img, sx, sy, sw, sh, dx, dy, dw, dh) { const L = LX.lvl && dh >= 26 && img && img.width ? LT_.figure(img, sx, sy, sw, sh) : null; if (L) ctx.drawImage(L, 0, 0, sw, sh, dx, dy, dw, dh); else ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh); }
const REFL = {}; function reflArt(n) { const S = SPR[n]; if (!S || !S.full || !S.vis) return null; if (!REFL[n]) { const h = S.vis.bot + 1, [c, x] = cv(S.full.width, h); x.drawImage(S.full, 0, 0); REFL[n] = c; } return [REFL[n], REFL[n].height * MPF, 0]; }
function billGolfer(S, p) { // front art as a billboard: foot anchor on the ground, MPF meters per art pixel
  const k = p.s * MPF, src = S.full; if (!src || !S.vis) return; const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  if (h < 3) return; figDraw(src, 0, 0, src.width, src.height, Math.round(p.x - S.vis.footX * k), Math.round(p.y - (S.vis.bot + 1) * k), w, h);
}
function drawCalibration() { // scale check on The Wash tee: everything below sits at the ball's depth
  const p = curP(); if (!p) return; const F = [Math.sin(G.aim), Math.cos(G.aim)], R = [F[1], -F[0]], g = gz(p.x, p.y), P3 = (r, h) => proj(p.x + R[0] * r, p.y + R[1] * r, g + h);
  const line = (h, col, lab, dy = -9) => { const a = P3(-5.4, h), b = P3(5.4, h), l = P3(-4.5, h); if (!a || !b) return; ctx.fillStyle = col; for (let x = Math.round(a.x); x < b.x; x += 4) ctx.fillRect(x, Math.round(a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)), 2, 1); ctx.font = '8px "Press Start 2P", monospace'; const tw = ctx.measureText(lab).width; ctx.fillStyle = 'rgba(10,16,34,.85)'; ctx.fillRect(Math.round(l.x) + 2, Math.round(l.y) + dy - 2, tw + 5, 12); txt(lab, Math.round(l.x) + 4, Math.round(l.y) + dy, 8, col, 'left'); };
  ctx.globalAlpha = 1; line(ADULT_M, '#ffe680', '1.8 M ADULT', 3); line(CART.seat, '#7dd8ff', 'CART SEAT .89 M'); line(CART.h, '#c9a8ff', 'CART ROOF 1.79 M', -10);
  const r0 = P3(-4.9, 0); if (r0) { ctx.fillStyle = '#fff'; for (let m = 0; m <= 2; m += .25) { const q = P3(-4.9, m); ctx.fillRect(Math.round(q.x) - (m % 1 ? 2 : 4), Math.round(q.y), m % 1 ? 4 : 8, 1); } const t = P3(-4.9, 2); ctx.fillRect(Math.round(r0.x), Math.round(t.y), 1, Math.round(r0.y - t.y)); txt('2 M', Math.round(t.x), Math.round(t.y) - 10, 8, '#fff', 'center'); }
  const b = projG(p.x, p.y), s = b ? b.s : 0, pl = golferPlacement(p), lj = SPR['Lil Jesse'];
  const rows = ['CALIBRATION · THE WASH TEE', `${s.toFixed(1)} PX/M AT THE BALL`, `PABLO ${SPR.Pablo.Hm.toFixed(2)} M · LIL JESSE ${lj.Hm.toFixed(2)} M`, `3D CART ${CART.len} M · ROOF ${CART.h} M · SEAT ${CART.seat} M`, `SEATED GOLFER FITS: SEE BACK LOT EXIT`, `BALL ${(BALL_D * s).toFixed(1)} PX · MARKER .30 M`, `SHEET SCALE ${pl ? pl.k.toFixed(2) : '-'} · CONTACT ON BALL`];
  plate(W - 222, 40, 216, rows.length * 11 + 8); rows.forEach((r, i) => txt(r, W - 216, 45 + i * 11, 8, i ? '#fff' : '#ffd23f'));
}
/* Flags in the Mode Select style: waving cloth, light and dark folds, dark outline, a white emblem and a gold ball on the pole. Drawn at the size they show, so every pixel stays sharp. */
const FLAGS = new Map(), FLAG_RED = '#e0262f', EMB = ['..##...', '.#####.', '.#####.', '..###..', '...#...', '..###..'];
function flagArt(w, col, race, f) { const key = w + col + (race ? 1 : 0) + f; let c = FLAGS.get(key); if (c) return c; if (FLAGS.size > 240) FLAGS.clear(); // f: one of 4 frames of the wave
  const h = Math.max(3, Math.round(w * .66)), amp = w * .085, pad = Math.ceil(amp) + 2, x = ([c] = cv(w + 2, h + pad * 2), c.getContext('2d')), base = hex(col), ph = f * Math.PI / 2, at = i => Math.round(Math.sin(i / w * 5.6 - ph) * amp * Math.min(1, i / w * 2.2)), tone = k => `rgb(${base.map(v => Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)).join()})`, ink = w >= 8;
  if (ink) { x.fillStyle = '#17121f'; for (let i = 0; i < w; i++) x.fillRect(i, pad + at(i) - 1, 2, h + 2); }
  for (let i = 0; i < w; i++) { const y = pad + at(i), k = Math.cos(i / w * 5.6 - ph), q = i < w * .12 ? .8 : k > .45 ? 1.16 : k < -.45 ? .74 : 1; x.fillStyle = tone(q); x.fillRect(i, y, 1, h); if (h > 6) { x.fillStyle = tone(q + .14); x.fillRect(i, y, 1, 1); x.fillStyle = tone(q * .82); x.fillRect(i, y + h - 1, 1, 1); } }
  if (race) { const n = Math.max(1, Math.round(h / 4)), x0 = w - n * 2; for (let i = Math.max(1, x0); i < w; i++) for (let j = 0; j < h; j++) { x.fillStyle = (Math.floor((i - x0) / n) + Math.floor(j / n)) % 2 ? '#17121f' : '#f6f2ea'; x.fillRect(i, pad + at(i) + j, 1, 1); } }
  else if (w >= 12) { const k = Math.max(1, Math.floor(h * .72 / 6)), ex = Math.round(w * .5 - 3.5 * k), ey = Math.round((h - 6 * k) / 2); x.fillStyle = '#fff6ec'; for (let j = 0; j < 6 * k; j++) for (let i = 0; i < 7 * k; i++) if (EMB[Math.floor(j / k)][Math.floor(i / k)] === '#') x.fillRect(ex + i, pad + at(ex + i) + ey + j, 1, 1); }
  c.pad = pad; FLAGS.set(key, c); return c; }
function flagOn(x, y, H_, w, col, race, left, sw = 1, off = 0) { // pole foot at x,y; H_ tall; cloth w wide; left: cloth flies to the left
  const top = y - H_, c = flagArt(w, col, race, settings.reduce ? 0 : (Math.floor(performance.now() / 150) + off) & 3), ink = w >= 8, b = Math.max(2, Math.round(sw * 1.8));
  if (left) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(c, 0, top + 1 - c.pad + 1); ctx.restore(); } else ctx.drawImage(c, x + sw, top + 1 - c.pad + 1);
  if (ink) { ctx.fillStyle = '#17121f'; ctx.fillRect(x - 1, top, sw + 2, H_); } ctx.fillStyle = race ? '#aeb6c6' : '#fbf6ea'; ctx.fillRect(x, top, sw, H_); if (sw > 1) { ctx.fillStyle = race ? '#6a7288' : '#c2b9a4'; const q = Math.max(1, sw >> 1); ctx.fillRect(x + sw - q, top, q, H_); }
  if (ink) { const bx = x + (sw >> 1) - (b >> 1); ctx.fillStyle = '#17121f'; ctx.fillRect(bx - 1, top - b, b + 2, b + 1); ctx.fillRect(bx, top - b - 1, b, 1); ctx.fillStyle = '#ffce3a'; ctx.fillRect(bx, top - b, b, b); ctx.fillStyle = '#fff2b0'; ctx.fillRect(bx, top - b, Math.max(1, b >> 1), Math.max(1, b >> 1)); } }
function drawFlag(p) { // true size; a marker takes over when the stick would be too short to read
  const hp = FLAG_M * p.s, x = Math.round(p.x), y = Math.round(p.y), far = hp < 14, H2 = Math.round(far ? 14 : hp), sw = Math.max(1, Math.round(.04 * p.s)), cw = Math.max(2, Math.round(CUP_D * p.s));
  ctx.fillStyle = '#1a1010'; ctx.fillRect(x - (cw >> 1), y - 1, cw, Math.max(1, Math.round(cw * .3)));
  flagOn(x, y, H2, Math.max(9, Math.round(.72 * p.s)), FLAG_RED, false, isPort() && curP() && curP().club === PT, sw);
  if (far) { const ty = y - H2 - 11, bob = settings.reduce ? 0 : Math.floor(performance.now() / 400) % 2; ctx.fillStyle = '#0a1022'; ctx.fillRect(x - 5, ty - 1 + bob, 11, 1); ctx.fillStyle = '#ffd23f'; for (let r = 0; r < 5; r++) ctx.fillRect(x - 4 + r, ty + r + bob, 9 - r * 2, 1); }
  G.tagAt = [x, y - H2 - (far ? 13 : 6 + Math.round(sw * 1.8))];
}
function pinTag(x, y) { // short game: the distance to the cup, hung right over the flag
  const p = curP(); if (!p || !p.human || G.ring || !['aim', 'power', 'return'].includes(G.phase)) return; const k = shotKind(p), d = pinDistP(p); if (k === 'full' && toYd(d) > 60) return;
  const s = fmtDist(d, k === 'putt'); ctx.font = '8px "Press Start 2P", monospace'; const w = Math.ceil(ctx.measureText(s).width) + 8, lim = isPort() ? 36 : 26, side = y - 13 < lim, bx = clamp(Math.round(side ? x + 16 : x - w / 2), 2, W - w - 2), by = Math.max(lim, Math.round(y - 13));
  ctx.fillStyle = '#17121f'; ctx.fillRect(bx - 1, by - 1, w + 2, 14); ctx.fillStyle = '#2b2f3c'; ctx.fillRect(bx, by, w, 12); ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx, by + 11, w, 1);
  if (!side) { ctx.fillStyle = '#17121f'; ctx.fillRect(Math.round(x) - 1, by + 13, 3, 1); ctx.fillRect(Math.round(x), by + 14, 1, 1); }
  txt(s, bx + w / 2, by + 2, 8, '#ffffff', 'center', '#17121f'); }
function drawBall(b) { // true 42.7 mm ball; a 2 px floor and a flight marker keep it visible (drawing only, never collision)
  const air = b.z != null && b.z - gz(b.x, b.y) > .05, sp = projG(b.x, b.y), p = proj(b.x, b.y, b.z != null ? b.z : gz(b.x, b.y)); if (!p) return;
  const dt = BALL_D * (advIs('kill') ? 2.3 : 1) * p.s, d = clamp(Math.round(dt), 3, 24), x = Math.round(p.x - d / 2), y = Math.round(p.y - d);
  if (sp) { const h = air ? Math.max(0, (b.z - gz(b.x, b.y))) : 0, k = air ? clamp(1 - h / 25, .35, 1) : 1, sw = Math.max(3, Math.round(d * 1.1 * k)), sx = Math.round(sp.x - sw / 2 + (air ? 0 : 1)), sy = Math.round(sp.y) - 1;
    ctx.fillStyle = `rgba(30,10,30,${(.45 * k).toFixed(2)})`; if (d < 5) ctx.fillRect(sx, sy + 1, sw, 1); else { ctx.fillRect(sx + 1, sy, sw - 2, 1); ctx.fillRect(sx, sy + 1, sw, 1); if (sw > 7) ctx.fillRect(sx + 1, sy + 2, sw - 2, 1); } }
  if (LX.lvl > 1 && air && b.trail && b.trail.length > 3 && !settings.reduce) for (let i = 1; i < 4; i++) { const t = b.trail[b.trail.length - i], q = proj(t[0], t[1], t[2]); if (!q) continue; ctx.globalAlpha = .34 - i * .08; ctx.drawImage(ballSprite(d), Math.round(q.x - d / 2), Math.round(q.y - d)); ctx.globalAlpha = 1; } // motion blur on the ball
  ctx.drawImage(ballSprite(d), x, y);
  if (dt < 3 && !air && (G.phase === 'flight' || G.phase === 'result') && b === ball && !b.putt) { const bob = settings.reduce ? 0 : Math.floor(performance.now() / 160) % 2, cx = Math.round(p.x), cy = y - 9 + bob; // on the ground and far off: a pointer over the ball
    ctx.fillStyle = '#17121f'; ctx.fillRect(cx - 5, cy - 1, 11, 2); for (let r = 0; r < 5; r++) ctx.fillRect(cx - 5 + r, cy + r, 11 - r * 2, 2); ctx.fillStyle = '#ffffff'; for (let r = 0; r < 4; r++) ctx.fillRect(cx - 3 + r, cy + r, 7 - r * 2, 1); }
  if (dt < 2 && air && G.phase === 'flight') { const r = 5, cx = Math.round(p.x), cy = Math.round(p.y - 1); ctx.fillStyle = 'rgba(255,240,180,.8)'; // subtle bracket marker
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c2]) => { ctx.fillRect(cx + a * r - (a > 0 ? 1 : 0), cy + c2 * r - (c2 > 0 ? 1 : 0), 2, 1); ctx.fillRect(cx + a * r - (a > 0 ? 0 : 0), cy + c2 * r - (c2 > 0 ? 1 : 0), 1, 2); }); }
}
function drawTrail(tr) { ctx.fillStyle = G.spTrail || (G.pureTrail ? 'rgba(255,230,110,.95)' : 'rgba(255,255,255,.75)'); for (let i = 0; i < tr.length; i += 3) { const p = proj(tr[i][0], tr[i][1], tr[i][2]); if (p) ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); } }

/* golfer + separate club layer + swing effect */
const golferSheet = p => (shotKind(p) !== 'putt' || ['swing', 'flight', 'result'].includes(G.phase) && G.shotKind !== 'putt') && powSheet(p) || (['swing', 'flight', 'result'].includes(G.phase) ? G.shotKind === 'putt' : shotKind(p) === 'putt') && !bladed(p) && PUTT[p.name] || REAR[p.name];
const moodSrc = n => 'sprites/react/' + n.toLowerCase().replace(/ /g, '-') + '.png';
function moodFrame(p) { // once the ball is down (or gone) he turns round and lets you know how he feels: fist pump, arms up, hands on head, head down
  if (G.phase !== 'result' || !MOOD[p.name] || settledId !== shotId) return -1; if (advIs('kill')) return G.adv.h.mood; const d = p.strokes - hole().par, t = Math.floor(performance.now() / 260) % 2; if (p.holed) return p.strokes >= PICKUP ? 3 : d < 0 ? (settings.reduce ? 1 : t ? 1 : 0) : d === 0 ? 0 : d === 1 ? 3 : 3; return G.lastPen || (G.shotKind === 'putt' && G.shotFrom < yd(6)) ? 2 : -1; }
/* everyone's mood in a row, for the scorecard and the final board. list: [[name, frame], ...] */
const moodRow = list => `<div class="moods">${list.map(([n, f]) => `<div class="mood" role="img" aria-label="${esc(n)}"><i class="${f === 1 ? 'hop' : ''}" style="background-image:url(${moodSrc(n)});background-position-x:${(f * 100 / 3).toFixed(2)}%"></i><span>${esc(n)}</span></div>`).join('')}</div>`;
const SHORT_CUE = 80; // putts and chips: takeaway -> impact frame at 80 ms
function rearFrame(p) { // which pose of the rear swing sheet to show right now
  const R = REAR[p.name], kind = shotKind(p); if (!R) return 0;
  if (golferSheet(p) === PUTT[p.name]) { if (G.phase === 'power' || G.phase === 'return') return 1; if (!['swing', 'flight', 'result'].includes(G.phase)) return 0; const t = M.animT || 0; return t < SHORT_CUE ? 1 : t < SHORT_CUE + 90 ? 2 : 3; }
  if (G.phase === 'power' || G.phase === 'return') return kind === 'full' ? (M.P < .45 ? 1 : 2) : 1;
  if (['swing', 'flight', 'result'].includes(G.phase)) {
    const t = M.animT || 0;
    if (kind !== 'full') return t < SHORT_CUE ? 1 : t < SHORT_CUE + 60 ? 3 : 4;
    let i = 0; while (i < R.frames.length - 1 && t >= R.starts[i + 1]) i++; return i;
  }
  return 0; // address
}
const snapK = k => Math.abs(k - 1) < .08 ? 1 : k; // the rig keeps the sheet at 1:1; elsewhere it scales with perspective
function solveFeet(p) { // where his feet go so the sheet's contact pixel sits on the ball, with the foot anchor on the ground
  const R = golferSheet(p), bz = gz(p.x, p.y), b = proj(p.x, p.y, bz); if (!R || !b) return null;
  const k = snapK(b.s * MPR), dx = (R.pivot.x - R.contact.x) * k, dy = (R.pivot.y - R.contact.y) * k;
  let w = unproj(b.x + dx, b.y + dy, bz); if (!w) return null;
  for (let it = 0; it < 2; it++) { const q = projG(w[0], w[1]); if (!q) break; w = unproj(b.x + dx, b.y + dy, gz(w[0], w[1])) || w; }
  const qf = projG(w[0], w[1]); return { x: w[0], y: w[1], adj: qf ? k / (qf.s * MPR) : 1 }; // adj: the sheet keeps the ball-depth scale (exactly 1 in the rig)
}
function golferPlacement(p) { // live during aim; frozen in the world once the swing starts, so nothing slides
  const R = golferSheet(p); if (!R) return null;
  if (G.phase === 'aim' && !OV.on || G.phase === 'handoff' || !p.feet) { const f = OV.t < 1.5 ? overFeet(p) : solveFeet(p); if (f) p.feet = f; }
  if (!p.feet) return null; const q = projG(p.feet.x, p.feet.y); if (!q) return null;
  let k = q.s * MPR * (p.feet.adj || 1); if (Math.abs(k - 1) < .004) k = 1; return { R, q, k, ox: Math.round(q.x - R.pivot.x * k), oy: Math.round(q.y - R.pivot.y * k), bp: projG(p.x, p.y) };
}
function drawGolfer(lit) { // lit: a second pass at night, no shadow
  if (OV.on) { const p = curP(), R = golferSheet(p); if (!lit) drawOverBall(p); if (R && LX.lvl && !lit && LT_.FL.left > 0) { const n = R.frames[(drawGolfer.n = ((drawGolfer.n || 0) + 1) % R.frames.length)]; LT_.figure(R.img, n.x * 2, n.y * 2, n.width * 2, n.height * 2); } return; }
  const p = curP(), pl = golferPlacement(p); if (!pl || pl.q.y > H + 120 || pl.q.y < -40) return;
  const { R, q, k, ox, oy } = pl, pw = R.pow, f = R.frames[pw === 'caddie' ? Math.max(0, powAt(POW_MS.caddie, performance.now() - DASH.racers[G.cur].powT)) : rearFrame(p)], S_ = R.sh || R, sf = pw === 'caddie' ? S_.frames[0] : S_.frames[rearFrame(p)], L = hole().shadow || 1.8, Hpx = (SPR[p.name].Hm || ADULT_M) / MPR;
  // shadow: the same silhouette laid on the turf toward the sun's shadow direction, projected through the camera
  const tip = projG(p.feet.x + SUN[0] * L * (SPR[p.name].Hm || ADULT_M), p.feet.y + SUN[1] * L * (SPR[p.name].Hm || ADULT_M));
  if (tip && !lit) { const c = -(tip.x - q.x) / Hpx, d = -(tip.y - q.y) / Hpx; ctx.save(); const pen = LX.lvl ? [[-.05, .12], [-.025, .12], [0, .14], [.025, .12], [.05, .12]] : [[0, .34]]; for (const [j, al] of pen) { ctx.globalAlpha = al * (LX.lvl ? 1 - Math.max(LX.cloud - .3, 0) * .7 : 1); const c2 = c + j; ctx.setTransform(k, 0, c2, d, q.x - k * S_.pivot.x - c2 * S_.pivot.y, q.y - d * S_.pivot.y); ctx.drawImage(S_.sil, sf.x * 2, sf.y * 2, sf.width * 2, sf.height * 2, 0, 0, sf.width, sf.height); } ctx.restore(); }
  const put = (g, a) => { ctx.globalAlpha *= a; figDraw(R.img, g.x * 2, g.y * 2, g.width * 2, g.height * 2, ox, oy, Math.max(1, Math.round(g.width * k)), Math.max(1, Math.round(g.height * k))); }, i = R.frames.indexOf(f), a0 = ctx.globalAlpha;
  if (LX.lvl > 1 && !pw && !lit && !settings.reduce && R === REAR[p.name] && i > 2 && ['swing', 'flight'].includes(G.phase) && shotKind(p) === 'full') { const u = ((M.animT || 0) - R.starts[i]) / 95; if (u >= 0 && u < 1) { if (i > 3) { put(R.frames[i - 2], .16 * (1 - u)); ctx.globalAlpha = a0; } put(R.frames[i - 1], .42 * (1 - u)); ctx.globalAlpha = a0; } } // the club and arms smear through the ball
  put(f, 1); ctx.globalAlpha = a0; if (LX.lvl && !lit && G.phase === 'aim' && LT_.FL.left > 0) { const n = R.frames[(drawGolfer.n = ((drawGolfer.n || 0) + 1) % R.frames.length)]; LT_.figure(R.img, n.x * 2, n.y * 2, n.width * 2, n.height * 2); } // get the swing ready while he lines up
}
function drawMood(p, lit) { // the reaction itself, standing just left of the cup or the ball that stayed out
  const i = moodFrame(p); if (i < 0 || G.mode === 'dash') return; const M_ = MOOD[p.name], b = G.lastPen ? [p.x, p.y] : p.holed && !advIs('kill') ? hole().pin : [ball.x, ball.y], F = [Math.sin(cam.yaw), Math.cos(cam.yaw)], x = b[0] - F[1] * 1.45 + F[0] * .5, y = b[1] + F[0] * 1.45 + F[1] * .5, q = projG(x, y); if (!q || q.s * ADULT_M < 12) return;
  let k = q.s * MPR; k = Math.abs(k - 1) < .12 ? 1 : k; const f = M_.frames[i], hop = i === 1 && !settings.reduce ? Math.round(Math.abs(Math.sin(performance.now() / 150)) * 5 * k) : 0, w = Math.round(f.width * k), h = Math.round(f.height * k); ctx.fillStyle = 'rgba(70,20,50,.32)'; if (!lit) drawShadow(x, y, SPR[p.name].Hm || ADULT_M, .28);
  figDraw(M_.img, f.x * 2, f.y * 2, f.width * 2, f.height * 2, Math.round(q.x - M_.pivot.x * k), Math.round(q.y - M_.pivot.y * k) - hop, w, h); }
/* ---------- estimate (carry + roll), target marker ---------- */
let EST = null;
function estimate() {
  const p = curP(), kind = shotKind(p), key = [p.x, p.y, p.club, p.low, G.aim.toFixed(4), G.tgt.toFixed(2), G.puttMax, !!p.armed].join(); if (EST && EST.key === key) return EST;
  if (kind === 'putt') return (EST = { key, putt: true });
  const P = clamp(G.tgt / carryMax(p), 0, 1), shot = resolveShot(p, kind, P, 0, G.aim, true), b = newBall(p.x, p.y), dialed = armed(p, 'dialed-in'); b.trail = []; b.track = [];
  launchBall(b, shot, dialed ? wind() : null); runBall(b, COURSE, 1 / 120); const land = b.land || [b.x, b.y];
  const carry = Math.hypot(land[0] - p.x, land[1] - p.y), roll = Math.hypot(b.x - land[0], b.y - land[1]);
  const w = zoneW(p, kind), r = zoneRating(p, kind), spread = carry * Math.tan(((2.6 - .18 * r) * .7 + w * 4) * DEG) + carry * (.05 - r * .003) + yd(1);
  return (EST = { key, P, land, rest: [b.x, b.y], carry, roll, trail: b.trail, spread, holed: b.mode === 'cup', banked: b.banked, restType: typeAt(b.x, b.y), track: b.track, bounces: b.bounces || [], dialed });
}
const kind0 = p => shotKind(p);
function drawAimGuide(p) {
  if (!['aim', 'power', 'return'].includes(G.phase)) return;
  const mo = G.mystery && kind0(p) !== 'putt' ? G.mystery.off * Math.min(1, G.mystery.t / .6, (G.mystery.dur - G.mystery.t) / .8) : 0, F = [Math.sin(G.aim + mo), Math.cos(G.aim + mo)], kind = shotKind(p);
  if (kind === 'putt') {
    const L = Math.max(G.tgt + 3, 7), gs = L < 9 ? 1 : L < 18 ? 2 : 3, nx = Math.ceil(7 / gs), ny = Math.ceil(L / gs) + 1, Rv = [F[1], -F[0]], PT_ = (i, j) => { const x = p.x + Rv[0] * i * gs + F[0] * j * gs, y = p.y + Rv[1] * i * gs + F[1] * j * gs; return { x, y, on: typeAt(x, y) === T.GREEN, q: projG(x, y) }; }, Gd = []; // grid laid along the putt; beads run downhill, faster where it is steeper
    for (let j = -1; j <= ny; j++) { const row = []; for (let i = -nx; i <= nx; i++) row.push(PT_(i, j)); Gd.push(row); } ctx.lineWidth = 1;
    const seg = (a, b) => { if (!a.on || !b.on || !a.q || !b.q) return; ctx.strokeStyle = 'rgba(226,255,140,.72)'; ctx.beginPath(); ctx.moveTo(Math.round(a.q.x) + .5, Math.round(a.q.y) + .5); ctx.lineTo(Math.round(b.q.x) + .5, Math.round(b.q.y) + .5); ctx.stroke(); }, tm = settings.reduce ? .5 : performance.now() / 1000;
    Gd.forEach((row, j) => row.forEach((a, i) => { if (row[i + 1]) seg(a, row[i + 1]); if (Gd[j + 1]) seg(a, Gd[j + 1][i]); }));
    Gd.forEach((row, j) => row.forEach((a, i) => { if (!a.on || !a.q) return; ctx.fillStyle = '#efffa8'; ctx.fillRect(Math.round(a.q.x) - 2, Math.round(a.q.y), 5, 1); ctx.fillRect(Math.round(a.q.x) - 1, Math.round(a.q.y) - 1, 3, 3); const s = hole().slope(a.x, a.y, T.GREEN); if (!s) return; const m = Math.hypot(s[0], s[1]); if (m < .002) return; const along = Math.abs(s[0] * F[0] + s[1] * F[1]) > Math.abs(s[0] * Rv[0] + s[1] * Rv[1]), d = along ? F : Rv, sg = -Math.sign(s[0] * d[0] + s[1] * d[1]), u = (tm * (.25 + m * 34) + (i + j) * .37) % 1, x = a.x + d[0] * sg * gs * u, y = a.y + d[1] * sg * gs * u; if (typeAt(x, y) !== T.GREEN) return; const q = projG(x, y); if (q) { ctx.fillStyle = m > .015 ? '#ffe14a' : '#ffffff'; ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 2, 2); } }));
    for (let k = .3, n = 0; k < G.tgt; k += Math.max(.22, G.tgt / 26), n++) { const q = projG(p.x + F[0] * k, p.y + F[1] * k); if (!q) continue; const mid = k > G.tgt * .3 && k < G.tgt * .62, w = clamp(Math.round(q.s * .05), 2, 5); if (mid && n % 2 === 0) { const h = Math.max(3, w + 1); for (let y = 0; y < h; y++) { const hw = Math.round(y * 1.3) + 1; ctx.fillStyle = '#e6ff9a'; ctx.fillRect(Math.round(q.x) - hw, Math.round(q.y) - h + y, hw * 2, 1); } } else if (!mid) { ctx.fillStyle = 'rgba(20,50,20,.45)'; ctx.fillRect(Math.round(q.x - w / 2), Math.round(q.y) + 1, w, 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(q.x - w / 2), Math.round(q.y) - 1, w, 2); } }
    if (armed(p, 'tiger-read')) { const P = clamp(G.tgt / G.puttMax, .02, 1), key = [p.x, p.y, G.aim.toFixed(4), P.toFixed(3)].join(); let R_ = drawAimGuide.read; // Tiger Read: the real roll at this power
      if (!R_ || R_.key !== key) { const b = newBall(p.x, p.y), L_ = [[p.x, p.y]]; launchBall(b, resolveShot(p, 'putt', P, 0, G.aim, true)); while (b.mode !== 'rest' && b.mode !== 'cup' && b.t < 20) { stepBall(b, 1 / 60, COURSE, null); const l = L_[L_.length - 1]; if (Math.hypot(b.x - l[0], b.y - l[1]) > .12) L_.push([b.x, b.y]); } R_ = drawAimGuide.read = { key, L: L_, cup: b.mode === 'cup' }; }
      for (const [w, col] of [[4, '#17121f'], [2, R_.cup ? '#7dff6a' : SPECIAL['tiger-read'].col]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let on = false; for (const pt of R_.L) { const z = projG(pt[0], pt[1]); if (!z) { on = false; continue; } on ? ctx.lineTo(z.x, z.y) : ctx.moveTo(z.x, z.y); on = true; } ctx.stroke(); }
      const e_ = projG(...R_.L[R_.L.length - 1]); if (e_) { ctx.fillStyle = '#17121f'; ctx.fillRect(Math.round(e_.x) - 3, Math.round(e_.y) - 3, 6, 6); ctx.fillStyle = R_.cup ? '#7dff6a' : '#ffffff'; ctx.fillRect(Math.round(e_.x) - 2, Math.round(e_.y) - 2, 4, 4); } }
    const q = projG(p.x + F[0] * G.tgt, p.y + F[1] * G.tgt); if (q) { ctx.strokeStyle = '#ff7a2a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(q.x, q.y, 5, 2.5, 0, 0, 7); ctx.stroke(); }
    return;
  }
  const e = estimate();
  ctx.fillStyle = '#fff'; for (let i = 0, st = OV.on ? Math.max(8, Math.ceil(e.trail.length / 24)) : 8; i < e.trail.length; i += st) { const t = e.trail[i]; const q = proj(t[0], t[1], t[2]); if (q) ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); }
  const L = projG(e.land[0], e.land[1]);
  if (L) { // landing area + target marker
    const perp = [F[1], -F[0]], a1 = projG(e.land[0] + perp[0] * e.spread, e.land[1] + perp[1] * e.spread), a2 = projG(e.land[0] - perp[0] * e.spread, e.land[1] - perp[1] * e.spread), d1 = projG(e.land[0] + F[0] * e.spread * .6, e.land[1] + F[1] * e.spread * .6);
    if (a1 && a2 && d1) { const rx = Math.max(4, Math.hypot(a1.x - a2.x, a1.y - a2.y) / 2), ry = Math.max(2, Math.abs(d1.y - L.y)); ctx.fillStyle = OV.on ? 'rgba(255,120,30,.38)' : 'rgba(255,140,60,.22)'; ctx.strokeStyle = OV.on ? '#ffe9b0' : 'rgba(255,200,120,.7)'; ctx.lineWidth = OV.on ? 1.5 : 1; ctx.beginPath(); ctx.ellipse(L.x, L.y, OV.on ? Math.max(rx, 10) : rx, OV.on ? Math.max(ry, 7) : ry, Math.atan2(a1.y - a2.y, a1.x - a2.x), 0, 7); ctx.fill(); ctx.stroke(); }
    if (p.focus > 0 && itemsOn() && kind === 'full') { const r2 = clamp(L.s * 1.2, 3, 6), pz = 1 + .25 * Math.sin(performance.now() / 120); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L.x - 10 * pz, L.y); ctx.lineTo(L.x - 4, L.y); ctx.moveTo(L.x + 4, L.y); ctx.lineTo(L.x + 10 * pz, L.y); ctx.moveTo(L.x, L.y - 6 * pz); ctx.lineTo(L.x, L.y - 3); ctx.moveTo(L.x, L.y + 3); ctx.lineTo(L.x, L.y + 6 * pz); ctx.stroke(); ctx.strokeStyle = '#7ae8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(L.x, L.y, r2 * 1.6, r2 * .9, 0, 0, 7); ctx.stroke(); }
    ctx.strokeStyle = '#ff6a1a'; ctx.lineWidth = 2; const r = OV.on ? 4 : clamp(L.s * 1.8, 4, 9); ctx.beginPath(); ctx.ellipse(L.x, L.y, r, r * (OV.on ? .9 : .55), 0, 0, 7); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(L.x) - 1, Math.round(L.y) - 1, 3, 3);
  }
  // roll line to the estimated stop (Dialed In: the real bounce-and-roll path, with the first bounce marked)
  if (e.dialed) { ctx.strokeStyle = SPECIAL['dialed-in'].col; ctx.lineWidth = 2; ctx.beginPath(); [e.land].concat(e.track).concat([e.rest]).forEach((pt, i) => { const q = projG(pt[0], pt[1]); if (!q) return; i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
    e.bounces.slice(0, 3).forEach((bn, i) => { const q = projG(bn[0], bn[1]); if (!q) return; ctx.fillStyle = i ? '#ffb07a' : '#ffffff'; ctx.fillRect(Math.round(q.x) - 2, Math.round(q.y) - 2, 4, 4); if (i === 0) txt(bn[2] === T.PATH ? 'PATH KICK' : '1ST BOUNCE', q.x, q.y - 12, 8, SPECIAL['dialed-in'].col, 'center'); }); }
  const steps = Math.max(2, Math.ceil(e.roll / .8)); ctx.fillStyle = 'rgba(255,240,150,.9)';
  for (let i = 1; i <= (e.dialed ? 0 : steps); i++) { const q = projG(lerp(e.land[0], e.rest[0], i / steps), lerp(e.land[1], e.rest[1], i / steps)); if (q) ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }
  const R = projG(e.rest[0], e.rest[1]); if (R) { ctx.strokeStyle = PENALTY(e.restType) || e.restType === T.OB ? '#ff3a3a' : '#ffe680'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(R.x - 3, R.y - 2); ctx.lineTo(R.x + 3, R.y + 2); ctx.moveTo(R.x + 3, R.y - 2); ctx.lineTo(R.x - 3, R.y + 2); ctx.stroke(); }
  if (OV.on && L) overLabel(e, L, R);
}
function overLabel(e, L, R) { const bad = PENALTY(e.restType) || e.restType === T.OB, a = Math.round(toYd(e.carry)) + ' YD', b = lieName(e.restType).toUpperCase(); let x = Math.round(L.x + 16), y = Math.round(L.y - 10); ctx.font = '15px "Lilita One", sans-serif'; const w = Math.max(ctx.measureText(a).width, (ctx.font = '11px "Lilita One", sans-serif', ctx.measureText(b).width)) + 12; if (x + w > W - 4) x = Math.round(L.x - 16 - w); plate(x, y, w, 32); chunk(a, x + 6, y + 3, 15, '#ffffff', 'left'); chunk(b, x + 6, y + 18, 11, bad ? '#ff7a6a' : '#ffd23f', 'left'); }

/* ---------- HUD ---------- */
function chunk(s, x, y, size, col, al = 'center') { ctx.font = size + 'px "Lilita One", sans-serif'; ctx.textAlign = al; ctx.textBaseline = 'top'; ctx.fillStyle = '#1d2029'; ctx.fillText(s, x, y + 2); ctx.fillStyle = col; ctx.fillText(s, x, y); }
function txt(s, x, y, size = 8, col = '#fff', al = 'left', sh = '#0a1022') { ctx.font = size + 'px "Press Start 2P", monospace'; ctx.textAlign = al; ctx.textBaseline = 'top'; if (sh) { ctx.fillStyle = sh; ctx.fillText(s, x + 1, y + 1); } ctx.fillStyle = col; ctx.fillText(s, x, y); }
function plate(x, y, w, h) { // slate keycap panel: dark edge, top highlight, 2 px drop
x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); const B_ = (o, c, f) => { ctx.fillStyle = f; ctx.fillRect(x + o + c, y + o, w - 2 * (o + c), h - 2 * o); ctx.fillRect(x + o, y + o + c, w - 2 * o, h - 2 * (o + c)); }; ctx.fillStyle = 'rgba(8,10,28,.45)'; ctx.fillRect(x + 3, y + h, w - 6, 2); B_(0, 2, '#0d0e20'); B_(1, 2, '#b4bde0'); B_(2, 1, '#1c1f3e'); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x + 3, y + 2, w - 6, Math.max(1, Math.round(h * .3))); }
const fmtDist = (d, putt) => putt || toYd(d) < 15 ? Math.max(1, Math.round(toFt(d))) + ' FT' : Math.round(toYd(d)) + ' YD'; // d in meters
function isPressure(p) {
  if (G.practice || G.mode || G.holeIdx !== cupLast()) return false;
  const act = activeIdx(), proj2 = q => (G.po ? 0 : regTotal(q)) + q.strokes, me = proj2(p), lead = Math.min(...act.map(i => proj2(G.players[i])));
  return act.length > 1 && me - lead <= 2;
}
const isPort = () => document.body.classList.contains('port');
function wrapW(s, max) { const out = ['']; for (const w of String(s).split(' ')) { const t = (out[out.length - 1] + ' ' + w).trim(); if (t.length > max && out[out.length - 1]) out.push(w); else out[out.length - 1] = t; } return out; }
function drawHUD() {
  const h = hole(), p = curP(), w = wind(), port = isPort();
  // hole, distance/wind and golfer plates are live page elements (#hud); the canvas keeps the minimap and meter
  const far = p && G.phase === 'aim' && shotKind(p) !== 'putt' && !G.calib && !OV.on && pinFar();
  if (p && G.phase !== 'flyover' && port) { if (far && G.mode !== 'dash' && !advIs('kill')) drawMinimap(p, false); if (['aim', 'power', 'return', 'swing'].includes(G.phase)) drawMeter(p); }
  else if (p && G.phase !== 'flyover') {
    if (!G.calib && G.mode !== 'dash' && !advIs('kill')) drawMinimap(p, far);
    if (['aim', 'power', 'return', 'swing'].includes(G.phase)) drawMeter(p);
  }
  if (G.banner) { const b = G.banner, a = clamp(b.t / .2, 0, 1) * clamp((b.life - b.t) / .3, 0, 1); ctx.globalAlpha = a;
    const sm = b.small ? wrapW(b.small, Math.floor((W - 24) / 8)) : [], n = Math.max(1, sm.length); ctx.font = '22px "Lilita One", sans-serif'; const bw = Math.min(W - 6, Math.max(ctx.measureText(b.big).width, ...sm.map(l => l.length * 8), 0) + 30), up = p && (G.mode === 'dash' ? G.phase === 'aim' && DASH.on && DASH.racers[G.cur].powFx : moodFrame(p) >= 0) ? 56 : 0; // leave room for the golfer's reaction
    plate(W / 2 - bw / 2, 106 - up, bw, b.small ? 38 + n * 12 : 34); chunk(b.big, W / 2, 110 - up, 22, b.col || '#ffd23f'); sm.forEach((l, i) => txt(l, W / 2, 140 - up + i * 12, 8, '#fff', 'center')); ctx.globalAlpha = 1; }
  if (G.phase === 'flyover') drawFlyoverLabels();
  if (p && G.mode !== 'dash' && !G.calib && !advIs('kill') && ['aim', 'power', 'return'].includes(G.phase) && shotKind(p) === 'putt') try { drawGreenRead(p); } catch (e) { console.warn(e); }
}
function drawHUDBannerOnly() { const b = G.banner, a = clamp(b.t / .2, 0, 1) * clamp((b.life - b.t) / .3, 0, 1); ctx.globalAlpha = a; ctx.font = '16px "Press Start 2P", monospace'; const bw = Math.max(ctx.measureText(b.big).width, b.small ? b.small.length * 8 : 0) + 28;
  plate(W / 2 - bw / 2, 56, bw, b.small ? 46 : 32); txt(b.big, W / 2, 64, 16, b.col || '#ffd23f', 'center'); if (b.small) txt(b.small, W / 2, 86, 8, '#fff', 'center'); ctx.globalAlpha = 1; }
const CLUB_NAMES = { DR: 'DRIVER', HY: 'HYBRID', '7I': '7 IRON', WG: 'WEDGE', PT: 'PUTTER' };
let hudCache = {};
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } }
function setHtml(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const el = document.getElementById(id); if (el) el.innerHTML = v; } }
function updateHud() { // live UI over the course: hole UL, yardage + wind UR, golfer + club LL
  const el = $('#hud'), p = curP(), show = $('#game').classList.contains('on') && !BL.on && COURSE && G.phase !== 'flyover' && G.phase !== 'idle' && !!p;
  if (el.hidden === show) el.hidden = !show; if (!show) return;
  const AH = advHud(p), HT = (id, v) => setTxt(id, AH && AH[id] != null ? AH[id] : v); { const e = $('#hAdv'), t = AH && AH.line || ''; if (hudCache.hAdv !== t) { hudCache.hAdv = t; e.innerHTML = t; e.hidden = !t; const ul = $('#hud .ul'); void ul; } }
  const h = hole(), w = wind(), kind = shotKind(p), putt = kind === 'putt', d = pinDistP(p), fr = frontDist(p, Math.atan2(h.pin[0] - p.x, h.pin[1] - p.y), d);
  HT('hName', G.ring ? 'RING SHOT' : h.name); HT('hSub', (G.po ? 'SUDDEN DEATH ' + G.po.round + ' · ' : '') + 'HOLE ' + h.n + ' / PAR ' + h.par + (G.ring ? ' · RINGS ' + G.ring.rings.filter(r => r.passed).length + '/' + G.ring.rings.length : G.practice ? ' · PRACTICE' : ''));
  HT('hHole', 'Hole ' + h.n); HT('hPar', 'Par ' + h.par); HT('hStr', String(p.strokes)); HT('hMph', String(w.mph)); { const a2 = document.getElementById('hArrow2'); if (a2) a2.style.transform = `rotate(${Math.round((w.dir - cam.yaw) * 180 / Math.PI)}deg)`; document.body.classList.toggle('cputurn', !p.human || !!G.auto); } HT('hSub2', titleCase(h.name) + (G.ring ? ' · Rings ' + G.ring.rings.filter(r => r.passed).length + '/' + G.ring.rings.length : G.practice ? ' · Practice' : G.po ? ' · Sudden death' : ''));
  HT('hWx', liveLine()); const fly = (G.phase === 'flight' || G.phase === 'result') && G.shotKind !== 'putt' && !G.relief && ball.mode !== 'cup'; HT('hYd', fmtDist(fly ? Math.hypot(h.pin[0] - ball.x, h.pin[1] - ball.y) : d, putt)); setHtml('hWind', `WIND ${w.mph} MPH <i id="hArrow" aria-hidden="true"></i>`);
  const ar = document.getElementById('hArrow'); if (ar) ar.style.transform = `rotate(${Math.round(((w.dir - cam.yaw) * 180 / Math.PI) - 90)}deg)`;
  HT('hFront', fly && G.shotKind === 'full' ? 'SHOT ' + Math.round(toYd(Math.hypot(ball.x - (p.prevX || 0), ball.y - (p.prevY || 0)))) + ' YD' : fr != null ? 'FRONT ' + Math.round(toYd(fr)) + ' YD' : putt ? 'ON THE GREEN' : '');
  const tag = G.ring ? 'RING' : G.practice ? 'PRACTICE' : tagOf(p);
  setHtml('hPlayer', `${esc(p.name.toUpperCase())}<span class="tag ${p.human ? 'hum' : 'cpu'}">${tag}</span>${isPressure(p) && ['handoff', 'aim', 'power', 'return'].includes(G.phase) ? '<span class="tag pr">PRESSURE</span>' : ''}`);
  const c = CLUBS[p.club]; HT('hClub', (CLUB_NAMES[c.id] || c.name) + (putt ? '' : kind === 'chip' ? ' · CHIP' : '') + (p.low && !putt ? ' · LOW' : ''));
  let info = 'LIE ' + lieName(p.lie); if (!putt && ['aim', 'power', 'return'].includes(G.phase)) { const e = estimate(); info += ` · CARRY ${Math.round(toYd(e.carry))} · ROLL ${Math.round(toYd(e.roll))}${e.banked ? ' · BANK' : ''}`; } else if (putt) info += ' · MAX ' + Math.round(toFt(G.puttMax)) + ' FT';
  HT('hInfo', info);
  { const sp = p.g.special, st = p.specialUsed ? 'USED' : p.armed ? 'ARMED' : specialBlock(p) ? '—' : 'READY'; setHtml('hSp', sp ? `<i style="color:${SPECIAL[sp.id].col}">★</i> ${esc(sp.name.toUpperCase())} <em class="s-${st === '—' ? 'na' : st.toLowerCase()}">${st}</em>` : ''); }
}
function pinFar() { const pin = hole().pin, q = projG(pin[0], pin[1]); return !q || q.y < 0 || q.x < 0 || q.x > W || FLAG_M * q.s < 14; }
function drawMinimap(p, big) { // overhead preview of the whole hole (bigger when the pin is too far to read from here)
  const C = COURSE, M = big ? C.mmBig : { mm: C.mm, mw: C.mmW, mh: C.mmH }, mw = M.mw, mh = M.mh, port_ = isPort(), mx = port_ ? W - 6 - mw : W - 62 - mw, my = big && port_ ? 6 : port_ ? 56 : 6; plate(mx - 2, my - 2, mw + 4, mh + 4); ctx.drawImage(M.mm, mx, my);
  if (big) { txt('HOLE MAP', mx + mw / 2, my + mh - 10, 8, '#ffd23f', 'center'); }
  const sc = mw / C.mb.w, mp = (x, y) => [mx + (x - C.mb.x0) * sc, my + mh - (y - C.mb.y0) * sc], h = hole();
  const pn = mp(h.pin[0], h.pin[1]); ctx.fillStyle = '#ff3a1a'; ctx.fillRect(Math.round(pn[0]), Math.round(pn[1]) - 3, 2, 4);
  G.players.forEach((q, i) => { if (q.holed) return; const m = mp(q.x, q.y); ctx.fillStyle = i === G.cur ? '#fff' : q.human ? '#ffd23f' : '#6aa8ff'; ctx.fillRect(Math.round(m[0]) - 1, Math.round(m[1]) - 1, 2, 2); });
  if (['aim', 'power', 'return'].includes(G.phase) && shotKind(p) !== 'putt') { const e = estimate(), a = mp(p.x, p.y), b = mp(e.land[0], e.land[1]), c = mp(e.rest[0], e.rest[1]);
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.strokeStyle = '#ffe680'; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.fillStyle = '#ff6a1a'; ctx.fillRect(Math.round(b[0]) - 1, Math.round(b[1]) - 1, 3, 3); }
}

/* ---------- three-press meter ---------- */
const A0 = .14, EW = .3;
const M = { t: 0, u: A0, P: 0, e: 0, swingT: 0, launched: false, shot: null, speedVar: 0, wob: 0 };
const meterSpec = kind => kind === 'full' ? { w: 220, up: 1.0, back: 1.35 } : armed(curP(), 'clutch-mode') && kind === 'putt' ? { w: 180, up: 2.5, back: .7 } : { w: 150, up: 1.4, back: .95 };

/* ---------- swing power: drawn on the timing strip in the Aura Clash style (see tbarFx) ---------- */
const POW = { on: false };
function powSync() { }
/* The timing strip is a page element (#tbar) laid over the canvas band; drawMeter just says which golfer it is for this frame. */
const TB = { want: null, key: '' };
function drawMeter(p) { TB.want = p; }
/* power levels on the strip: LV.1 at a third, LV.2 at two thirds, LV.3 MAX near full. Flames lick the fill, embers rise, lightning crackles at LV.2+. */
const TBX = { lv: 0, parts: [], bolts: [], t: 0, lastBolt: 0 };
function tbarFx(el, kind, going) {
  const P = going ? clamp(M.P || 0, 0, 1) : 0, lv = kind === 'putt' || !going ? 0 : P >= .97 ? 3 : P >= .66 ? 2 : P >= .33 ? 1 : 0, lvEl = el.querySelector('.tb-lv');
  if (lv !== TBX.lv) { if (lv > TBX.lv && G.phase === 'power') { Snd.play(['', 'aLv1', 'aLv2', 'aLv3'][lv]); lvEl.classList.add('pop'); setTimeout(() => lvEl.classList.remove('pop'), 160); if (lv === 3) { shake(2); try { const S = SK(), b = el.querySelector('.tb-pill').getBoundingClientRect(); if (S) { S.burst(b.left + b.width / 2, b.top + 8, { r: 46 }); skWord(S, 'MAX!', b.right + 46, b.top + 4, { size: 46, rot: -.12, life: .8 }); } } catch (e) { } } }
    TBX.lv = lv; el.classList.toggle('l1', lv === 1); el.classList.toggle('l2', lv === 2); el.classList.toggle('l3', lv === 3); lvEl.textContent = lv === 3 ? 'LV.3 MAX!' : 'LV.' + lv; }
  lvEl.style.display = kind === 'putt' ? 'none' : '';
  const cv = el.querySelector('.tb-fx'); if (!cv || settings.reduce) return; const pill = el.querySelector('.tb-pill'), pw = pill.offsetWidth, ph = pill.offsetHeight, K = 3, cw = Math.ceil((pw + 80) / K), chh = Math.ceil((ph + 70) / K);
  if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; cv.style.height = chh * K + 'px'; }
  const x = cv.getContext('2d'); x.clearRect(0, 0, cw, chh); TBX.t += 1 / 60; const base = chh - Math.ceil((ph + 6) / K) + 2, x0 = Math.round((40 + pw * A0) / K), x1 = Math.round((40 + pw * (A0 + (1 - A0) * P)) / K);
  if (lv > 0 && x1 > x0 && G.phase !== 'return') { // flames (out of the way while you time the stop): chunky pixel tongues along the top of the fill, taller with each level
    const hMax = [0, 5, 9, 14][lv];
    for (let i = x0; i < x1; i++) { const n = Math.sin(i * .9 + TBX.t * 14) * .5 + Math.sin(i * .37 - TBX.t * 9) * .5, h = Math.max(1, Math.round(hMax * (.55 + .45 * n) * Math.min(1, (x1 - i) / 4 + .3)));
      for (let k = 0; k < h; k++) { const f = k / h; x.fillStyle = f < .3 ? '#e8194a' : f < .6 ? '#ff6a1a' : f < .85 ? '#ffb04a' : '#fff3a0'; x.fillRect(i, base - k, 1, 1); } }
    if (Math.random() < .35 * lv) TBX.parts.push({ x: x0 + Math.random() * (x1 - x0), y: base - 2, vy: -(10 + Math.random() * 18), life: .6 + Math.random() * .4, t: 0, c: Math.random() < .3 ? '#7ae8ff' : '#ffe680' });
    if (lv >= 2 && TBX.t - TBX.lastBolt > (lv === 3 ? .12 : .35) + Math.random() * .2) { TBX.lastBolt = TBX.t; const pts = [], bx = x0 + Math.random() * (x1 - x0); let yy = base - hMax - 2 - Math.random() * 6, xx = bx; for (let k = 0; k < 5; k++) { pts.push([xx, yy]); xx += (Math.random() - .5) * 10; yy += 3 + Math.random() * 3; } TBX.bolts.push({ pts, t: 0 }); } }
  TBX.parts = TBX.parts.filter(q => (q.t += 1 / 60) < q.life); for (const q of TBX.parts) { q.y += q.vy / 60; x.fillStyle = q.c; x.fillRect(Math.round(q.x + Math.sin(q.t * 9) * 1.5), Math.round(q.y), 1, q.t < .2 ? 2 : 1); }
  TBX.bolts = TBX.bolts.filter(b => (b.t += 1 / 60) < .12); for (const b of TBX.bolts) { x.strokeStyle = '#17121f'; x.lineWidth = 3; x.beginPath(); b.pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); x.strokeStyle = b.t < .05 ? '#ffffff' : '#7ae8ff'; x.lineWidth = 1; x.stroke(); }
}
function tbarSync() {
  const el = $('#tbar'), p = TB.want; TB.want = null; if (!el) return; const show = !!p && $('#game').classList.contains('on') && !BL.on;
  el.classList.toggle('on', show); $('#tlab').hidden = !show; if (!show) return;
  const kind = shotKind(p), sp = meterSpec(kind), w = sp.w, x = Math.round(W / 2 - w / 2), y = PH - 32, zw = zoneW(p, kind) * EW, u = parseFloat($('#stage').style.getPropertyValue('--u')) || 1;
  const pc = v => (clamp(v, 0, 1) * 100).toFixed(2) + '%', fs = Math.max(11, Math.round(7.5 * u)), h = isPort() ? Math.max(28, Math.round(19 * u)) : Math.max(18, Math.round(12 * u));
  // stands upright: power climbs. The element is laid out lying down (left = empty, right = full) and turned by CSS, flames toward the golfer.
  const hl = $('#hud .ll'), top0 = isPort() ? hl.offsetTop + hl.offsetHeight + 34 : Math.round(PH * .16 * u), bot = Math.round((OY + PH - (isPort() ? 34 : 30)) * u), len = Math.max(120, Math.min(Math.round(w * u), bot - top0 - 10)), bx = isPort() ? 16 : Math.round((W / 2 - 150) * u); void x; void y;
  el.style.left = bx + h + 6 + 'px'; el.style.top = bot + 'px'; el.style.width = len + 'px'; const tl = $('#tlab'); tl.style.top = Math.round((OY + PH - 20) * u) + 'px'; tl.style.fontSize = fs + 'px';
  el.style.setProperty('--h', h + 'px'); el.style.setProperty('--fs', fs + 'px'); el.style.setProperty('--a0', pc(A0));
  const q = s => el.querySelector(s), fill = q('.tb-fill'), Y = q('.tb-y'), Gz = q('.tb-g'), t = q('.tb-t'), n = q('.tb-n');
  Y.style.left = pc(A0 - zw * 2.2); Y.style.width = pc(zw * 4.4); Gz.style.left = pc(A0 - zw); Gz.style.width = pc(zw * 2);
  const going = G.phase === 'power' || G.phase === 'return' || G.phase === 'swing';
  fill.style.width = going ? pc((1 - A0) * M.P) : '0%'; tbarFx(el, kind, going);
  t.style.left = pc(A0 + clamp(G.tgt / carryMax(p), 0, 1) * (1 - A0));
  el.classList.toggle('go', G.phase !== 'aim'); n.style.left = pc(M.u); const back = G.phase === 'return'; el.classList.toggle('back', back); n.classList.toggle('hit', back && Math.abs(M.u - A0) <= zw);
  el.classList.toggle('pres', isPressure(p) && going);
  const lab = { aim: p.human ? (kind === 'putt' ? 'Start the putt' : kind === 'chip' ? 'Start the chip' : 'Start the swing') : p.tag === 'ONLINE' ? p.name + ' is up' : 'CPU reading it', power: 'Lock the power', return: 'Stop in the blue!', swing: '' }[G.phase] || '';
  const club = kind === 'putt' ? 'PUTT' : kind === 'chip' ? 'CHIP' : CLUBS[p.club].id; if (TB.key !== lab + club) { TB.key = lab + club; $('#tlab').textContent = lab; q('.tb-club').textContent = club; }
}
function press() {
  if (G.mode === 'dash' && (G.phase === 'dash' || G.phase === 'dwait' || G.phase === 'ddone')) { if (G.phase === 'dash') dashPress(); return; }
  if (G.phase !== 'flyover' && SQ[0] && curP() && curP().human) SQ[0].s.v -= 9; // keys and pads squash the Swing button too
  if (G.phase === 'flyover') { endFlyover(); return; }
  const p = curP(); if (!p) return;
  if (G.phase === 'aim') { G.phase = 'power'; M.t = 0; M.u = A0; M.P = 0; M.retimed = false; Snd.play('start'); }
  else if (G.phase === 'power') { lockPower(); }
  else if (G.phase === 'return') { if (armed(p, 'tilt-meter') && !M.retimed) { M.retimed = true; M.u = A0 + M.P * (1 - A0); M.t = 0; Snd.play('lock'); banner('TILT METER', 'POWER LOCKED. TIME IT AGAIN', 1.1, SPECIAL['tilt-meter'].col); shake(1.5); return; } M.e = clamp((M.u - A0) / EW, -1, 1); fire(); }
}
function lockPower() { G.phase = 'return'; M.t = 0; Snd.play('lock'); }
function fire() { const p = curP(), kind = shotKind(p); G.phase = 'swing'; M.swingT = 0; M.launched = false; M.animT = kind === 'full' ? 330 : 0; M.cue = kind === 'full' ? (REAR_META ? REAR_META.impactTimeMs : 420) : SHORT_CUE; M.shot = G.net ? netFire(p, kind) : resolveShot(p, kind, M.P, M.e, G.aim, false); if (kind !== 'putt') Snd.play('whoosh'); }
function updateMeter(dt) {
  const p = curP(); if (!p) return; const sp = meterSpec(shotKind(p)), pres = isPressure(p);
  const clutch = armed(p, 'clutch-mode'), vary = pres && !clutch ? (10 - p.g.nerves) * .07 : 0, wob = shotKind(p) === 'putt' && !clutch ? (10 - p.g.putting) * .004 : 0;
  if (G.phase === 'power') { M.t += dt; const f = 1 + vary * Math.sin(M.t * 8.3); M.u = Math.min(1, M.u + dt * (1 - A0) / sp.up * f); M.P = (M.u - A0) / (1 - A0); if (M.u >= 1) lockPower(); }
  else if (G.phase === 'return') { M.t += dt; const f = 1 + vary * Math.sin(M.t * 11 + 1.3); M.u -= dt * (1 - A0) / sp.up * sp.back * f; M.u += wob * Math.sin(M.t * 21) * dt * 8;
    if (M.u < A0 - EW * .95) { M.e = -.95; fire(); } }
  else if (G.phase === 'swing') { M.swingT += dt; M.animT += dt * 1000; if (M.animT >= M.cue && !M.launched) { M.launchAnimT = M.animT; launch(M.shot); } } // ball leaves at the sheet's impact cue
}

/* ---------- shots ---------- */
const ball = newBall(0, 0);
let shotId = 0, settledId = -1;
function launch(shot) {
  const p = curP(); p.prevX = p.x; p.prevY = p.y; p.prevLie = p.lie; if ([T.SAND, T.ROUGH, T.WASH, T.HARD].includes(p.lie) || p.penNow) p.scr = true; G.shotFrom = pinDistP(p); G.shotKind = shotKind(p); G.shotClub = p.club; G.shotTee = !p.teed; p.strokes++; p.teed = true; shotId++; G.shotCount = (G.shotCount || 0) + 1;
  Object.assign(ball, newBall(p.x, p.y)); ball.trail = []; launchBall(ball, shot, wind());
  G.shotYaw = shot.yaw; G.follow = !settings.reduce && !shot.putt && shot.carry > yd(60); G.flightT = 0; G.landed = false; G.shotTag = shot.tag;
  ball.putt = !!shot.putt; Snd.play(shot.putt ? 'putt' : 'hit'); impactFx(p, shot);
  if (G.mode === 'dash' && DASH.on) { const r = DASH.racers[G.cur]; if (r) { dashOnLaunch(r, ball); r.lastStand = { x: p.prevX, y: p.prevY }; } }
  if (G.shotKind === 'full' && !G.practice) { if (p.hazy > 0) p.hazy--; if (p.focus > 0) p.focus = 0; } // item effects spend on committed full swings; putts and practice don't count
  G.shotSpecial = null; G.spTrail = null; if (shot.special) { p.specialUsed = true; p.armed = false; G.shotSpecial = shot.special; specialFx(p, shot); if (!G.auto) revealCard(p.name, ((p.g.special && p.g.special.name) || 'SPECIAL').toUpperCase(), SPECIAL[shot.special].col, { dur: 2.1 }); } // charge spent at launch; saved with this shot's result in finishShot
  if (shot.tag && shot.tag !== 'PURE') banner(shot.tag + '!', null, .9, '#ff8a5a');
  if (!p.human || G.auto) G.cpuSpin = G.cpu && G.cpu.spin && !ball.spin ? { dir: G.cpu.spin, at: shot.T * (.35 + Math.random() * .3) } : null;
  G.phase = 'flight'; M.launched = true; G.relief = null; G.acc = 0;
}
function ballEvent(e) {
  landFx(e, ball);
  if (e === 'cactus') { Snd.play('cactus'); shake(2); banner('CACTUS!', 'THAT ONE STINGS', 1.2, '#7dff6a'); }
  else if (e === 'tree') { Snd.play('leaf'); banner('BRANCHES!', 'KNOCKED DOWN', 1.1, '#b4e07a'); }
  else if (e === 'splash') { Snd.play('splash'); shake(1.5); }
  else if (e === 'wall') { Snd.play('clack'); shake(2); banner('OFF THE WALL!', null, 1.1, '#e8dcc0'); burst(ball.x, ball.y, ball.z, 10, ['#e8dcc0', '#a89c88'], 3, 2, .08, .5); }
  else if (e === 'fence') { Snd.play('clack'); banner('OFF THE FENCE', null, 1, '#e8c890'); }
  else if (e === 'hedge') { Snd.play('leaf'); banner('IN THE HEDGE', null, 1, '#b4e07a'); burst(ball.x, ball.y, ball.z, 10, ['#5f9238', '#8fc04a'], 2, 2, .08, .6); }
  else if (e === 'mesa') { Snd.play('clack'); shake(3); banner('OFF THE ROCKS', null, 1.1, '#ff8a3d'); }
  else if (e === 'bank') { Snd.play('path'); shake(2.5); banner('CART PATH KICK!', null, 1.1, '#c9d6ff'); }
  else if (e === 'path') { Snd.play('path'); shake(1.5); }
  else if (e === 'lucky') { Snd.play('spKick'); shake(3); callout('LUCKY KICK!', SPECIAL['lucky-kick'].col); fx('foam', ball.x, ball.y, gz(ball.x, ball.y) + .6, { scale: .55 }); burst(ball.x, ball.y, gz(ball.x, ball.y), 22, ['#ffd23f', '#fff6c8', '#ffffff'], 4, 6, .1, .8); }
  else if (e === 'lip') { Snd.play('rattle'); banner('LIP OUT!', null, 1.1, '#ff8a5a'); }
  else if (e === 'backspin' && ball.sp === 'picture-perfect') { Snd.play('spCheck'); callout('CHECK!', SPECIAL['picture-perfect'].col); fx('sparkle', ball.x, ball.y, gz(ball.x, ball.y) + .3, { add: true, life: .8 }); }
  else if (e === 'backspin' || e === 'topspin') Snd.play('whoosh');
  else Snd.play(e);
}
function settle() {
  if (settledId === shotId) return; settledId = shotId; // a shot resolves exactly once
  if (advIs('kill')) { killSettle(); finishShot(); return; }
  if (G.net) netRest();
  const p = curP(), b = ball, h = hole(); p.x = b.x; p.y = b.y;
  G.lastPen = false; if (b.mode === 'cup') { p.holed = true; p.lie = T.GREEN; cupFx(p, p.strokes < hole().par); if (G.shotKind === 'putt' && G.shotFrom > yd(5)) callout('WHAT A PUTT!', '#7dff6a'); else if (G.shotKind !== 'putt') callout(p.strokes === 1 ? 'ACE!!' : 'IN THE HOLE!', '#7dff6a'); scoreBanner(p); finishShot(); return; }
  const t = typeAt(p.x, p.y);
  if (t === T.OB) { p.strokes++; p.penNow++; G.relief = { x: p.prevX, y: p.prevY, label: 'REPLAY' }; p.x = p.prevX; p.y = p.prevY; p.lie = p.prevLie; if (p.lie === T.TEE) p.teed = false;
    G.lastPen = true; Snd.play('bad'); banner('OUT OF BOUNDS', '+1 STROKE. REPLAY FROM LAST SPOT', 2.2, '#ff6a5a'); }
  else if (PENALTY(t)) { p.strokes++; p.penNow++; const r = reliefSpot(COURSE, p.x, p.y); G.relief = { x: r[0], y: r[1], label: 'DROP', fromX: p.x, fromY: p.y }; try { skPenalty(p.x, p.y); } catch (e) { } p.x = r[0]; p.y = r[1];
    G.lastPen = true; Snd.play('bad'); banner(t === T.WATER ? 'SPLASH!' : t === T.ROCK ? 'RED ROCK' : t === T.LOT ? 'IN THE BACK LOT' : hole().world ? hole().env.out : hole().vista ? 'SOMEBODY\'S YARD' : 'DESERT', '+1 PENALTY. DROP AT THE MARKER', 2.2, '#ff8a3d'); }
  else { const msg = { [T.GREEN]: ['ON THE GREEN', '#7dff6a'], [T.SAND]: ['BUNKER', '#ffe9a0'], [T.WASH]: [hole().vista ? 'WASTE AREA' : 'WASTE AREA', '#ffcf8a'], [T.PATH]: ['CART PATH ONLY!', '#c9d6ff'], [T.FAIR]: ['FAIRWAY', '#7dff6a'], [T.ROUGH]: ['ROUGH', '#b4e07a'], [T.FRINGE]: ['FRINGE', '#b4e07a'], [T.HARD]: ['HARDPAN', '#ffcf8a'], [T.TEE]: ['STILL ON THE TEE', '#ff8a5a'] }[t];
    if (msg && !(G.banner && G.banner.t < .6)) banner(msg[0], fmtDist(pinDistP(p)) + ' TO PIN', 1.3, msg[1]); }
  p.lie = typeAt(p.x, p.y); if (p.lie === T.OB || PENALTY(p.lie)) p.lie = T.ROUGH;
  if (!p.holed && pinDistP(p) < yd(.34) && p.strokes < PICKUP) { p.strokes++; p.holed = true; p.x = h.pin[0]; p.y = h.pin[1]; Snd.play('cup'); cupFx(p, p.strokes < h.par); scoreBanner(p, 'TAP-IN'); }
  if (!p.holed && p.strokes >= PICKUP) { p.strokes = PICKUP; p.holed = true; banner('PICKED UP', p.name.toUpperCase() + ' RECORDS ' + PICKUP, 2, '#ff6a5a'); }
  if (p.strokes > PICKUP) p.strokes = PICKUP;
  finishShot();
}
function finishShot() { if (G.mode === 'adv') advAfter(); if (G.net) netSettled(); try { if (!advIs('kill')) reactToShot(curP()); } catch (e) { console.warn(e); } if (G.debug.onSettle) G.debug.onSettle(curP()); saveTournament(); }
function scoreName(s, par) { const d = s - par; if (s === 1) return 'ACE!!'; return { '-3': 'ALBATROSS!', '-2': 'EAGLE!', '-1': 'BIRDIE!', 0: 'PAR', 1: 'BOGEY', 2: 'DOUBLE BOGEY', 3: 'TRIPLE BOGEY' }[d] || '+' + d; }
function scoreBanner(p, pre) { if (advBanner(p, pre)) return; const par = hole().par, d = p.strokes - par; if (!pre) Snd.play('cup'); setTimeout(() => { if (d < 0) { Snd.play('hapScore'); setTimeout(() => Snd.play('clap'), 250); } else Snd.play(d === 0 ? 'par' : 'bad'); if (d >= 2) Snd.play('groan'); }, 350);
  banner(scoreName(p.strokes, par), (pre ? pre + ' · ' : '') + p.name.toUpperCase() + ' CARDS ' + p.strokes, 2.2, d < 0 ? '#7dff6a' : d === 0 ? '#ffd23f' : '#ff8a5a'); if (d < 0 && !G.auto) revealCard(p.name, scoreName(p.strokes, par).replace(/!+$/, ''), '#7dff6a', { dur: 2.3 }); }
function banner(big, small, life = 1.4, col) { G.banner = { big, small, life, t: 0, col }; }

/* ---------- turns ---------- */
function defaultSetup(p) { if (advIs('kill')) { killSetup(p); return; }
  const h = hole(), atTee = !p.teed && p.lie === T.TEE, aimPt = atTee ? h.teeAim : h.pin;
  G.aim = Math.atan2(aimPt[0] - p.x, aimPt[1] - p.y); const d = Math.hypot(aimPt[0] - p.x, aimPt[1] - p.y); p.low = false;
  if (p.lie === T.GREEN || (p.lie === T.FRINGE && pinDistP(p) < yd(14))) { p.club = PT; G.puttMax = puttMaxFor(pinDistP(p)); G.tgt = pinDistP(p); }
  else { let c = WG; for (let i = WG; i >= 0; i--) { if (atTee && i === 0 && h.par > 3) { c = 0; break; } const m = CLUBS[i].carry * powerMult(p.g) * lieCarry(p.g, p.lie); if (m >= d - (i === WG ? 0 : yd(4))) { c = i; break; } c = i; }
    if (p.lie !== T.TEE && p.lie !== T.FAIR && p.lie !== T.HARD && c === 0) c = 1;
    if (p.bag) { const L = p.bag.filter(q => q !== PT && (q || [T.TEE, T.FAIR, T.HARD].includes(p.lie))).reverse(); c = L.find(q => CLUBS[q].carry * powerMult(p.g) * lieCarry(p.g, p.lie) >= d - yd(4)); if (c === undefined) c = L[L.length - 1]; }
    p.club = c; G.tgt = Math.min(d, carryMax(p)); }
  if (G.ring && p.club !== PT) { const r = G.ring.rings.find(q => !q.passed); if (r) { const dr = Math.hypot(r.x - p.x, r.y - p.y), dir = Math.atan2(r.x - p.x, r.y - p.y);
    if (dr > yd(8) && Math.abs(angDiff(dir - r.yaw)) < 1.2) { p.club = r.club; G.aim = dir; G.tgt = clamp(dr / r.fr, yd(5), carryMax(p)); } } }
  EST = null;
}
const turnTo = p => { if (!advIs('kill')) return fmtDist(pinDistP(p), shotKind(p) === 'putt') + ' TO PIN'; const q = killTarget(G.cur); return (G.adv.h.st[G.cur].stage === 2 ? 'POISON. GO GET ' : 'HIT THE ') + q.t; };
function nextTurn() {
  if (G.mode === 'dash') { dashAfterShot(); return; } if (G.net && netSkip()) return;
  if (G.practice) { const p = G.players[0]; if (p.holed) { practiceReset(); return; } G.cur = 0; }
  else if (G.mode === 'adv') { const i = advNext(); if (i == null) return; G.cur = i; }
  else { const left = G.order.filter(i => !G.players[i].holed); if (!left.length) { holeComplete(); return; }
    const unteed = left.filter(i => !G.players[i].teed); G.cur = unteed.length ? unteed[0] : left.slice().sort((a, b) => pinDistP(G.players[b]) - pinDistP(G.players[a]))[0]; }
  const p = curP(); G.players.forEach(q => { q.armed = false; q.feet = null; }); defaultSetup(p); frameFor(p); aimCamTarget(); Object.assign(ball, newBall(p.x, p.y));
  M.P = 0; M.u = A0; M.launched = false; G.relief = null; G.cpu = null; syncControls();
  const humans = G.players.filter(q => q.human).length;
  if (p.human && G.auto && !(G.net && netWaits(p))) G.cpu = planCPU(p);
  if (p.human && humans > 1 && !G.practice) { G.phase = 'handoff'; showHandoff(p); }
  else { G.phase = 'aim'; if (G.net && netWaits(p)) { banner(p.name.toUpperCase(), p.tag + ' · ' + turnTo(p), 1.1, '#6aa8ff'); netFeed(); } else if (!p.human) { G.cpu = planCPU(p); banner(p.name.toUpperCase(), 'CPU · ' + turnTo(p), 1.1, '#6aa8ff'); }
    else { banner(p.name.toUpperCase(), 'YOUR SHOT · ' + turnTo(p), 1.2, '#ffd23f'); if (G.net) netMyTurn(); pabloCheck(p); } }
  if (G.pendingReact && G.phase === 'aim') { G.react = G.pendingReact; G.pendingReact = null; }
}
function showHandoff(p) {
  const sp = SPR[p.name]; $('#handImg').src = sp.src; $('#handImg').width = 107; $('#handImg').height = 160;
  $('#handH').textContent = 'Hand it to ' + p.name; $('#handTxt').textContent = `Player ${p.num} · ${hole().name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}${G.po ? ' (sudden death)' : ''} · shot ${p.strokes + 1} · ${fmtDist(pinDistP(p), p.lie === T.GREEN)} to the pin from the ${lieName(p.lie).toLowerCase()}${isPressure(p) ? ' · pressure shot' : ''}.${advIs('kill') ? ' ' + turnTo(p).charAt(0) + turnTo(p).slice(1).toLowerCase() + '.' : p.g.special ? ' Special ' + p.g.special.name + (p.specialUsed ? ' used.' : ' ready.') : ''}`;
  $('#ovHand').classList.add('on'); if (G.auto) setTimeout(handReady, 30); else setTimeout(() => $('#handGo').focus(), 50);
}
function handReady() { if (G.phase !== 'handoff') return; $('#ovHand').classList.remove('on'); G.phase = 'aim'; Snd.play('ui'); syncControls(); const p = curP(); if (p) pabloCheck(p); if (G.pendingReact) { G.react = G.pendingReact; G.pendingReact = null; } }

/* CPU: same clubs, stats, hazards and stroke rules; samples shots with its own error model */
function expStrokes(x, y, t, C) {
  const pin = C.hole.pin, d = Math.hypot(pin[0] - x, pin[1] - y) / U; // expectation table in yards
  if (t === T.GREEN) return d < .34 ? 1 : 1 + clamp(.15 + d * .06, 0, 1.4);
  let e = d <= 30 ? 2.3 + d * .004 : d <= 100 ? 2.42 + (d - 30) * .0045 : d <= 250 ? 2.74 + (d - 100) * .0055 : 3.56 + (d - 250) * .0045;
  e += { [T.SAND]: .35, [T.ROUGH]: .22, [T.WASH]: .25, [T.HARD]: .1, [T.PATH]: .08, [T.FRINGE]: -.08 }[t] || 0; return e;
}
function cpuErr(p, kind) { const r = zoneRating(p, kind), pres = isPressure(p) ? (10 - p.g.nerves) * .012 : 0; return { sdP: .025 + (10 - r) * .008 + pres * .5, sdE: .03 + (10 - r) * .018 + pres }; }
function simOutcome(p, kind, P, e, yaw, spin = 0) {
  const shot = resolveShot(p, kind, P, e, yaw, false), b = newBall(p.x, p.y); if (spin) { shot.spin = spin; shot.spinPow = spinPower(p); } launchBall(b, shot, kind === 'putt' ? null : wind()); runBall(b, COURSE, 1 / 60);
  if (b.mode === 'cup') return 0; const t = typeAt(b.x, b.y);
  if (t === T.OB) return 1 + expStrokes(p.x, p.y, p.lie, COURSE);
  if (PENALTY(t)) return 1.25 + expStrokes(b.x, b.y, T.ROUGH, COURSE);
  return expStrokes(b.x, b.y, t, COURSE);
}
function cpuSpecialWant(p, stage, plan) { // simple per-golfer judgement on when to spend the one charge
  if (p.specialUsed || !spId(p)) return false; const id = spId(p), h = hole(), d0 = toYd(pinDistP(p)), last = G.holeIdx === cupLast() || !!G.po, kind = shotKind(p);
  if (stage === 'pre') { const tee = !p.teed && p.lie === T.TEE;
    if (id === 'sand-wizard') return p.lie === T.SAND;
    if (id === 'heavy-roller') return tee && h.par >= 4 && (last || h.par === 4 && Math.random() < .5);
    if (id === 'steady-line') return kind !== 'putt' && wind().mph >= 7 && (d0 > 60 || last);
    if (id === 'night-drive') return tee && p.club === 0 && h.par >= 4 && (last || h.par === 5 || Math.random() < .4);
    if (id === 'ace-chase') return tee && h.par === 3 && (last || Math.random() < .8);
    if (id === 'send-it') return kind === 'full' && (tee ? h.par === 5 : d0 > 200 && h.par === 5) && (last || Math.random() < .6);
    if (id === 'tilt-meter') return kind === 'full' && (isPressure(p) || last && !tee && d0 < 190);
    if (id === 'dig-it-out') return p.lie === T.ROUGH && kind === 'full' && d0 > 120 && (last || Math.random() < .6);
    if (id === 'tiger-read') return kind === 'putt' && p.lie === T.GREEN && d0 >= 5 && (last || Math.random() < .5);
    if (id === 'clutch-mode') return kind === 'putt' && d0 >= 2.5 && d0 <= 9 && (last || isPressure(p));
    if (id === 'dialed-in') return kind === 'full' && !tee && d0 > 60 && d0 < 260 && (last || Math.random() < .3);
    return false; }
  if (id === 'shaka-spin') return plan.club >= 2 && plan.club !== PT && d0 < 190 && d0 > 30 && (last || wind().mph >= 9 || Math.random() < .35);
  if (id === 'picture-perfect') return plan.club >= 2 && plan.club !== PT && d0 < 170 && d0 > 30 && (last || Math.random() < .5);
  if (id === 'planned-that') return p.lie === T.ROUGH && plan.club === WG && d0 < 50;
  if (id === 'lucky-kick') return plan.tag === 'bank' || last && !p.teed && plan.club <= 1;
  return false;
}
function planCPU(p) {
  if (p.item && itemsOn() && G.phase === 'aim' && shotKind(p) === 'full' && Math.random() < .6) activateItem(p);
  p.armed = false; if (cpuSpecialWant(p, 'pre') && !specialBlock(p)) p.armed = true; // armed before the sims, so they include its effect
  const plan = planCPU0(p);
  if (armed(p, 'night-drive') && plan.club !== 0) p.armed = false;
  if (!p.armed && cpuSpecialWant(p, 'post', plan) && !specialBlock(p)) { p.armed = true; if (spId(p) === 'picture-perfect') plan.spin = 0; }
  if (p.armed && specialBlock(p)) p.armed = false;
  if (p.armed) { const id = spId(p); if (id === 'tilt-meter' && plan.execE !== undefined) plan.execE *= .45; // a retimed contact
    if (id === 'clutch-mode') plan.execP = plan.P + (plan.execP - plan.P) * .45;
    if (id === 'tiger-read') { plan.execP = plan.P + (plan.execP - plan.P) * .7; plan.execE *= .8; }
    if (id === 'dialed-in') plan.execE *= .8; }
  return plan;
}
function planCPU0(p) { if (advIs('kill')) return killPlan(p);
  const h = hole(), err0 = cpuErr(p, shotKind(p)), plan = { wait: .7 + Math.random() * .5 };
  if (p.club === PT) {
    let best = null, bd = 1e9; const base = G.aim, d0 = pinDistP(p);
    for (let a = -14; a <= 14; a += .7) for (let f = .9; f <= 1.5; f += .05) {
      const P = d0 * f / G.puttMax; if (P > 1) continue; const shot = resolveShot(p, 'putt', P, 0, base + a * DEG, true), b = newBall(p.x, p.y); launchBall(b, shot); runBall(b, COURSE, 1 / 60);
      const sc = b.mode === 'cup' ? -1 + Math.abs(f - 1.12) * .1 : Math.hypot(b.x - h.pin[0], b.y - h.pin[1]); if (sc < bd) { bd = sc; best = { yaw: base + a * DEG, P, tgt: d0 * f }; } }
    Object.assign(plan, best, { club: PT, low: false }); plan.yaw += gauss() * (.5 + (10 - p.g.putting) * .18) * DEG; plan.P *= 1 + gauss() * (.03 + (10 - p.g.putting) * .01);
  } else {
    const d0 = pinDistP(p), atTee = !p.teed && p.lie === T.TEE, aims = [{ x: h.pin[0], y: h.pin[1], tag: 'pin' }].concat(h.aims.filter(a => Math.hypot(h.pin[0] - a.x, h.pin[1] - a.y) < d0 - yd(15) && (a.tag !== 'safe' && a.tag !== 'risky' && a.tag !== 'bank' || atTee)));
    const aggr = clamp(.35 + (p.g.power - 6) * .08 + (Math.random() - .5) * .7, 0, 1), cands = [];
    const blocked = COURSE.col.some(o => o.k === 'tree' && Math.hypot(o.x - p.x, o.y - p.y) < yd(28));
    for (const A of aims) { const d = Math.hypot(A.x - p.x, A.y - p.y), yaw = Math.atan2(A.x - p.x, A.y - p.y);
      for (let c = 0; c <= WG; c++) { if (!clubOK(p, c) || c === 0 && !(p.lie === T.TEE || p.lie === T.FAIR || p.lie === T.HARD)) continue;
        for (const low of blocked ? [false, true] : [false]) { const save = [p.club, p.low]; p.club = c; p.low = low; const tgt = c === WG && d <= CHIP_MAX ? d : d, kind = shotKind(p, c, tgt), max = carryMax(p, c, kind, low);
          const ratio = tgt / max; if ((ratio > 1.08 && A.tag !== 'pin' && A.tag !== 'risky') || ratio < (c === WG || p.bag && c === p.bag.filter(q => q !== PT).pop() ? .05 : .5) || ratio > 1.35) { [p.club, p.low] = save; continue; }
          for (const f of [.86, .94, 1]) { const P = clamp(ratio * f, .03, 1); const er = cpuErr(p, kind); let s = 0, s2 = 0; const N = 4;
            for (let k = 0; k < N; k++) { const v = simOutcome(p, kind, clamp(P + gauss() * er.sdP, .02, 1), clamp(gauss() * er.sdE, -1, 1), yaw); s += v; s2 += v * v; }
            const m = s / N, sd = Math.sqrt(Math.max(0, s2 / N - m * m)); cands.push({ club: c, low, P, yaw, tgt: P * max, score: m + (1 - aggr) * .7 * sd + Math.random() * .05, tag: A.tag }); }
          [p.club, p.low] = save; } } }
    cands.sort((a, b) => a.score - b.score); const best = cands[0] || { club: p.bag ? p.club : 1, low: false, P: 1, yaw: G.aim, tgt: carryMax(p) };
    Object.assign(plan, best);
    { const sv = [p.club, p.low]; p.club = best.club; p.low = best.low; const kind = shotKind(p, best.club, best.tgt), er = cpuErr(p, kind); let bs = 0, bv = 1e9;
      for (const sp of [0, -1, 1]) { let m = 0; for (let k = 0; k < 3; k++) m += simOutcome(p, kind, clamp(best.P + gauss() * er.sdP, .02, 1), clamp(gauss() * er.sdE, -1, 1), best.yaw, sp); m = m / 3 + (sp ? .03 : 0); if (m < bv) { bv = m; bs = sp; } }
      plan.spin = bs; [p.club, p.low] = sv; }
  }
  p.club = plan.club; p.low = plan.low; const kind = shotKind(p, plan.club, plan.tgt), er = cpuErr(p, kind);
  plan.execP = clamp(plan.P + gauss() * er.sdP, .02, 1); plan.execE = clamp(gauss() * er.sdE, -.9, .9);
  return plan;
}
function updateCPU(dt) {
  const c = G.cpu, p = curP(); if (!c || !p || (p.human && !G.auto && !c.net)) return;
  if (G.phase === 'aim') { if (c.club !== undefined) { p.club = c.club; p.low = c.low; if (c.club === PT) G.puttMax = G.puttMax; }
    const d = angDiff(c.yaw - G.aim); G.aim += clamp(d, -dt * 1.6, dt * 1.6); G.tgt = lerp(G.tgt, c.tgt, Math.min(1, dt * 6)); frameFor(p); aimCamTarget(); syncControls();
    if (!c.voiced && c.wait < .5 && Math.abs(d) < .01) { c.voiced = true; G.tgt = c.tgt; EST = null; pabloCheck(p); if (G.react && G.react.name === 'Pablo') c.wait = Math.max(c.wait, 1.6); }
    c.wait -= dt; if (c.wait <= 0 && Math.abs(d) < .002) { G.tgt = c.tgt; press(); } }
  else if (G.phase === 'power' && M.P >= c.execP) { M.P = c.execP; M.u = A0 + c.execP * (1 - A0); lockPower(); }
  else if (G.phase === 'return' && (M.u - A0) / EW <= c.execE) { M.e = c.execE; fire(); }
}

/* ---------- flyover ---------- */
function beginFlyover(short) { if (advIs('kill')) short = true;
  const h = hole(), tee = h.tee, hz = h.hazard, pin = h.pin, y1 = Math.atan2(hz.x - tee[0], hz.y - tee[1]), y2 = Math.atan2(pin[0] - hz.x, pin[1] - hz.y);
  G.flyKeys = [{ x: tee[0] - Math.sin(y1) * yd(30), y: tee[1] - Math.cos(y1) * yd(30), z: yd(55), yaw: y1, pitch: 40 * DEG, f: FOCAL },
    { x: hz.x - Math.sin(y2) * yd(55), y: hz.y - Math.cos(y2) * yd(55), z: yd(42), yaw: y2, pitch: 34 * DEG, f: FOCAL },
    { x: pin[0] - Math.sin(y2) * yd(38), y: pin[1] - Math.cos(y2) * yd(38), z: yd(22), yaw: y2, pitch: 30 * DEG, f: FOCAL }];
  G.flyKeys.forEach(k => k.z += gz(k.x, k.y)); G.fly = short || settings.optFly === false ? 3.2 : 0; G.dioT = -1; G.phase = 'flyover'; G.ride = null; if (!short && settings.optFly !== false && !G.auto && !G.debug.skipFly) wholeOpen(); G.rideFrom = null; Object.assign(cam, G.flyKeys[0]); Object.assign(camT, cam); $('#bSkip').hidden = false;
  if (G.auto || G.debug.skipFly || advIs('kill')) { G.fly = 99; G.dioT = -1; }
}
function updateFlyover(dt) {
  if (G.dioT >= 0) { G.dioT += dt; if (G.dioT > DIO_LEN) G.dioT = -1; return; }
  if (G.ride) { rideStep(dt); return; }
  G.fly += dt; const k = G.flyKeys, seg = 1.7, t = G.fly / seg, last = k.length - 2;
  if (G.fly > seg * (k.length - 1) + 1.2) { endFlyover(); return; }
  const i = Math.min(last, Math.floor(t)), f = smooth(clamp(t - i, 0, 1)), a = k[i], b = k[i + 1];
  cam.f = FOCAL; cam.x = lerp(a.x, b.x, f); cam.y = lerp(a.y, b.y, f); cam.z = lerp(a.z, b.z, f); cam.pitch = lerp(a.pitch, b.pitch, f); cam.yaw = a.yaw + angDiff(b.yaw - a.yaw) * f; Object.assign(camT, cam);
}
function endFlyover() { G.dioT = -1; G.ride = null; if (G.phase !== 'flyover') return; $('#bSkip').hidden = true; G.phase = 'pre'; nextTurn(); if (curP()) aimCamTarget(true); }
function drawFlyoverLabels() {
  const h = hole(), a = clamp(G.fly / .3, 0, 1); wholeLabels(); if (G.ride) return; ctx.globalAlpha = a;
  const hz = projG(h.hazard.x, h.hazard.y); if (hz && hz.y > 0 && hz.y < H) { ctx.font = '8px "Press Start 2P"'; const w = ctx.measureText(h.hazard.name).width + 10; hz.y -= OY; plate(Math.round(hz.x - w / 2), Math.round(hz.y) - 26, w, 14); txt(h.hazard.name, hz.x, hz.y - 23, 8, '#ff8a3d', 'center'); ctx.fillStyle = '#ff8a3d'; ctx.fillRect(Math.round(hz.x), Math.round(hz.y) - 12, 1, 10); }
  const pp = projG(h.pin[0], h.pin[1], 2.8); if (pp && pp.y > 0 && pp.y < H) { pp.y -= OY; plate(Math.round(pp.x) - 16, Math.round(pp.y) - 22, 32, 14); txt('PIN', pp.x, pp.y - 19, 8, '#ffd23f', 'center'); }
  const bl = wrapW(h.blurb.toUpperCase(), Math.floor((W - 20) / 8)), y0 = 196 - (bl.length - 1) * 11; ctx.save(); ctx.translate(0, y0 - 196); plate(W / 2 - Math.min(200, W / 2 - 4), 196, Math.min(400, W - 8), 35 + bl.length * 11); txt((G.po ? 'SUDDEN DEATH · ' : '') + 'HOLE ' + h.n + ' · ' + h.name, W / 2, 202, 8, '#ffd23f', 'center');
  txt('PAR ' + h.par + ' · ' + Math.round(toYd(Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]))) + ' YD · WIND ' + wind().mph + ' MPH', W / 2, 215, 8, '#fff', 'center'); bl.forEach((l, i) => txt(l, W / 2, 228 + i * 11, 8, '#c9d6ff', 'center')); ctx.restore();
  ctx.globalAlpha = 1;
}

/* ---------- DIORAMA: tilted pixel model of the hole (intro) and of the green (putting read) ----------
   Pixel Plays-style rules: fixed ~32° orthographic camera, terrain as a lit mesh with 4 light levels and 4x4 Bayer dithering,
   shadows that shift toward violet and lights toward warm, dark edges where depth breaks, and the hole sitting on an earth slab. */
const DIO = { sun: (() => { const v = [-.5, .42, .76], n = Math.hypot(...v); return v.map(c => c / n); })(), bayer: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] };
function dioModel(C, x0, y0, x1, y1, cs, exag, contour) { // grid mesh over a rectangle: heights, per-cell colour and per-triangle light
  const nx = Math.max(2, Math.round((x1 - x0) / cs)), ny = Math.max(2, Math.round((y1 - y0) / cs)), sx = (x1 - x0) / nx, sy = (y1 - y0) / ny;
  const hz = new Float32Array((nx + 1) * (ny + 1)); let lo = 1e9;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = gzC(C, x0 + i * sx, y0 + j * sy) * exag; hz[j * (nx + 1) + i] = v; if (v < lo) lo = v; }
  const col = new Uint32Array(nx * ny), L = new Float32Array(nx * ny * 2), S = DIO.sun;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + .5) * sx, cy = y0 + (j + .5) * sy, ti = clamp(Math.floor((cx - C.x0) * TPM), 0, C.tw - 1), tj = clamp(Math.floor((cy - C.y0) * TPM), 0, C.th - 1);
    let c = C.tex[tj * C.tw + ti];
    if (contour) { const hh = gzC(C, cx, cy); if (Math.floor(hh / contour) % 2) c = dioMul(c, .9, .93, .9); }
    col[j * nx + i] = c;
    const a = hz[j * (nx + 1) + i], b = hz[j * (nx + 1) + i + 1], d = hz[(j + 1) * (nx + 1) + i], e = hz[(j + 1) * (nx + 1) + i + 1];
    const lit = (gx, gy) => { const n = Math.hypot(gx, gy, 1); return clamp((-gx * S[0] - gy * S[1] + S[2]) / n, 0, 1); };
    L[(j * nx + i) * 2] = lit((b - a) / sx, (d - a) / sy); L[(j * nx + i) * 2 + 1] = lit((e - d) / sx, (e - b) / sy);
  }
  return { nx, ny, sx, sy, x0, y0, x1, y1, hz, col, L, lo, exag, base: lo - Math.max(4, (x1 - x0 + y1 - y0) * .035) * (exag > 4 ? .35 : 1) };
}
function dioMul(c, r, g, b) { return ((c & 0xff000000) | (clamp(((c >>> 16) & 255) * b, 0, 255) << 16) | (clamp(((c >>> 8) & 255) * g, 0, 255) << 8) | clamp((c & 255) * r, 0, 255)) >>> 0; }
function dioTone(c, l, px, py) { // 4 light levels picked with a Bayer threshold; dark levels lean violet, bright ones warm
  const q = l * 3 + DIO.bayer[(py & 3) * 4 + (px & 3)] / 16 - .5, lv = clamp(Math.round(q), 0, 3);
  return lv === 0 ? dioMul(c, .58, .52, .78) : lv === 1 ? dioMul(c, .8, .76, .9) : lv === 2 ? c : dioMul(c, 1.12, 1.07, .92);
}
function dioRender(Mo, Wd, Ht, th, el, opt = {}) { // -> { cv, P(x,y,z) screen projector, k }
  if (!DIO.cv || DIO.cv.width !== Wd || DIO.cv.height !== Ht) { DIO.cv = document.createElement('canvas'); DIO.cv.width = Wd; DIO.cv.height = Ht; DIO.cx = DIO.cv.getContext('2d'); DIO.img = DIO.cx.createImageData(Wd, Ht); DIO.px = new Uint32Array(DIO.img.data.buffer); DIO.zb = new Float32Array(Wd * Ht); }
  const px = DIO.px, zb = DIO.zb; px.fill(0); zb.fill(1e9);
  const ct = Math.cos(th), st = Math.sin(th), se = Math.sin(el), ce = Math.cos(el), mx = (Mo.x0 + Mo.x1) / 2, my = (Mo.y0 + Mo.y1) / 2;
  const U = (x, y) => (x - mx) * ct - (y - my) * st, V = (x, y) => (x - mx) * st + (y - my) * ct;
  const nx = Mo.nx, ny = Mo.ny, NV = (nx + 1) * (ny + 1), su = new Float32Array(NV), sv = new Float32Array(NV), dz = new Float32Array(NV);
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, x = Mo.x0 + i * Mo.sx, y = Mo.y0 + j * Mo.sy, u = U(x, y), v = V(x, y), z = Mo.hz[k];
    su[k] = u; sv[k] = -v * se - z * ce; dz[k] = v * ce - z * se; if (u < a0) a0 = u; if (u > a1) a1 = u; const sb = -v * se - Mo.base * ce; b0 = Math.min(b0, sv[k]); b1 = Math.max(b1, sv[k], sb); }
  const pad = opt.pad || 8, k = opt.k || Math.min((Wd - pad * 2) / (a1 - a0), (Ht - pad * 2 - (opt.top || 0)) / (b1 - b0)) * (opt.zoom || 1);
  const ox = Wd / 2 - (a0 + a1) / 2 * k, oy = (opt.top || 0) + (Ht - (opt.top || 0)) / 2 - (b0 + b1) / 2 * k + (opt.dy || 0);
  const X = new Float32Array(NV), Y = new Float32Array(NV); for (let q = 0; q < NV; q++) { X[q] = ox + su[q] * k; Y[q] = oy + sv[q] * k; }
  const tri = (x1, y1, z1, x2, y2, z2, x3, y3, z3, c, l) => {
    const minx = Math.max(0, Math.floor(Math.min(x1, x2, x3))), maxx = Math.min(Wd - 1, Math.ceil(Math.max(x1, x2, x3))), miny = Math.max(0, Math.floor(Math.min(y1, y2, y3))), maxy = Math.min(Ht - 1, Math.ceil(Math.max(y1, y2, y3)));
    const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3); if (Math.abs(d) < 1e-6) return;
    for (let py = miny; py <= maxy; py++) for (let qx = minx; qx <= maxx; qx++) { const cx = qx + .5, cy = py + .5;
      const w1 = ((y2 - y3) * (cx - x3) + (x3 - x2) * (cy - y3)) / d, w2 = ((y3 - y1) * (cx - x3) + (x1 - x3) * (cy - y3)) / d, w3 = 1 - w1 - w2;
      if (w1 < -1e-3 || w2 < -1e-3 || w3 < -1e-3) continue; const z = w1 * z1 + w2 * z2 + w3 * z3, o = py * Wd + qx;
      if (z < zb[o]) { zb[o] = z; px[o] = dioTone(c, l, qx, py); } } };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1, c = Mo.col[j * nx + i], q = (j * nx + i) * 2;
    tri(X[a], Y[a], dz[a], X[b], Y[b], dz[b], X[d], Y[d], dz[d], c, Mo.L[q]); tri(X[d], Y[d], dz[d], X[b], Y[b], dz[b], X[e], Y[e], dz[e], c, Mo.L[q + 1]); }
  // earth slab under the edges: banded strata, lit by which way each wall faces
  const wall = (ka, kb, lit) => { const xa = Mo.x0 + (ka % (nx + 1)) * Mo.sx, ya = Mo.y0 + Math.floor(ka / (nx + 1)) * Mo.sy, xb = Mo.x0 + (kb % (nx + 1)) * Mo.sx, yb = Mo.y0 + Math.floor(kb / (nx + 1)) * Mo.sy;
    const va = V(xa, ya), vb = V(xb, yb), Ba = oy + (-va * se - Mo.base * ce) * k, Bb = oy + (-vb * se - Mo.base * ce) * k, za = va * ce - Mo.base * se, zb2 = vb * ce - Mo.base * se;
    const h = Math.max(1, Math.max(Ba - Y[ka], Bb - Y[kb]));
    const band = (yy, top) => { const f = (yy - top) / h; return f < .08 ? rgb(150, 92, 60) : f < .45 ? rgb(122, 66, 50) : f < .7 ? rgb(104, 54, 46) : rgb(84, 44, 44); };
    const minx = Math.max(0, Math.floor(Math.min(X[ka], X[kb]))), maxx = Math.min(Wd - 1, Math.ceil(Math.max(X[ka], X[kb]))); if (maxx <= minx) return;
    for (let qx = minx; qx <= maxx; qx++) { const t = clamp((qx + .5 - X[ka]) / (X[kb] - X[ka]), 0, 1), top = Y[ka] + (Y[kb] - Y[ka]) * t, bot = Ba + (Bb - Ba) * t, z = dz[ka] + (dz[kb] - dz[ka]) * t, zB = za + (zb2 - za) * t;
      for (let py = Math.max(0, Math.floor(top)); py <= Math.min(Ht - 1, Math.ceil(bot)); py++) { const o = py * Wd + qx, zz = z + (zB - z) * clamp((py - top) / Math.max(1, bot - top), 0, 1) + .01;
        if (zz < zb[o]) { zb[o] = zz; px[o] = dioTone(band(py, top), lit, qx, py); } } } };
  const fwd = (ka, kb) => { const xa = Mo.x0 + (ka % (nx + 1)) * Mo.sx, ya = Mo.y0 + Math.floor(ka / (nx + 1)) * Mo.sy, xb = Mo.x0 + (kb % (nx + 1)) * Mo.sx, yb = Mo.y0 + Math.floor(kb / (nx + 1)) * Mo.sy;
    const ex = xb - xa, ey = yb - ya, n = [ey, -ex], nl = Math.hypot(...n); return [n[0] / nl, n[1] / nl]; };
  const sides = [[0, 0, 1, 0, nx], [nx, 0, 0, 1, ny], [nx, ny, -1, 0, nx], [0, ny, 0, -1, ny]]; // walk the rim counter-clockwise
  for (const [i0, j0, di, dj, n] of sides) for (let s = 0; s < n; s++) { const ka = (j0 + dj * s) * (nx + 1) + i0 + di * s, kb = (j0 + dj * (s + 1)) * (nx + 1) + i0 + di * (s + 1);
    const nn = fwd(ka, kb), toward = nn[0] * st + nn[1] * ct; if (toward > -.02) continue; // wall faces away from the camera
    wall(ka, kb, clamp(.55 - nn[0] * DIO.sun[0] - nn[1] * DIO.sun[1], .1, 1)); }
  const P = (x, y, z) => { const u = U(x, y), v = V(x, y); return { x: ox + u * k, y: oy + (-v * se - z * Mo.exag * ce) * k, d: v * ce - z * Mo.exag * se }; };
  const put = (x, y, c, d) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= Wd || y >= Ht) return; const o = y * Wd + x; if (d === undefined || d <= zb[o] + .8) { px[o] = c; if (d !== undefined) zb[o] = Math.min(zb[o], d - .5); } };
  if (opt.objs) opt.objs(P, put, k);
  // outline: dark pixels wherever the model meets the backdrop or the depth jumps (cliffs, slab corners)
  const out = new Uint8Array(Wd * Ht), jump = Math.max(.6, 2.2 / k);
  for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) { const o = y * Wd + x; if (px[o]) continue;
    if ((x > 0 && px[o - 1]) || (x < Wd - 1 && px[o + 1]) || (y > 0 && px[o - Wd]) || (y < Ht - 1 && px[o + Wd])) out[o] = 1; }
  for (let y = 1; y < Ht; y++) for (let x = 1; x < Wd; x++) { const o = y * Wd + x; if (!px[o] || !px[o - Wd] || out[o]) continue; if (zb[o] - zb[o - Wd] > jump * 4) out[o - Wd] = 2; }
  for (let o = 0; o < Wd * Ht; o++) if (out[o] === 1) px[o] = rgb(28, 14, 30); else if (out[o] === 2) px[o] = dioMul(px[o], .55, .5, .7);
  DIO.cx.putImageData(DIO.img, 0, 0); return { cv: DIO.cv, P, k };
}
function dioSprites(C, hole, extra) { // tiny pixel props for the model; heights in model metres, scaled by k
  return (P, put, k) => {
    const s = Math.max(1, k);
    for (const o of C.objs) { const p = P(o.x, o.y, o.gz != null ? o.gz : gzC(C, o.x, o.y)); if (p.x < -4 || p.y < -20) continue;
      if (o.k === 'cactus') { const h = Math.max(2, Math.round(o.h * s * .55)), g = rgb(36, 104, 58), hi = rgb(84, 158, 82); for (let i = 0; i < h; i++) { put(p.x, p.y - i, g, p.d); put(p.x + 1, p.y - i, hi, p.d); }
        if (h > 4) { const ay = p.y - Math.round(h * .55); put(p.x - 1, ay, g, p.d); put(p.x - 2, ay, g, p.d); put(p.x - 2, ay - 1, g, p.d); put(p.x + 2, ay + 1, g, p.d); put(p.x + 3, ay + 1, hi, p.d); put(p.x + 3, ay, hi, p.d); } }
      else if (o.k === 'tree' || o.k === 'shrub') { const r = o.k === 'tree' ? Math.max(1, Math.round((o.r || 3) * s * .45)) : Math.max(1, Math.round(s * .8)), cy = p.y - (o.k === 'tree' ? Math.round((o.top || 6) * s * .45) : r);
        for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r + 1) put(p.x + xx, cy + yy, (xx + yy) < 0 ? rgb(108, 150, 70) : rgb(64, 104, 52), p.d);
        if (o.k === 'tree') for (let i = 0; i < p.y - cy - r; i++) put(p.x, p.y - i, rgb(92, 62, 42), p.d); }
      else if (o.k === 'rock' || o.k === 'ledge') { const r = Math.max(1, Math.round(s * .9)); for (let yy = -r; yy <= 0; yy++) for (let xx = -r; xx <= r; xx++) put(p.x + xx, p.y + yy, xx < 0 ? rgb(168, 110, 80) : rgb(124, 76, 62), p.d); }
      else if (o.k === 'mesa') { const w = Math.max(2, Math.round((o.w || 8) * s * .5)), h = Math.max(2, Math.round(o.h * s * .5)); for (let yy = 0; yy < h; yy++) for (let xx = -w; xx <= w; xx++) put(p.x + xx, p.y - yy, yy > h - 2 ? rgb(196, 112, 76) : xx < 0 ? rgb(160, 84, 64) : rgb(122, 62, 56), p.d); }
      else if (o.k === 'truck' || o.k === 'cart') { const c = o.k === 'cart' ? rgb(236, 236, 226) : [rgb(214, 70, 60), rgb(70, 130, 210), rgb(236, 200, 80), rgb(230, 230, 230)][(o.v || 0) % 4], w = Math.max(1, Math.round(s * (o.k === 'cart' ? 1 : 1.6)));
        for (let yy = 0; yy < w + 1; yy++) for (let xx = -w; xx <= w; xx++) put(p.x + xx, p.y - yy, yy === w ? dioMul(c, 1.1, 1.1, 1.1) : c, p.d); }
      else if (o.k === 'house') { const w = Math.max(2, Math.round(7 * s * .5)), h = Math.max(2, Math.round(4 * s * .5)); for (let yy = 0; yy < h * 2; yy++) for (let xx = -w; xx <= w; xx++) if (yy < h || Math.abs(xx) <= w - (yy - h)) put(p.x + xx, p.y - yy, yy < h ? rgb(224, 200, 164) : rgb(184, 88, 58), p.d); }
      else if (o.k === 'joshua') { const h = Math.max(2, Math.round(o.h * s * .5)); for (let i = 0; i < h; i++) put(p.x, p.y - i, rgb(122, 92, 62), p.d); [[-1, 0], [1, 0], [0, -1], [0, 0], [-1, -1], [1, -1]].forEach(([a, b]) => put(p.x + a, p.y - h + b, rgb(120, 150, 66), p.d)); }
      else if (o.k === 'ocotillo') { const h = Math.max(2, Math.round(o.h * s * .5)); for (let i = 0; i < h; i++) { put(p.x - (i >> 2), p.y - i, rgb(70, 96, 54), p.d); put(p.x + (i >> 2), p.y - i, rgb(70, 96, 54), p.d); } }
    }
    const t = hole.tee; [-1.2, 1.2].forEach(dx => { const q = P(t[0] + dx * 2, t[1], gzC(C, t[0], t[1])); put(q.x, q.y, rgb(255, 255, 255), q.d); put(q.x, q.y - 1, rgb(226, 58, 70), q.d); });
    const f = P(hole.pin[0], hole.pin[1], gzC(C, hole.pin[0], hole.pin[1])), fh = Math.max(7, Math.round(2.4 * s * 1.4));
    put(f.x, f.y + 1, rgb(10, 10, 14), f.d); put(f.x + 1, f.y + 1, rgb(10, 10, 14), f.d);
    for (let i = 0; i < fh; i++) put(f.x, f.y - i, rgb(250, 250, 250), f.d - .1);
    const fw = Math.max(3, Math.round(fh * .5)); for (let yy = 0; yy < Math.ceil(fw * .6); yy++) for (let xx = 1; xx <= fw - yy; xx++) put(f.x + xx, f.y - fh + 1 + yy, yy === 0 ? rgb(255, 110, 90) : rgb(226, 40, 40), f.d - .1);
    if (extra) extra(P, put, k);
  };
}
function dioBounds(C, h) { // playable footprint (everything that isn't plain desert/out of bounds) plus a margin
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const st = 4;
  for (let j = 0; j < C.th; j += st) for (let i = 0; i < C.tw; i += st) { const t = C.grid[j * C.tw + i]; if (t === T.DESERT || t === T.OB || t === T.ROCK) continue; const x = C.x0 + i / TPM, y = C.y0 + j / TPM; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  [h.tee, h.pin].forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  const m = 18, cb = [C.x0 + 1, C.y0 + 1, C.x0 + C.tw / TPM - 1, C.y0 + C.th / TPM - 1]; return [Math.max(cb[0], x0 - m), Math.max(cb[1], y0 - m), Math.min(cb[2], x1 + m), Math.min(cb[3], y1 + m)];
}
/* Hole intro: the model swings around for a few seconds before the camera flyover. */
const DIO_LEN = 3.6;
function dioIntroModel() { const C = COURSE, h = hole(); if (C.dioM && C.dioM.hi === G.holeIdx) return C.dioM.m; const b = dioBounds(C, h), L = Math.max(b[2] - b[0], b[3] - b[1]);
  const m = dioModel(C, b[0], b[1], b[2], b[3], Math.max(1.6, L / 120), 2.2); C.dioM = { hi: G.holeIdx, m }; return m; }
function dioSafe() { const r = $('#cv').getBoundingClientRect(), k = W / Math.max(1, r.width), tb = $('#topbtns'), ct = $('#controls');
  const top = tb && tb.offsetParent ? Math.ceil((tb.getBoundingClientRect().bottom - r.top) * k) + 4 : 4;
  let bot = H; if (ct && ct.offsetParent) { const c = ct.getBoundingClientRect(); if (c.top > r.top + r.height * .45) bot = Math.floor((c.top - r.top) * k) - 2; }
  return { top: clamp(top, 0, H * .3), bot: clamp(bot, H * .5, H) }; }
function drawDioIntro() {
  const h = hole(), t = G.dioT, m = dioIntroModel(), a = Math.atan2(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]), port = H > W * 1.15;
  const base = port ? a : a - Math.PI / 2, sweep = settings.reduce ? 0 : -.55 + 1.1 * smooth(clamp(t / DIO_LEN, 0, 1)), rise = settings.reduce ? 0 : (1 - smooth(clamp(t / .45, 0, 1))) * 40;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1e1527'); g.addColorStop(.55, '#3a2148'); g.addColorStop(1, '#7a2f52'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) if ((y >> 1) % 7 === 0) { ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fillRect(0, y, W, 1); }
  const sf = dioSafe(), tH = port ? 48 : 22, top = sf.top + tH + (port ? 26 : 22), R = dioRender(m, W, Math.round(sf.bot), base + sweep, 31 * DEG, { top, pad: port ? 10 : 14, dy: rise, zoom: 1 + .04 * smooth(clamp(t / DIO_LEN, 0, 1)),
    objs: dioSprites(COURSE, h, (P, put) => G.order.forEach(i => { const q = G.players[i]; if (!q || q.holed) return; const p = P(q.x, q.y, gz(q.x, q.y)); put(p.x, p.y - 1, rgb(255, 255, 255), p.d); }) ) });
  ctx.globalAlpha = clamp(t / .25, 0, 1) * clamp((DIO_LEN - t) / .25 + .2, 0, 1); ctx.drawImage(R.cv, 0, 0);
  const lab = (x, y, z, s, col) => { const p = R.P(x, y, z); ctx.font = '8px "Press Start 2P"'; const w = ctx.measureText(s).width + 10, lx = clamp(Math.round(p.x - w / 2), 2, W - w - 2), ly = Math.round(p.y) - 30;
    ctx.fillStyle = 'rgba(28,14,30,.85)'; ctx.fillRect(Math.round(p.x), ly + 14, 1, Math.max(0, Math.round(p.y) - ly - 18)); plate(lx, ly, w, 14); txt(s, lx + w / 2, ly + 3, 8, col, 'center'); };
  if (t > .5) { lab(h.pin[0], h.pin[1], gz(h.pin[0], h.pin[1]) + 2.6, 'PIN', '#ffd23f'); lab(h.tee[0], h.tee[1], gz(h.tee[0], h.tee[1]), 'TEE', '#fff'); if (h.hazard && t > .9) lab(h.hazard.x, h.hazard.y, gz(h.hazard.x, h.hazard.y), h.hazard.name, '#ff8a3d'); }
  const pw = Math.min(W - 8, 400), ty = Math.round(sf.top) + 2, yds = Math.round(toYd(Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]))); plate(W / 2 - pw / 2, ty, pw, tH);
  txt((G.po ? 'SUDDEN DEATH · ' : '') + 'HOLE ' + h.n + ' · ' + h.name, W / 2, ty + 5, 8, '#ffd23f', 'center');
  if (port) { txt('PAR ' + h.par + ' · ' + yds + ' YD', W / 2, ty + 19, 8, '#fff', 'center'); txt('WIND ' + wind().mph + ' MPH', W / 2, ty + 32, 8, '#c9d6ff', 'center'); }
  else txt('PAR ' + h.par + ' · ' + yds + ' YD · WIND ' + wind().mph + ' MPH', W / 2, ty + 25, 8, '#fff', 'center');
  ctx.globalAlpha = 1;
}
/* Green read: while putting, a small tilted model of the green around the ball and cup, heights exaggerated, with height bands and fall-line ticks. */
const GREAD = { key: '', cv: null, P: null };
function drawGreenRead(p) {
  const C = COURSE, h = hole(), port = isPort(), pw = port ? Math.min(150, Math.round(W * .44)) : 150, ph = Math.round(pw * .78), mx = W - 6 - pw, my = port ? 62 : 56;
  const key = [G.holeIdx, p.x.toFixed(2), p.y.toFixed(2), G.aim.toFixed(3), (G.tgt || 0).toFixed(1), pw].join(':');
  if (GREAD.key !== key) { GREAD.key = key;
    const cx = (p.x + h.pin[0]) / 2, cy = (p.y + h.pin[1]) / 2, r = Math.max(4.5, Math.hypot(h.pin[0] - p.x, h.pin[1] - p.y) / 2 + 3);
    const m = dioModel(C, cx - r, cy - r, cx + r, cy + r, r / 24, 5, .035); m.base = m.lo - r * .14;
    const F = [Math.sin(G.aim), Math.cos(G.aim)], D = clamp(G.tgt || 3, .5, r * 2);
    const yawS = Math.round(G.aim / (Math.PI / 2)) * Math.PI / 2, R = dioRender(m, pw, ph, yawS, 50 * DEG, { pad: 5, top: 4, objs: (P, put, k) => {
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const x = cx + i * r / 3.4, y = cy + j * r / 3.4; if (typeAtC(C, x, y) !== T.GREEN) continue; const g = gradC(C, x, y), s = Math.hypot(g[0], g[1]); if (s < .004) continue;
        const L = Math.min(1.6, .5 + s * 40) * r / 22 * 3, a = P(x, y, gzC(C, x, y)), b = P(x - g[0] / s * L, y - g[1] / s * L, gzC(C, x - g[0] / s * L, y - g[1] / s * L)), n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
        for (let q = 0; q <= n; q++) put(a.x + (b.x - a.x) * q / n, a.y + (b.y - a.y) * q / n, q === n ? rgb(255, 255, 255) : rgb(206, 236, 190), a.d); }
      const n = 40; for (let q = 0; q <= n; q++) { if (q % 4 > 1) continue; const x = p.x + F[0] * D * q / n, y = p.y + F[1] * D * q / n, a = P(x, y, gzC(C, x, y)); put(a.x, a.y, rgb(255, 230, 110), a.d - .5); put(a.x + 1, a.y, rgb(255, 230, 110), a.d - .5); }
      const c = P(h.pin[0], h.pin[1], gzC(C, h.pin[0], h.pin[1])); put(c.x, c.y, rgb(8, 8, 12)); put(c.x + 1, c.y, rgb(8, 8, 12)); put(c.x, c.y + 1, rgb(8, 8, 12)); put(c.x + 1, c.y + 1, rgb(8, 8, 12));
      for (let i = 2; i < 12; i++) put(c.x, c.y - i, rgb(250, 250, 250)); for (let yy = 0; yy < 3; yy++) for (let xx = 1; xx <= 5 - yy; xx++) put(c.x + xx, c.y - 11 + yy, rgb(226, 40, 40));
      const b = P(p.x, p.y, gzC(C, p.x, p.y)); for (let yy = -4; yy <= 0; yy++) for (let xx = -2; xx <= 2; xx++) { const edge = Math.abs(xx) === 2 || yy === -4 || yy === 0; if (Math.abs(xx) === 2 && (yy === -4 || yy === 0)) continue; put(b.x + xx, b.y - 1 + yy, edge ? rgb(28, 14, 30) : xx + yy < -2 ? rgb(255, 255, 255) : rgb(214, 220, 236)); } } });
    if (!GREAD.cv || GREAD.cv.width !== pw) { GREAD.cv = document.createElement('canvas'); GREAD.cv.width = pw; GREAD.cv.height = ph; }
    const gx = GREAD.cv.getContext('2d'); gx.clearRect(0, 0, pw, ph); gx.fillStyle = '#20263a'; gx.fillRect(0, 0, pw, ph); gx.drawImage(R.cv, 0, 0); }
  plate(mx - 2, my - 2, pw + 4, ph + 4); ctx.drawImage(GREAD.cv, mx, my); txt('GREEN READ', mx + 4, my + ph - 11, 8, '#ffd23f');
}

/* ---------- REVEAL CARDS: slot-symbol style golfer cards with Idle, Landing and Win animations ----------
   Idle: breathing portrait, shine sweep, corner twinkles.  Landing: drops in, squashes, white flash, shock ring, sparks, shake.
   Win: rotating rays, gold pulse, rising sparkles and confetti, flashing banner.  Sounds: HAP 8-Bit SFX (licensed for use in games). */
const RV = { list: [], crop: {} };
const rvEase = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), rvIn = t => clamp(t, 0, 1) ** 2;
function rvPortrait(name) { // head-and-shoulders crop of the golfer's front sprite, cached per golfer
  if (RV.crop[name]) return RV.crop[name]; const s = SPR[name]; if (!s) return null; const im = s.fullImg || (s.fullImg = Object.assign(new Image(), { src: s.src })); if (!im.complete || !im.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = 84; c.height = 92; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(im, 22, 0, 84, 92, 0, 0, 84, 92); return (RV.crop[name] = c);
}
function rvStar(x, X, Y, r, col) { x.fillStyle = col; x.fillRect(Math.round(X), Math.round(Y - r), 1, r * 2 + 1); x.fillRect(Math.round(X - r), Math.round(Y), r * 2 + 1, 1); if (r > 2) { x.fillRect(Math.round(X) - 1, Math.round(Y) - 1, 3, 3); } }
/* draw one card centred at (cx, cy), w x h.  o: { name, label, col, t (s since shown), land (s since landing began, or null), win (s since win began, or null), body: fn(x, ix, iy, iw, ih) to draw the portrait yourself } */
function drawRevealCard(x, cx, cy, w, h, o) {
  const t = o.t || 0, col = o.col || '#ffd23f', W2 = Math.round(w), H2 = Math.round(h);
  let dy = 0, sx = 1, sy = 1, flash = 0, shake = 0;
  if (o.land != null && o.land < .7) { const L = o.land; if (L < .32) dy = -(1 - rvIn(L / .32)) * (cy + h); else { const k = (L - .32) / .38; sy = 1 - .16 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k); sx = 1 + (1 - sy) * .8; flash = Math.max(0, 1 - (L - .32) / .16); shake = Math.max(0, 1 - k * 2) * 3; } }
  let pulse = 0; if (o.win != null) { pulse = Math.sin(Math.min(1, o.win / .35) * Math.PI) * .1 + Math.sin(o.win * 9) * .015 * Math.min(1, o.win); sx *= 1 + pulse; sy *= 1 + pulse; }
  else if (!settings.reduce) sy *= 1 + Math.sin(t * 2.4) * .008;
  const ox = shake ? Math.round((Math.random() - .5) * shake * 2) : 0, oy = shake ? Math.round((Math.random() - .5) * shake) : 0;
  x.save(); x.imageSmoothingEnabled = false; x.translate(Math.round(cx + ox), Math.round(cy + dy + oy + h / 2)); x.scale(sx, sy); x.translate(0, -h / 2);
  const L = -W2 / 2, T = -H2 / 2;
  // win: rays and glow behind the card
  if (o.win != null && !settings.reduce) { const a = clamp(o.win / .25, 0, 1), R = Math.max(w, h) * 1.15; x.save(); x.globalAlpha = .55 * a; x.rotate(o.win * .9);
    for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? 'rgba(255,214,90,.55)' : 'rgba(255,140,60,.35)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, i * Math.PI / 6, i * Math.PI / 6 + Math.PI / 13); x.closePath(); x.fill(); }
    x.restore(); x.globalAlpha = .5 * a; x.fillStyle = col; x.fillRect(L - 4, T - 4, W2 + 8, H2 + 8); x.globalAlpha = 1; }
  // frame: ink, steel band, gold corner caps, rivets
  x.fillStyle = '#140a1c'; x.fillRect(L - 2, T, W2 + 4, H2); x.fillRect(L, T - 2, W2, H2 + 4);
  const st = x.createLinearGradient(0, T, 0, T + H2); st.addColorStop(0, '#e8eef8'); st.addColorStop(.18, '#9aa6c0'); st.addColorStop(.5, '#5c6784'); st.addColorStop(.82, '#8d99b6'); st.addColorStop(1, '#3c4460');
  x.fillStyle = st; x.fillRect(L, T, W2, H2);
  const b = Math.max(4, Math.round(w * .07)), iL = L + b, iT = T + b, iW = W2 - b * 2, iH = H2 - b * 2;
  x.fillStyle = '#140a1c'; x.fillRect(iL - 1, iT - 1, iW + 2, iH + 2);
  const bg = x.createLinearGradient(0, iT, 0, iT + iH); bg.addColorStop(0, '#2b1d48'); bg.addColorStop(.55, '#b2405a'); bg.addColorStop(.8, '#f08a44'); bg.addColorStop(1, '#ffc35a'); x.fillStyle = bg; x.fillRect(iL, iT, iW, iH);
  // backdrop pattern: faint pixel grid lines like a circuit board
  x.fillStyle = 'rgba(255,255,255,.06)'; for (let yy = iT + 3; yy < iT + iH; yy += 6) x.fillRect(iL, yy, iW, 1); for (let xx = iL + 3; xx < iL + iW; xx += 8) x.fillRect(xx, iT, 1, iH * .6);
  // sun disc
  x.fillStyle = 'rgba(255,214,110,.85)'; x.beginPath(); x.arc(0, iT + iH * .62, iW * .34, Math.PI, 0); x.fill();
  // portrait
  x.save(); x.beginPath(); x.rect(iL, iT, iW, iH); x.clip();
  if (o.body) o.body(x, iL, iT, iW, iH);
  else { const P = rvPortrait(o.name); if (P) { const k = Math.min(iW / P.width, (iH * .86) / P.height) * 1.08, pw = Math.round(P.width * k), ph = Math.round(P.height * k), bob = settings.reduce ? 0 : Math.round(Math.sin(t * 2.4) * 1);
    x.drawImage(P, Math.round(-pw / 2), Math.round(iT + iH - ph - iH * .1 + bob), pw, ph); } }
  // shine sweep (idle every 2.6 s, win every 0.9 s)
  if (!settings.reduce) { const per = o.win != null ? .9 : 2.6, ph = ((t % per) / per) * 2.4 - .7, sx0 = iL + ph * iW; x.globalAlpha = .55; x.fillStyle = '#fff';
    x.beginPath(); x.moveTo(sx0, iT); x.lineTo(sx0 + iW * .16, iT); x.lineTo(sx0 + iW * .16 - iH * .5, iT + iH); x.lineTo(sx0 - iH * .5, iT + iH); x.closePath(); x.fill();
    x.globalAlpha = .3; x.beginPath(); x.moveTo(sx0 + iW * .22, iT); x.lineTo(sx0 + iW * .27, iT); x.lineTo(sx0 + iW * .27 - iH * .5, iT + iH); x.lineTo(sx0 + iW * .22 - iH * .5, iT + iH); x.closePath(); x.fill(); x.globalAlpha = 1; }
  x.restore();
  // banner with the label
  const bh = Math.max(12, Math.round(h * .16)), by = T + H2 - bh - Math.round(b * .4), fs = Math.max(6, Math.min(10, Math.floor((W2 - 10) / Math.max(6, (o.label || '').length) / .95)));
  x.fillStyle = '#140a1c'; x.fillRect(L - 6, by - 1, W2 + 12, bh + 2);
  const bb = x.createLinearGradient(0, by, 0, by + bh); bb.addColorStop(0, '#5aa8ff'); bb.addColorStop(.5, '#2463c8'); bb.addColorStop(1, '#173a86'); x.fillStyle = bb; x.fillRect(L - 5, by, W2 + 10, bh);
  x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(L - 5, by, W2 + 10, 1);
  const flashOn = o.win != null && Math.floor(o.win * 8) % 2 === 0;
  x.font = fs + 'px "Press Start 2P", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#140a1c'; x.fillText(o.label || '', 1, by + bh / 2 + 2); x.fillStyle = flashOn ? '#fff' : col; x.fillText(o.label || '', 0, by + bh / 2 + 1);
  // gold corner caps and rivets
  const cp = Math.max(5, Math.round(w * .12)); x.fillStyle = '#ffcf4a';
  [[L, T, 1, 1], [L + W2, T, -1, 1], [L, T + H2, 1, -1], [L + W2, T + H2, -1, -1]].forEach(([X, Y, ux, uy]) => { x.fillStyle = '#140a1c'; x.fillRect(X - (ux < 0 ? cp + 1 : 1), Y - (uy < 0 ? 3 : 1), cp + 2, 4); x.fillRect(X - (ux < 0 ? 3 : 1), Y - (uy < 0 ? cp + 1 : 1), 4, cp + 2);
    x.fillStyle = '#ffcf4a'; x.fillRect(X - (ux < 0 ? cp : 0), Y - (uy < 0 ? 2 : 0), cp, 2); x.fillRect(X - (ux < 0 ? 2 : 0), Y - (uy < 0 ? cp : 0), 2, cp); });
  x.fillStyle = '#e8eef8'; [[L + b / 2, T + H2 * .35], [L + W2 - b / 2, T + H2 * .35]].forEach(([X, Y]) => { x.fillRect(Math.round(X) - 1, Math.round(Y) - 1, 2, 2); });
  // landing flash
  if (flash > 0) { x.globalAlpha = flash; x.fillStyle = '#fff'; x.fillRect(L - 2, T - 2, W2 + 4, H2 + 4); x.globalAlpha = 1; }
  x.restore();
  // corner twinkles (idle) — outside the transform so they stay crisp
  if (!settings.reduce && o.land == null || (o.land != null && o.land > .7)) { const ph = (t * 1.3) % 4, k = Math.floor(ph), f = ph - k, r = Math.round(Math.sin(f * Math.PI) * 3);
    if (r > 0) { const pts = [[cx - w / 2 + 2, cy - h / 2 + 3], [cx + w / 2 - 3, cy - h / 2 + 8], [cx + w / 2 - 4, cy + h / 2 - 18], [cx - w / 2 + 4, cy + h / 2 - 22]]; rvStar(x, pts[k][0], pts[k][1], r, '#fff'); } }
}
/* particles for landing and win bursts, in the same coordinate space as the card */
function rvBurst(R, cx, cy, w, h, kind) {
  const P = R.parts || (R.parts = []);
  if (kind === 'land') { for (let i = 0; i < 18; i++) { const a = Math.PI + Math.random() * Math.PI, v = 50 + Math.random() * 90; P.push({ x: cx + (Math.random() - .5) * w, y: cy + h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .6 - 20, life: .5 + Math.random() * .3, t: 0, c: Math.random() < .5 ? '#fff' : '#ffd23f', s: 1 + (Math.random() * 2 | 0) }); } R.ring = 0; }
  else for (let i = 0; i < 34; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.6, v = 60 + Math.random() * 120, conf = i % 3 === 0;
    P.push({ x: cx + (Math.random() - .5) * w * .6, y: cy - h * .1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 + Math.random() * .8, t: 0, g: conf ? 90 : 40, c: conf ? ['#e23a46', '#5aa8ff', '#7dff6a', '#ffd23f', '#fff'][i % 5] : (Math.random() < .5 ? '#fff' : '#ffe27a'), s: conf ? 2 : 1, star: !conf }); }
}
function rvParts(x, R, dt) { const P = R.parts || []; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t > p.life) { P.splice(i, 1); continue; } p.vy += (p.g || 160) * dt; p.vx *= 1 - dt * 1.5; p.x += p.vx * dt; p.y += p.vy * dt;
    x.globalAlpha = clamp(1.4 - p.t / p.life * 1.4, 0, 1); if (p.star && p.s) rvStar(x, p.x, p.y, (p.t * 10 | 0) % 3 ? 1 : 2, p.c); else { x.fillStyle = p.c; x.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); } } x.globalAlpha = 1;
  if (R.ring != null) { R.ring += dt; const k = R.ring / .45; if (k < 1) { x.strokeStyle = `rgba(255,255,255,${1 - k})`; x.lineWidth = 2; x.beginPath(); x.ellipse(R.cx, R.cy + R.h / 2, R.w * (.4 + k * .9), 4 + k * 8, 0, 0, Math.PI * 2); x.stroke(); } else R.ring = null; } }
/* In-game reveals: a card drops in, lands, then plays its win cycle, without pausing play */
function revealCard(name, label, col, opts = {}) {
  if (settings.reduce && !opts.force) { return; }
  RV.list = RV.list.filter(r => r.name !== name); RV.list.push({ name, label, col: col || '#ffd23f', t: 0, dur: opts.dur || 2.2, win: opts.win !== false, landed: false, won: false });
  if (RV.list.length > 2) RV.list.shift(); Snd.play('hapDrop');
}
function drawReveals(dt) {
  if (!RV.list.length) return; const port = isPort();
  RV.list.forEach((R, i) => { R.t += dt; });
  RV.list = RV.list.filter(R => R.t < R.dur);
  RV.list.forEach((R, i) => {
    const w = Math.round(Math.min(port ? 116 : 104, W * .42)), h = Math.round(w * 1.22), cx = Math.round(W / 2 + (RV.list.length > 1 ? (i - .5) * (w + 14) : 0)), cy = Math.round((port ? OY + PH * .2 : PH * .42) + h / 2 - (port ? 0 : h / 2));
    R.cx = cx; R.cy = cy; R.w = w; R.h = h;
    if (!R.landed && R.t >= .32) { R.landed = true; rvBurst(R, cx, cy, w, h, 'land'); Snd.play('hapLand'); shake(3); }
    if (R.win && !R.won && R.t >= .75) { R.won = true; rvBurst(R, cx, cy, w, h, 'win'); Snd.play('hapWin'); }
    const out = R.t > R.dur - .25 ? (R.dur - R.t) / .25 : 1; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp(out, 0, 1);
    if (R.t > R.dur - .25) { ctx.translate(cx, cy); const s = .6 + .4 * out; ctx.scale(s, s); ctx.translate(-cx, -cy); }
    drawRevealCard(ctx, cx, cy, w, h, { name: R.name, label: R.label, col: R.col, t: R.t, land: R.t, win: R.won ? R.t - .75 : null });
    rvParts(ctx, R, dt); ctx.restore();
  });
}

/* ---------- hole end, playoffs, final ---------- */
function holeComplete() {
  if (G.mode === 'rings') { G.phase = 'idle'; ringComplete(); return; }
  if (G.mode === 'adv') { advHoleDone(); return; }
  if (G.phase === 'holeDone') return;
  const act = activeIdx();
  act.forEach(i => { const p = G.players[i]; if (G.debug.force) { const f = G.debug.force(p, G.po ? 'po' + G.po.round : 'h' + G.holeIdx); if (f != null) p.strokes = f; }
    if (G.po) p.po[G.po.round - 1] = p.strokes; else { p.scores[cupK()] = p.strokes; p.pens[cupK()] = p.penNow; } });
  G.phase = 'holeDone';
  if (!G.po && G.holeIdx < cupLast()) G.next = { t: 'hole' };
  else { const pool = G.po ? G.po.alive : G.players.map((_, i) => i), key = i => G.po ? G.players[i].po[G.po.round - 1] : regTotal(G.players[i]), min = Math.min(...pool.map(key)), lead = pool.filter(i => key(i) === min);
    if (G.po) G.po.out = (G.po.out || []).concat(pool.filter(i => !lead.includes(i)).map(i => ({ i, r: G.po.round })));
    G.next = lead.length > 1 ? { t: 'playoff', alive: lead } : { t: 'final', winner: lead[0] }; }
  saveTournament(); showHoleScreen();
}
function showHoleScreen() {
  const h = hole(), nx = G.next || { t: 'hole' }, names = (nx.alive || []).map(i => G.players[i].name);
  let note = '', btn = 'Next hole';
  if (nx.t === 'playoff') { note = `<p class="note">Tied for first: ${esc(names.join(', '))}. ${G.po ? 'Still level, so they go back' : 'Sudden death! The tied leaders return'} to ${esc(titleCase(HOLES[cupLast()].name))}. Higher score is out.</p>`; btn = 'Tee off sudden death'; }
  if (nx.t === 'final') btn = 'Final leaderboard';
  if (nx.t === 'backlot') { btn = 'Walk to Last Light'; note = '<p class="note">Next: the walk across the Back Lot to the Last Light tee.</p>'; }
  $('#holeBody').innerHTML = `<div class="head"><h2>${G.po ? 'Sudden death ' + G.po.round + ' complete' : 'Hole ' + h.n + ' complete · ' + esc(h.name)}</h2><span class="muted">Par ${h.par}</span></div>
    ${h.W ? '<canvas id="hMap" class="cmap" aria-label="Course map with every hole"></canvas>' : ''}
    <div class="plate box">${scoreTable(false)}${moodRow(activeIdx().map(i => { const p = G.players[i], d = p.strokes - h.par; return [p.name, d < 0 ? 1 : d === 0 ? 0 : d === 1 ? 2 : 3]; }))}${note}</div>${seasonField()}
    ${G.season ? '<button class="btn alt infoB" id="hField">Whole field</button>' : ''}<div class="foot"><button class="btn alt" id="hTitle">${G.net ? 'Leave game' : 'Save &amp; quit'}</button><button class="btn" id="hNext">${btn}</button></div>`;
  if (h.W) wholeMap($('#hMap'), h.W, CUP.base, CUP.n, nx.t === 'hole' ? G.holeIdx + 1 : G.holeIdx, G.holeIdx);
  if ($('#hField')) $('#hField').onclick = () => openInfo('Whole field', $('#sField') ? $('#sField').innerHTML : '');
  $('#hNext').onclick = () => { Snd.play('ui'); advance(); }; setTimeout(() => Snd.play('hapCheck'), 150);
  $('#hTitle').onclick = () => { Snd.play('ui'); if (G.net) { netLeave(); return; } if (seasonLive()) openSeason(); else show('tour'); };
  show('hole'); if (G.net) netNextSoon(); if (G.auto && !(G.debug.holdLot && nx.t === 'backlot')) setTimeout(advance, 20);
}
function advance() {
  const nx = G.next || { t: 'hole' }; G.next = null;
  if (nx.t === 'backlot') openLot();
  else if (nx.t === 'hole') { G.rideFrom = hole().W ? hole().wi : null; G.holeIdx++; startHole(); }
  else if (nx.t === 'playoff') { G.po = { round: G.po ? G.po.round + 1 : 1, alive: nx.alive, out: G.po ? G.po.out : [] }; G.holeIdx = cupLast(); startHole(); }
  else { G.winner = nx.winner; finalBoard(); }
}
function standings() {
  const outRound = i => { const o = (G.po && G.po.out || []).find(q => q.i === i); return o ? o.r : 0; };
  const rows = G.players.map((p, i) => ({ p, i, tot: regTotal(p), rel: regTotal(p) - parThru(p.scores.length), win: i === G.winner, survived: i === G.winner ? 99 : outRound(i) }));
  rows.sort((a, b) => (b.win - a.win) || (a.tot - b.tot) || (b.survived - a.survived));
  rows.forEach((r, k) => { if (r.win) { r.pos = '1'; return; } const same = rows.filter(q => !q.win && q.tot === r.tot && q.survived === r.survived), first = rows.findIndex(q => !q.win && q.tot === r.tot && q.survived === r.survived) + 1; r.pos = (same.length > 1 ? 'T' : '') + first; });
  return rows;
}
const relTxt = v => v === 0 ? 'E' : v > 0 ? '+' + v : '' + v;
function scoreTable(live) { const nine0 = CUP.n > 9 ? Math.floor(clamp(cupK(), 0, CUP.n - 1) / 9) * 9 : 0, shown = cupHoles().slice(nine0, nine0 + (CUP.n > 9 ? 9 : 99));
  const rows = live ? G.order.concat(G.players.map((_, i) => i).filter(i => !G.order.includes(i))).map(i => ({ p: G.players[i], i, pos: '' })) : (G.winner >= 0 ? standings() : G.players.map((p, i) => ({ p, i, pos: '' })).sort((a, b) => regTotal(a.p) - regTotal(b.p)));
  const npo = Math.max(0, ...G.players.map(p => p.po.length));
  const head = `<tr><th>${G.winner >= 0 ? 'Pos' : ''}</th><th>Golfer</th>${shown.map(h => `<th>${CUP.n > 3 ? '' : 'H'}${h.n}</th>`).join('')}${Array.from({ length: npo }, (_, k) => `<th>SD${k + 1}</th>`).join('')}<th>Pen</th><th>Tot</th><th>±</th></tr>`;
  const body = rows.map(r => { const p = r.p, onHole = live && !G.po && !G.practice;
    const cells = shown.map((h, k0) => { const k = k0 + nine0; let s = p.scores[k]; if (s == null && onHole && k === cupK()) s = p.holed ? p.strokes : (p.strokes ? p.strokes + '*' : null); return `<td class="${s == null ? 'na' : ''}">${s == null ? '—' : esc(s)}</td>`; }).join('');
    const pocells = Array.from({ length: npo }, (_, k) => { let s = p.po[k]; if (s == null && live && G.po && G.po.round === k + 1 && G.po.alive.includes(r.i)) s = p.holed ? p.strokes : (p.strokes ? p.strokes + '*' : null); return `<td class="${s == null ? 'na' : ''}">${s == null ? '—' : esc(s)}</td>`; }).join('');
    const pens = p.pens.reduce((a, b) => a + (b || 0), 0) + (onHole ? p.penNow : 0), tot = regTotal(p) + (onHole && p.strokes && !p.scores[cupK()] ? p.strokes : 0);
    const thru = p.scores.length + (onHole && p.holed && p.scores[cupK()] == null ? 1 : 0), rel = regTotal(p) + (onHole && p.holed && p.scores[cupK()] == null ? p.strokes : 0) - parThru(thru);
    return `<tr><td class="pos">${esc(r.pos || '')}</td><td><img class="pt" src="${SPR[p.name].src}" alt="">${esc(p.name)}<span class="tag ${p.human ? 'hum' : 'cpu'}">${tagOf(p)}</span>${p.g && p.g.special ? `<span class="sstar${p.specialUsed ? ' used' : ''}" title="${esc(p.g.special.name)}: ${p.specialUsed ? 'used' : 'available'}" aria-label="Special ${p.specialUsed ? 'used' : 'available'}">★</span>` : ''}</td>${cells}${pocells}<td>${pens}</td><td>${tot}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${thru ? relTxt(rel) : '—'}</td></tr>`; }).join('');
  return `<div class="scroll"><table class="sc${CUP.n > 3 ? ' nine' : ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}
function stampPassport() { // every human who finishes a round earns the course's stamp
  const H = G.players.filter(p => p.human); if (!H.length || CUP.id === 'pond') { if (!H.length) return null; } const c = courseNow(), B = store.get(TOUR.KEY, {}), id = c.id.split('/')[0], S = B[id] || (B[id] = { name: c.club, where: c.where, lat: c.lat, lon: c.lon, env: c.env, first: Date.now(), n: 0, best: {} }), isNew = !S.n; S.n++; S.last = Date.now(); S.env = c.env;
  const key = CUP.n + (CUP.id === 'world' ? WM.span : CUP.id), par = parThru(CUP.n); let pb = false; for (const p of H) { const t = regTotal(p); if (!S.best[key] || t < S.best[key].s) { if (S.best[key]) pb = true; S.best[key] = { s: t, rel: t - par, n: CUP.n, g: p.name }; } } store.set(TOUR.KEY, B); return { id, S, isNew, pb, count: Object.keys(B).length }; }
function openPassport() { const B = store.get(TOUR.KEY, {}), L = Object.entries(B).sort((a, b) => b[1].last - a[1].last), n = L.length, nx = TOUR.next(n), cont = new Set(L.map(([, s]) => TOUR.continent(s.lat, s.lon)));
  $('#passBody').innerHTML = `<div class="head"><h2>Passport</h2><button class="btn alt" id="passBack">Back</button></div><div class="plate box"><div class="px">${esc(TOUR.rank(n))}</div><p style="margin:6px 0 0">${n} course${n === 1 ? '' : 's'} · ${cont.size} of 6 continents${nx ? ` · ${nx[0] - n} more to ${esc(nx[1])}` : ''}</p></div>
    ${n ? `<div id="stamps">${L.map(([id, s], i) => { const b = Object.values(s.best).sort((a, c) => a.rel / a.n - c.rel / c.n)[0]; return `<button data-i="${i}" title="Play ${esc(s.name)} again"><canvas></canvas><b>${esc(s.name)}</b><small>${b ? 'Best ' + b.s + ' (' + relTxt(b.rel) + '), ' + b.n + ' holes<br>' + esc(b.g) : ''}</small></button>`; }).join('')}</div>` : '<div class="plate box" style="margin-top:12px"><p style="margin:0">No stamps yet. Finish a round anywhere in the world to earn your first one.</p></div>'}`;
  $('#passBack').onclick = () => { Snd.play('back'); show('tour'); }; $('#passBody').querySelectorAll('#stamps button').forEach(b => { const [id, S] = L[+b.dataset.i]; TOUR.stamp(b.querySelector('canvas'), S, id); b.onclick = () => { Snd.play('hapSel'); show('tour'); tourAim(tourPinOf(id, S)); tourFly(); }; }); show('passport'); }
function finalBoard() { const ST = stampPassport(), SE = seasonFinish();
  if (!G.net) store.del(TKEY); const win = G.players[G.winner], s = SPR[win.name], npo = win.po.length;
  $('#finalBody').innerHTML = `<div class="head"><h2>${esc(CUP.title)} · final</h2><span class="muted">${esc(CUP.club)}</span></div>
    <div class="plate box"><div class="champ"><div class="hp" style="width:152px;height:212px;display:flex;align-items:flex-end;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#ffe28a,#f3a04a 60%,#c0602a);border:3px solid var(--gold);border-radius:6px">${MOOD[win.name] ? `<div class="mood big" role="img" aria-label="${esc(win.name)} celebrating"><i class="party" style="background-image:url(${moodSrc(win.name)})"></i></div>` : `<img src="${s.src}" alt="${esc(win.name)}" width="128" height="192" style="margin-bottom:8px;image-rendering:pixelated">`}</div>
    <div><div class="px">${esc(win.name)} wins ${esc(CUP.win)}</div><div style="font-size:22px">${regTotal(win)} strokes · ${relTxt(regTotal(win) - parThru(CUP.n))}${npo ? ` · won in sudden death (${npo} playoff hole${npo > 1 ? 's' : ''})` : ''}</div><div class="muted" style="font-size:19px">${G.net ? { YOU: 'That\'s you!', CPU: 'CPU golfer' }[win.tag] || 'Playing online' : win.human ? 'Human player ' + win.num : 'CPU golfer'}</div></div></div>${scoreTable(false)}${G.players.length > 1 ? moodRow(standings().filter(q => !q.win).map((q, k, L) => [q.p.name, k === 0 && L.length > 1 ? 2 : 3])) : ''}</div>${ST ? `<div class="plate box stampRow"><canvas id="fStamp"></canvas><div><div class="px">${ST.isNew ? 'New passport stamp!' : ST.pb ? 'New personal best!' : 'Stamped again'}</div><div>${esc(ST.S.name)}</div><div class="muted">${ST.count} course${ST.count === 1 ? '' : 's'} played · ${esc(TOUR.rank(ST.count))}</div></div></div>` : ''}
    ${SE ? SE.html : ''}<div class="finalAura"><button class="btn alt" id="fCopy" data-t="${esc(win.name + ' won ' + CUP.win + ' at ' + CUP.club + ': ' + regTotal(win) + ' strokes (' + relTxt(regTotal(win) - parThru(CUP.n)) + ')' + (npo ? ' in sudden death' : '') + '. GOLFFELLAS · worldtour.victorianuestra.com')}">Copy result</button></div>
    <div class="foot"><button class="btn alt" id="fTitle">World map</button>${SE ? `<button class="btn big" id="fRe">${SE.done ? 'Crown the champion' : 'Season standings'}</button>` : '<button class="btn alt" id="fSetup">New setup</button><button class="btn big" id="fRe">Rematch</button>'}</div>`;
  $('#fRe').onclick = () => { Snd.play('ui'); if (SE) { openSeason(); return; } startTournament(G.players.map(p => ({ name: p.name, human: p.human, num: p.num }))); }; $('#fCopy').onclick = e => { const b = e.currentTarget, t = b.dataset.t; Snd.play('ui'); const ok = () => { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy result'; }, 1600); }; try { navigator.clipboard.writeText(t).then(ok, () => { b.textContent = 'Copy failed'; }); } catch (err) { b.textContent = 'Copy failed'; } };
  if ($('#fField')) $('#fField').onclick = () => openInfo('Stop result', $('#sField').innerHTML);
  if (!SE) $('#fSetup').onclick = () => { Snd.play('ui'); openSetup(); };
  $('#fTitle').onclick = () => { Snd.play('ui'); show('tour'); }; if (ST) { TOUR.stamp($('#fStamp'), ST.S, ST.id); if (!settings.reduce) $('#fStamp').classList.add('thunk'); }
  if (G.net) netFinal(); show('final'); Snd.play('winner'); if (win.human) window.LIFE.party($('#finalBody .champ').parentNode, false);
}

/* ---------- PLAY ONLINE: everyone on their own phone (net.js is the wire) ----------
   One phone owns each golfer. It works out the shot and writes it down; the others play the same shot back. When the ball stops, the owner's result is what counts,
   and it carries the whole scorecard, so any phone can pick the round up from the last one. CPU golfers belong to the host's phone. */
const NETV = 1, NSES = 'gwt:net', NETMAX = 8; let netLink = (/[?&]room=([A-Za-z0-9]{5})\b/.exec(location.search) || [])[1] || null, netUi = { at: 'home', msg: '', bad: false, busy: false }, netKeep; // netKeep: the course this phone had saved before joining
if (netLink) try { history.replaceState(null, '', location.pathname); } catch (e) { }
const netR = () => window.NET && window.NET.R, netSeat = k => { const q = netR() && netR().seats[k], g = ROSTER[k]; return q && g && q.name === g.name && typeof q.uid === 'string' ? q : null; }, netMine = q => !!q && q.uid === window.NET.uid, netHere = q => !!q && q.uid in netR().on;
const netKeys = () => ROSTER.map((_, k) => k).filter(k => netSeat(k)), netMe = () => netKeys().find(k => netMine(netSeat(k)) && !netSeat(k).cpu), num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
function netSig() { let a = 7; const add = v => { a = (Math.imul(a, 31) + Math.round(v * 4)) | 0; }; HOLES.slice(CUP.base, CUP.base + CUP.n).forEach(h => { [h.par, ...h.tee, ...h.pin, ...h.bounds].forEach(add); }); return a; }
/* --- lobby --- */
function openOnline() { netUi = { at: 'home', msg: '', bad: false, busy: false }; show('online'); $('#online').scrollTop = 0; scrollTo(0, 0); netDraw(); }
function netSay(msg, bad) { Object.assign(netUi, { msg, bad: !!bad }); const m = $('#netMsg'); if (m) { m.textContent = msg; m.classList.toggle('bad', !!bad); } }
const netWhy = e => ({ none: 'No game with that code. Check it with whoever started it.', code: 'The code is 5 letters and numbers.', course: 'This phone could not match the host\'s course. Ask them to pick another one.', off: 'Online play is not set up yet.', version: 'Your game is out of date. Close it, open it again, then join.', empty: 'That course would not load on this phone. Try again.' })[e.message] || 'Could not reach the online server. Check your signal and try again.';
function netCfg() { const w = CUP.id === 'world', M = w && WM.M; return { v: NETV, cup: CUP.id, title: CUP.title, club: CUP.club, n: CUP.n, sig: netSig(), w: w ? { t: M.id[0], id: +M.id.slice(1), name: M.name, where: M.where, lat: M.lat, lon: M.lon, k: WM.k, span: WM.span, env: store.get(WENV, {})[M.id] || '' } : null }; }
async function netRun(fn) { if (netUi.busy) return; netUi.busy = true; netDraw(); try { await fn(); } catch (e) { console.warn(e); if (window.NET.R && !window.NET.R.ready) window.NET.leave(); netUi.busy = false; netUi.at = window.NET.R ? 'lobby' : 'home'; netDraw(); netSay(netWhy(e), true); return; } netUi.busy = false; netDraw(); }
function netHost() { show('online'); netUi = { at: 'home', msg: 'Opening a room…', bad: false, busy: false }; netRun(async () => { const R = await window.NET.create(netCfg()); netHook(R); window.NET.ready(true); netUi.at = 'lobby'; netUi.msg = ''; }); }
function netJoin(code) { netUi.msg = 'Looking for the game…'; netUi.bad = false; netRun(async () => { const R = await window.NET.open(code); netHook(R); await netLoad(); window.NET.ready(true); netUi.at = 'lobby'; netUi.msg = ''; if (R.state === 'play') netState(); }); }
function netHook(R) { R.cb = k => { if (k === 'gone') { const was = G.net; netExit(); if (!was || $('#game').classList.contains('on')) { openOnline(); netSay('The host closed the game.', true); } return; }
    if (G.net) { if (k === 'turn') netFeed(); else if (k === 'seats' || k === 'on') netSeats(); else if (k === 'state' && R.state === 'lobby') { netStop(); netUi.at = 'lobby'; show('online'); netDraw(); } netBar(); return; }
    if (k === 'cfg' && !R.isHost && R.ready) { netRun(async () => { window.NET.ready(false); await netLoad(); window.NET.ready(true); if (R.state === 'play') netState(); }); return; }
    if (k === 'state' || k === 'cfg') netState(); if (!G.net) netDraw(); };
  store.set(NSES, { code: R.code, at: Date.now() }); }
/* the host's course on this phone: same map data, same scenery, and a check that the holes came out the same */
const netLoad = async () => { const R = netR(); let c; do { c = R.cfg; await netCourse(); } while (c !== R.cfg); }; // the host may change it while we load
async function netCourse() { const R = netR(), c = R.cfg, w = c.w; if (c.v !== NETV) throw new Error('version'); if (CUP.id === c.cup && netSig() === c.sig && (!w || WM.M.id === w.t + w.id && (R.isHost || R.env === w.env))) return;
  if (c.cup !== 'world' || !w) { if (!HOME_CUPS.includes(c.cup)) throw new Error('course'); setCup(c.cup); if (netSig() !== c.sig) throw new Error('version'); return; }
  if (!/^[NWR]$/.test(w.t) || !Number.isInteger(w.id)) throw new Error('course'); const ref = { t: w.t, id: w.id, name: String(w.name || ''), where: String(w.where || ''), lat: num(w.lat), lon: num(w.lon) }, env = window.ENV.K[w.env] ? w.env : ''; if (netKeep === undefined) netKeep = store.get(WKEY, null);
  for (let k = 0; k < 2; k++) { if (WM && WM.M.id === ref.t + ref.id && !k) { worldSet(WM.M, num(w.k), w.span, env); } else { const M = await window.WORLD.load(ref, t => netSay(t)); netSay('Building the holes…'); await new Promise(r => setTimeout(r, 40)); if (!worldSet(M, num(w.k), w.span, env)) throw new Error('empty'); } setCup('world'); if (netSig() === c.sig) { R.env = w.env; return; } await window.WORLD.forget(ref); }
  throw new Error('course'); }
function netDraw() { const B_ = $('#netBody'); if (!B_ || !$('#online').classList.contains('on')) return; const R = netR(), msg = `<p id="netMsg" role="status" class="${netUi.bad ? 'bad' : ''}">${esc(netUi.msg)}</p>`, head = (t, b) => `<div class="head"><h2>${t}</h2><button class="btn alt" id="nBack">${b}</button></div>`, dis = netUi.busy ? ' disabled' : '';
  if (netUi.at !== 'lobby' || !R) { const S = store.get(NSES, null), was = S && Date.now() - S.at < 864e5 && window.NET.clean(S.code), typed = $('#netIn') ? $('#netIn').value : '';
    B_.innerHTML = `${head('Play online', 'Back')}<div class="plate box"><h3>Join a game</h3><label for="netIn" class="muted">Type the code your friend sent you</label><input id="netIn" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"${dis}><button class="btn big" id="nJoin" style="width:100%;margin-top:12px"${dis}>Join</button>${was ? `<button class="btn alt" id="nAgain" style="width:100%;margin-top:10px"${dis}>Back to game ${esc(was)}</button>` : ''}${msg}</div>
      <div class="plate box" style="margin-top:12px"><h3>Start a game</h3><p style="margin:0 0 12px">Pick any course and you get a code to send your friends. Everyone plays on their own phone, up to ${NETMAX} golfers.</p><button class="btn big" id="nNew" style="width:100%"${dis}>Pick a course</button></div>`;
    $('#netIn').value = typed; $('#netIn').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('#nJoin').click(); }; $('#nJoin').onclick = () => { Snd.play('ui'); netJoin($('#netIn').value); }; if (was) $('#nAgain').onclick = () => { Snd.play('ui'); netJoin(was); };
    $('#nNew').onclick = () => { Snd.play('hapSel'); modeMap('net'); }; $('#nBack').onclick = () => { Snd.play('back'); openModes(); }; return; }
  const me = netMe(), L = netKeys(), wait = Object.keys(R.on).filter(u => !R.on[u]).length, play = R.state === 'play', people = L.filter(k => !netSeat(k).cpu), hostK = L.find(k => netSeat(k).uid === R.host && !netSeat(k).cpu), hostN = hostK == null ? 'the host' : ROSTER[hostK].name, full = L.length >= NETMAX, open = k => { const q = netSeat(k); return play ? q && !q.cpu && !netHere(q) : !q && (me != null || !full); };
  const spans = CUP.id === 'world' ? worldSpans(WM.count).map(([id, l]) => [id, l, id === WM.span]) : HOME_CUPS.map(id => [id, CUPS[id].pick, id === CUP.id]), why = me == null ? 'Pick your golfer first' : L.length < 2 ? 'Waiting for another golfer' : wait ? 'Waiting for a phone to load the course' : '';
  B_.innerHTML = `${head(play ? 'Game in progress' : 'Your room', R.isHost ? 'Close room' : 'Leave')}<div class="plate box"><h3>Game code</h3><div class="netCode" role="img" aria-label="${R.code.split('').join(' ')}">${R.code.split('').map(c => `<b>${c}</b>`).join('')}</div><button class="btn alt" id="nShare" style="width:100%">Send the invite</button><p style="margin:12px 0 0">${esc(CUP.club)}<br><span class="muted">${CUP.n} holes</span></p>
    ${R.isHost && !play ? `<div class="seaOpt" style="margin-top:8px">${spans.map(([id, l, on]) => `<button class="opt cupb" data-span="${id}" aria-pressed="${on}"${dis}><b>${esc(l)}</b></button>`).join('')}</div>` : ''}${msg}</div>
    <div class="plate box" style="margin-top:12px"><h3>${me == null ? play ? 'Take over a golfer' : 'Pick your golfer' : 'Your golfer'}</h3><div class="seaCrew netPick">${ROSTER.map((g, k) => `<button data-k="${k}" aria-pressed="${k === me}"${k === me || open(k) && !dis ? '' : ' disabled'}><img src="${SPR[g.name].src}" alt=""><b>${esc(g.name)}</b></button>`).join('')}</div></div>
    <div class="plate box" style="margin-top:12px"><h3>Playing: ${L.length} of ${NETMAX}</h3><ul class="netL">${L.map(k => { const q = netSeat(k); return `<li><img src="${SPR[q.name].src}" alt=""><span>${esc(q.name)}</span><span>${q.cpu ? R.isHost && !play ? `<button class="btn alt" data-drop="${k}">Remove CPU</button>` : '<span class="tag cpu">CPU</span>' : k === me ? '<span class="tag hum">You</span>' : R.isHost && !play && !netHere(q) ? `<button class="btn alt" data-drop="${k}">Remove</button>` : `<span class="tag cpu">${!netHere(q) ? 'No signal' : R.on[q.uid] ? 'Ready' : 'Loading'}</span>`}</span></li>`; }).join('') || '<li>Nobody yet</li>'}</ul>${R.isHost && !play ? `<button class="btn alt" id="nCpu" style="width:100%;margin-top:10px"${full || L.length >= ROSTER.length ? ' disabled' : ''}>Add a CPU golfer</button>` : ''}</div>
    <div class="foot">${play ? `<button class="btn big" id="nWatch">${me == null ? 'Just watch' : 'Back to the round'}</button>` : R.isHost ? `<button class="btn big" id="nStart"${why || dis ? ' disabled' : ''}>${why || 'Tee off'}</button>` : `<p style="margin:0">Waiting for ${esc(hostN)} to tee off${people.length > 1 ? '' : '. Pick a golfer above'}</p>`}</div>`;
  const fail = () => netSay('That did not go through. Try again.', true), S = window.NET.seat, on = (q, f) => { const b = $(q); if (b) b.onclick = f; };
  on('#nBack', () => { Snd.play('back'); store.del(NSES); netExit(true); openOnline(); }); on('#nShare', netShare); on('#nWatch', () => { Snd.play('hapStart'); netBegin(); });
  B_.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => { const k = +b.dataset.k, old = netMe(); if (k === old) return; Snd.play('hapSel'); try { await S(k, { uid: window.NET.uid, name: ROSTER[k].name, cpu: false }); if (old != null && !play) await S(old, null); if (play) netBegin(); } catch (e) { netSay(ROSTER[k].name + ' was just taken. Pick another golfer.', true); } });
  B_.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { Snd.play('tick'); S(+b.dataset.drop, null).catch(fail); });
  on('#nCpu', () => { const free = ROSTER.filter((_, k) => !netSeat(k)), g = drawOne(free); Snd.play('hapSel'); S(ROSTER.indexOf(g), { uid: window.NET.uid, name: g.name, cpu: true }).catch(fail); });
  B_.querySelectorAll('[data-span]').forEach(b => b.onclick = () => { Snd.play('hapSel'); if (CUP.id === 'world') { worldSpan(b.dataset.span); setCup('world'); } else setCup(b.dataset.span); window.NET.setCfg(netCfg()).catch(fail); netDraw(); });
  on('#nStart', e => { e.currentTarget.disabled = true; Snd.play('hapStart'); const ord = netKeys().sort(() => Math.random() - .5), w = randWinds().slice(CUP.base, CUP.base + CUP.n).map(q => [q.mph, +q.dir.toFixed(3)]); window.NET.start(Object.assign(netCfg(), { ord, winds: w })).catch(fail); }); }
async function netShare(e) { const b = e.currentTarget, c = netR().code, url = location.origin + location.pathname + '?room=' + c, text = `Golf at ${CUP.club}. Game code ${c}`; Snd.play('ui'); if (navigator.share) try { await navigator.share({ title: 'GOLFFELLAS World Tour', text, url }); return; } catch (x) { if (x.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); b.textContent = 'Copied. Paste it in your chat'; } catch (x) { b.textContent = 'Tell them the code: ' + c; } }
/* --- the round --- */
function netState() { const R = netR(); if (!R || R.state !== 'play' || G.net || !R.ready) return; if (!Array.isArray(R.cfg.ord)) return; if (netMe() != null) netBegin(); else if ($('#online').classList.contains('on')) netDraw(); }
function netBegin() { const R = netR(), ord = (R.cfg.ord || []).filter((k, i, a) => Number.isInteger(k) && ROSTER[k] && a.indexOf(k) === i).slice(0, NETMAX); if (!ord.length) return; G.auto = !!G.debug.netAuto; G.ff = false; $('#bFF').setAttribute('aria-pressed', false);
  G.net = { starting: true, keys: ord, at: 0, shot: null, orig: store.get(NSES, {}).orig || {}, since: Date.now(), lost: {} }; let h = 0; startTournament(ord.map(k => ({ name: ROSTER[k].name, human: false, num: ++h }))); G.net.starting = false; $('#mPractice').hidden = true; netWho(); netAwake(); netBar(); if (R.log.some(q => q && q.t === 'end')) netSync(); }
function netWinds() { const W_ = netR().cfg.winds || []; for (let i = 0; i < CUP.n; i++) { const w = W_[i] || []; G.winds[CUP.base + i] = { mph: clamp(num(w[0], 5), 0, 40), dir: num(w[1]) }; } }
function netWho() { const N = G.net; G.players.forEach((p, i) => { const q = netSeat(N.keys[i]), me = netMine(q); p.human = me && !q.cpu; p.netCpu = me && !!q.cpu; p.tag = p.human ? 'YOU' : q && q.cpu ? 'CPU' : 'ONLINE'; }); }
const netNext = () => netR().log[G.net.at], netWaits = p => !p.human && !p.netCpu || !!netNext();
function netMyTurn() { try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { } Snd.play('start'); }
function netPush(d) { const N = G.net, R = netR(), k = N.keys[G.cur]; if (N.at !== R.log.length) { setTimeout(netSync, 0); return; } N.at++; window.NET.push(k, d).catch(e => { console.warn('turn refused', e); if (G.net === N) netSync(); }); } // refused: somebody else has this golfer now, so go back to what the room says
function netFire(p, kind) { const N = G.net; if (N.shot) return N.shot.s; const s = resolveShot(p, kind, M.P, M.e, G.aim, false); netPush({ t: 'shot', c: p.club, l: p.low ? 1 : 0, a: G.aim, g: G.tgt, m: G.puttMax, P: M.P, E: M.e, x: p.armed ? 1 : 0, s }); return s; }
function netShotOf(r) { const s = r.s || {}, o = s.putt ? { putt: true, yaw: num(s.yaw), v0: clamp(num(s.v0), 0, 60) } : { yaw: num(s.yaw), carry: clamp(num(s.carry, 1), .1, 500), T: clamp(num(s.T, 2), .3, 15), apex: clamp(num(s.apex, 1), .05, 200), curve: num(s.curve), keep: num(s.keep, .1), spin: clamp(num(s.spin), -1, 1), spinPow: num(s.spinPow) }; o.tag = /^(PURE|SLICE|HOOK|SHANK)$/.test(s.tag) ? s.tag : ''; o.special = SPECIAL[s.special] ? s.special : null; return o; }
/* the next shot in the room's list, played through the same meter and swing a CPU golfer uses */
function netFeed() { const N = G.net, p = curP(); if (!N || !p || G.phase !== 'aim' || N.shot) return; if (netSkip()) return; const R = netR(); while (netNext() && netNext().t === 'spin') N.at++; const r = netNext(); if (!r) return;
  if (r.t !== 'shot' || r.i !== N.keys[G.cur]) { console.warn('out of step', r.t, r.i); netSync(); return; }
  N.at++; N.shot = { s: netShotOf(r) }; p.human = false; p.armed = !!r.x; G.puttMax = clamp(num(r.m, G.puttMax), 1, 80); G.cpu = { net: true, wait: .2, club: clamp(Math.round(num(r.c)), 0, PT), low: !!r.l, yaw: num(r.a), tgt: num(r.g, 10), P: num(r.P), execP: clamp(num(r.P), 0, 1), execE: clamp(num(r.E), -.94, 1), voiced: true }; syncControls(); netBar(); }
function netSpin(dir) { if (!G.net.shot) netPush({ t: 'spin', d: dir, at: ball.t }); }
function netStep(dt) { G.acc = (G.acc || 0) + dt; const h = 1 / 120; while (G.acc >= h) { G.acc -= h; if (G.net.shot && !ball.spin) { const r = netNext(); if (r && r.t === 'spin' && ball.t >= num(r.at) - 1e-6) { G.net.at++; applySpin(r.d < 0 ? -1 : 1); } } stepBall(ball, h, COURSE, ballEvent); if (ball.mode === 'rest' || ball.mode === 'cup' || ball.t > 40) { G.acc = 0; break; } } } // whole steps only, so every phone rolls the same ball
function netHold() { const N = G.net; if (!N.shot) return false; while (netNext() && netNext().t === 'spin') N.at++; const r = netNext(); if (r) return false; return !netMine(netSeat(N.keys[G.cur])); }
function netRest() { const N = G.net, r = N.shot && netNext(); if (r && r.t === 'end') { ball.x = num(r.x, ball.x); ball.y = num(r.y, ball.y); ball.mode = r.m === 'cup' ? 'cup' : 'rest'; } }
function netSnap() { return { h: cupK(), po: G.po, o: G.order, p: G.players.map(p => [p.scores, p.pens, p.po, p.strokes, p.penNow, p.holed ? 1 : 0, p.teed ? 1 : 0, +p.x.toFixed(3), +p.y.toFixed(3), p.lie, p.specialUsed ? 1 : 0]) }; }
function netCard(s) { const n = G.players.length, ints = (a, m) => Array.isArray(a) ? a.slice(0, m).map(v => clamp(Math.round(num(v)), 0, 99)) : [], who = a => (Array.isArray(a) ? a : []).filter((i, k, L) => Number.isInteger(i) && i >= 0 && i < n && L.indexOf(i) === k); if (!s || !Array.isArray(s.p) || s.p.length !== n || !Number.isInteger(s.h) || s.h < 0 || s.h >= CUP.n) return false;
  s.p.forEach((q, i) => { const p = G.players[i]; if (!Array.isArray(q)) return; Object.assign(p, { scores: ints(q[0], CUP.n), pens: ints(q[1], CUP.n), po: ints(q[2], 40), strokes: clamp(Math.round(num(q[3])), 0, 99), penNow: clamp(Math.round(num(q[4])), 0, 99), holed: !!q[5], teed: !!q[6], x: num(q[7]), y: num(q[8]), lie: SURF[q[9]] ? q[9] : T.ROUGH, specialUsed: !!q[10], armed: false }); });
  const o = who(s.o); if (o.length) G.order = o; G.po = s.po && who(s.po.alive).length ? { round: Math.max(1, Math.round(num(s.po.round, 1))), alive: who(s.po.alive), out: (Array.isArray(s.po.out) ? s.po.out : []).filter(q => q && Number.isInteger(q.i) && q.i >= 0 && q.i < n).map(q => ({ i: q.i, r: num(q.r) })) } : null; return true; }
function netSettled() { const N = G.net, own = !N.shot || !netNext(); N.shot = null; if (own) { const d = { t: 'end', x: ball.x, y: ball.y, m: ball.mode === 'cup' ? 'cup' : 'rest', s: netSnap() }; netCard(d.s); netPush(d); } else { const r = netNext(); N.at++; if (r.t !== 'end' || r.s && r.s.h !== cupK() || !netCard(r.s)) setTimeout(netSync, 0); } }
/* fallen behind (screen was off, or just joined): go straight to the last finished shot */
const netEnds = () => netR().log.reduce((a, q, i) => q && q.t === 'end' && i >= G.net.at ? a.concat(i) : a, []);
function netSkip() { const N = G.net; if (N.starting || N.shot) return false; netWho(); const E = netEnds(); if (E.length < 3) return false; netSync(); return true; }
function netSync() { const N = G.net, R = netR(); if (!N || !R) return; let e = -1; R.log.forEach((q, i) => { if (q && q.t === 'end') e = i; }); N.shot = null; G.cpu = null; settledId = shotId; $('#bSkip').hidden = true; clearInterval(N.tick); const s = e >= 0 && R.log[e].s; N.at = e + 1;
  const h0 = G.holeIdx, r0 = G.po ? G.po.round : 0; if (e < 0) { N.starting = true; startTournament(G.players.map(p => ({ name: p.name, human: false, num: p.num }))); N.starting = false; netWho(); return; } if (!netCard(s)) return; netWho(); G.holeIdx = CUP.base + s.h; G.winner = -1; G.next = null; if (G.holeIdx !== h0 || r0 !== (G.po ? G.po.round : 0) || !COURSE) COURSE = buildCourse(G.holeIdx);
  if (!$('#game').classList.contains('on')) show('game'); layout(); G.cur = -1; G.relief = G.banner = G.react = G.pendingReact = null; G.phase = 'pre'; nextTurn(); if (curP()) aimCamTarget(true); syncControls(); netBar(); }
function netSeats() { const N = G.net, R = netR(), p = curP(); if (!N.shot) { const was = p && p.tag; netWho(); if (p && G.phase === 'aim' && p.tag !== was) { G.cpu = null; nextTurn(); } } if (R.isHost) netGive(); }
/* a golfer whose phone is gone: the host can hand the shots to the CPU, and gives the golfer back when the phone returns */
function netTake(k) { const N = G.net, q = netSeat(k); if (!q || q.cpu || netHere(q)) return; N.orig[k] = q.uid; store.set(NSES, Object.assign(store.get(NSES, {}), { orig: N.orig })); window.NET.seat(k, { uid: window.NET.uid, name: q.name, cpu: true }).catch(() => { }); }
function netGive() { const N = G.net, R = netR(); for (const k in N.orig) { if (!(N.orig[k] in R.on) || !netSeat(k)) continue; if (N.keys[G.cur] === +k && ['power', 'return', 'swing', 'flight', 'result'].includes(G.phase)) continue; const u = N.orig[k]; delete N.orig[k]; store.set(NSES, Object.assign(store.get(NSES, {}), { orig: N.orig })); window.NET.seat(+k, { uid: u, name: ROSTER[k].name, cpu: false }).catch(() => { }); } }
function netBar() { let b = $('#netBar'); const N = G.net, R = netR(); if (!N || !R) { if (b) b.hidden = true; return; } if (!b) { b = document.createElement('div'); b.id = 'netBar'; b.setAttribute('role', 'status'); $('#stage').appendChild(b); }
  let t = '', act = null; const p = curP(), k = N.keys[G.cur], q = p && netSeat(k), idle = p && (G.phase === 'aim' && !G.cpu && netWaits(p) || G.phase === 'flight' && netHold() && (ball.mode === 'rest' || ball.mode === 'cup'));
  if (!R.conn) t = 'No signal. Reconnecting…'; else if (idle && q) { const gone = !netHere(q); if (!gone) N.lost[k] = 0; else if (!N.lost[k]) N.lost[k] = Date.now(); if (gone && Date.now() - N.lost[k] > 6000) { t = (q.cpu ? 'The host' : p.name) + ' lost signal'; if (R.isHost && !q.cpu) act = k; } else if (!q.cpu && G.phase === 'aim' && Date.now() - N.since > 4000) t = p.name + ' is lining it up'; } if (!idle) N.since = Date.now();
  const key = t + '|' + act; if (b.dataset.k !== key) { b.dataset.k = key; b.innerHTML = `<span>${esc(t)}</span>${act != null ? '<button class="btn">Let the CPU play</button>' : ''}`; if (act != null) b.querySelector('button').onclick = () => { Snd.play('ui'); netTake(act); }; } b.hidden = !t; }
setInterval(() => { if (!G.net) return; if (netR() && netR().isHost) netGive(); netBar(); }, 700);
let netLock = null; async function netAwake() { try { if (G.net && navigator.wakeLock && document.visibilityState === 'visible') netLock = await navigator.wakeLock.request('screen'); } catch (e) { } } document.addEventListener('visibilitychange', netAwake); // waiting on friends shouldn't put the phone to sleep
function netNextSoon() { const N = G.net, b = $('#hNext'), t0 = b.textContent; let n = 12; clearInterval(N.tick); const go = () => { b.textContent = `${t0} (${n})`; }; go(); N.tick = setInterval(() => { if (G.net !== N || !b.isConnected || !$('#hole').classList.contains('on')) { clearInterval(N.tick); return; } if (--n <= 0) { clearInterval(N.tick); advance(); } else go(); }, 1000); }
function netFinal() { const R = netR(), re = $('#fRe'), su = $('#fSetup'); if (su) su.remove(); $('#fTitle').textContent = 'Leave game'; $('#fTitle').onclick = () => { Snd.play('ui'); netLeave(true); }; if (R && R.isHost) { re.textContent = 'Play again'; re.onclick = () => { Snd.play('ui'); re.disabled = true; window.NET.again().catch(() => { re.disabled = false; }); }; } else { re.textContent = 'Waiting for the host'; re.disabled = true; } }
function netStop() { const N = G.net; if (!N) return; clearInterval(N.tick); $('#mPractice').hidden = false; G.net = null; G.phase = 'idle'; G.cpu = null; G.players = []; G.cur = -1; G.auto = false; closeOv(); netBar(); try { if (netLock) netLock.release(); } catch (e) { } netLock = null; }
function netExit(close) { netStop(); if (window.NET) window.NET.leave(close); if (netKeep !== undefined) { const K = netKeep; netKeep = undefined; setCup('nine'); if (K) store.set(WKEY, K); else store.del(WKEY); delete CUPS.world; WM = null; } }
function netLeave(done) { if (done) store.del(NSES); netExit(done && netR() && netR().isHost); openOnline(); }


/* ---------- practice ---------- */
function calibrate() { // ?calibrate: Pablo on The Wash tee with Lil Jesse, a cart, a tee block and the ball lined up at one depth
  startTournament([{ name: 'Pablo', human: true, num: 1 }]); G.practice = { hole: 0, back: null }; G.calib = true; document.body.classList.add('calib'); G.fly = 99; endFlyover(); G.react = null; G.pendingReact = null;
}
let pracHole = null, pracGo = null;
function pracOpen() { const c = courseNow(); $('#hpList').innerHTML = c.holes.map(i => `<button class="opt" data-h="${i}"><b>${HOLES[i].n} · ${esc(titleCase(HOLES[i].name))}</b><small>Par ${HOLES[i].par} · ${Math.round(toYd(Math.hypot(HOLES[i].pin[0], HOLES[i].pin[1])))} yd</small></button>`).join(''); $('#hpList').querySelectorAll('button').forEach(b => b.onclick = () => { Snd.play('ui'); pracHole = +b.dataset.h; $('#ovHoles').classList.remove('on'); pracGo(); }); $('#ovHoles').classList.add('on'); }
function startPractice() {
  const src = curP() && curP().human ? curP() : G.players.find(q => q.human) || G.players[0]; saveTournament();
  G.practice = { hole: G.holeIdx, back: store.get(TKEY, null) }; G.po = null;
  G.players = [newPlayer({ name: src.name, human: true, num: 1 })]; G.order = [0]; closeOv(); $('#bReset').hidden = false; $('#mExitPr').hidden = false; $('#mPractice').hidden = true;
  COURSE = buildCourse(G.holeIdx); practiceReset();
}
function practiceReset() {
  const p = G.players[0]; Object.assign(p, { strokes: 0, penNow: 0, holed: false, teed: false, lie: T.TEE, specialUsed: false, armed: false }); [p.x, p.y] = hole().tee; p.prevX = p.x; p.prevY = p.y;
  G.phase = 'pre'; G.banner = null; G.relief = null; nextTurn(); aimCamTarget(true); banner('PRACTICE', 'RESET ANY TIME. NOTHING COUNTS', 1.4, '#7dd8ff');
}
function exitPractice() { const b = G.practice && G.practice.back; G.practice = null; $('#bReset').hidden = true; $('#mExitPr').hidden = true; $('#mPractice').hidden = false; closeOv(); if (b) resumeTournament(b); else show('modes'); }

/* ---------- crew voices + reactions (fictional lines, played sparingly) ---------- */
const VOICE = {
  'Big Jesse': { on: 'bigDrive', pose: 'grin', lines: ["That'll play.", 'Somebody go find that.', 'Grip it and grin.'] },
  'Brandon': { on: 'fairway', pose: 'calm', lines: ['Right where I wanted it.', 'Threaded it.', 'Fairway. Boring. Perfect.'] },
  'Load': { on: 'pure', pose: 'huge', lines: ['You see where that landed?', 'CAUGHT IT CLEAN!', 'Load it up!'] },
  'Eric': { on: 'good', pose: 'calm', lines: ['Had to make it look easy.', 'Smooth.', 'Like I drew it up.'] },
  'Weezy': { on: 'chipin', pose: 'grin', lines: ['Still counts.', "Heh. Don't need a putter.", 'Still counts, boys.'] },
  'Lil Jesse': { on: 'scramble', pose: 'shaka', lines: ['Planned the whole thing.', 'Scrambler life.', 'Never in doubt.'] },
  'Max': { on: 'lip', pose: 'fist', lines: ['That was IN.', 'How is that not in?!', 'That cup moved.'] },
  'Matt': { on: 'kick', pose: 'cheers', lines: ['That deserves a cold one.', "I'll take that bounce. And a beer.", 'Cheers to the cart path.'] },
  'Pablo': { on: 'range', pose: 'scope', lines: ["Front edge is {d}. We're good.", '{d} to the front. Easy carry.', "Carry's {c}. We're good."] },
  'Jerald': { on: 'lead', pose: 'fist', lines: ["What's the leaderboard say now?", 'Check the board.', 'Pressure? Never heard of her.'] },
  'Allen': { on: 'digout', pose: 'calm', lines: ["That'll do.", 'Rough? What rough?', 'Had plenty of lie.'] },
  'Christian': { on: 'stuck', pose: 'shaka', lines: ['Stuck it.', 'Shaka for that one.', 'Right where I was looking.'] },
  'Joel': { on: 'longputt', pose: 'fist', lines: ['Read it all the way.', 'Saw the whole line.', 'Good from there.'] },
  'Zach': { on: 'bigDrive', pose: 'huge', lines: ['Still going.', 'Lights out.', "Don't wait up for that one."] },
  'Curtis': { on: 'stuck', pose: 'fist', lines: ['That had a chance.', 'Somebody check the cup.', 'I live for par 3s.'] }
};
function say(p, on, vars = {}) {
  if (settings.optVoice === false) return false;
  const v = VOICE[p.name]; if (!v || v.on !== on || G.practice && on !== 'range') return false;
  G.voiced = G.voiced || new Set(); G.saidCount = G.saidCount || {}; const n = G.saidCount[p.name] || 0;
  if (G.voiced.has(p.name)) return false;                                   // once per golfer per hole
  if (G.lastLineShot != null && (G.shotCount || 0) - G.lastLineShot < 2 && on !== 'range') return false; // let a couple of shots breathe
  if (n > 0 && Math.random() > .6) return false;                            // after the first, only sometimes
  let line = n === 0 ? v.lines[0] : v.lines[1 + Math.floor(Math.random() * (v.lines.length - 1))];
  if (on === 'range' && vars.d == null) line = v.lines[2]; line = line.replace('{d}', vars.d).replace('{c}', vars.c);
  G.voiced.add(p.name); G.saidCount[p.name] = n + 1; G.lastLineShot = G.shotCount || 0;
  G.react = { name: p.name, text: line, pose: v.pose, t: 0, life: 2.6 }; if (v.pose === 'huge') shake(3); return true;
}
function reactToShot(p) {
  const b = ball, t = typeAt(p.x, p.y), par = hole().par, good = [T.FAIR, T.GREEN, T.FRINGE].includes(t) && !G.lastPen;
  if (p.holed && b.mode === 'cup') {
    if (G.shotKind === 'chip' || (G.shotKind !== 'putt' && p.prevLie !== T.GREEN)) say(p, 'chipin');
    if (G.shotKind === 'putt' && G.shotFrom >= yd(5)) say(p, 'longputt');
    if (p.scr && p.strokes <= par) say(p, 'scramble');
    if (!G.po) { const mine = regTotal(p) + p.strokes, others = activeIdx().map(i => G.players[i]).filter(q => q !== p).map(q => regTotal(q) + q.strokes), before = regTotal(p) + p.strokes - 1;
      if (others.length && others.every(o => mine < o) && !others.every(o => before < o)) say(p, 'lead'); else if (others.length && others.every(o => mine < o) && cupK() > 0) say(p, 'lead'); }
    return;
  }
  if (b.lipOut && !p.holed) say(p, 'lip');
  if (p.prevLie === T.ROUGH && G.shotKind === 'full' && good) say(p, 'digout');
  if (t === T.GREEN && G.shotKind !== 'putt' && G.shotFrom >= yd(40) && pinDistP(p) < yd(5)) say(p, 'stuck');
  if ((b.banked || b.hit || b.pathHit) && good) say(p, 'kick');
  const carry = b.land ? Math.hypot(b.land[0] - p.prevX, b.land[1] - p.prevY) : 0;
  if (G.shotTag === 'PURE' && G.shotClub <= 1) say(p, 'pure');
  if (G.shotClub === 0 && carry >= yd(225) && (t === T.FAIR || t === T.HARD)) say(p, 'bigDrive');
  if (G.shotTee && (cupK() >= 1 || G.mode) && t === T.FAIR) say(p, 'fairway');
  if ((t === T.GREEN && G.shotFrom >= yd(60)) || (G.shotTag === 'PURE' && G.shotClub >= 1 && G.shotClub <= 3 && good)) say(p, 'good');
}
function frontDist(p, yaw, maxD) { // first green texel along a line
  if (typeAt(p.x, p.y) === T.GREEN) return null; const dx = Math.sin(yaw), dy = Math.cos(yaw);
  for (let d = yd(1); d <= maxD + yd(25); d += .45) if (typeAt(p.x + dx * d, p.y + dy * d) === T.GREEN) return d; return null;
}
function pabloCheck(p) {
  if (p.name !== 'Pablo' || shotKind(p) !== 'full' || G.tgt < yd(90)) return;
  const e = estimate(), fd = frontDist(p, G.aim, G.tgt); say(p, 'range', { d: fd != null ? Math.round(toYd(fd)) : null, c: Math.round(toYd(e.carry)) });
}
function shake(a) { if (!settings.reduce) G.shake = Math.max(G.shake || 0, a); }
function drawReact() {
  const r = G.react; if (!r || isPort()) return; const s = SPR[r.name]; if (!s) return; const a = clamp(r.t / .15, 0, 1) * clamp((r.life - r.t) / .3, 0, 1), mv = settings.reduce ? 0 : 1;
  ctx.globalAlpha = a; const w = 214, h = 64, x = 6, y = 62; plate(x, y, w, h);
  const ph = r.t * 9, jump = mv * ({ huge: Math.abs(Math.sin(ph)) * 6, fist: Math.max(0, Math.sin(ph)) * 3, grin: Math.abs(Math.sin(ph * .7)) * 2, shaka: 0, cheers: Math.abs(Math.sin(ph * .5)) * 1.5, calm: 0, scope: 0 }[r.pose] || 0);
  const hx = x + 6, hy = y + h - 4 - s.half.height - Math.round(jump); ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, 56, h - 2); ctx.clip();
  ctx.fillStyle = '#e07a44'; ctx.fillRect(x + 1, y + 1, 56, h - 2); ctx.fillStyle = '#6aa93a'; ctx.fillRect(x + 1, y + h - 12, 56, 11);
  ctx.drawImage(s.half, hx + Math.round((44 - s.half.width) / 2), hy);
  const ix = hx + 36, iy = hy + 12 - Math.round(mv * Math.sin(ph) * 2);
  if (r.pose === 'fist' || r.pose === 'huge') { ctx.fillStyle = '#c98a5a'; ctx.fillRect(ix, iy, 5, 5); ctx.fillStyle = '#8a5a3a'; ctx.fillRect(ix, iy + 4, 5, 1); }
  if (r.pose === 'shaka') { const wv = mv ? Math.round(Math.sin(ph * 1.5)) : 0; ctx.fillStyle = '#c98a5a'; ctx.fillRect(ix + wv, iy + 2, 4, 3); ctx.fillRect(ix - 2 + wv, iy, 2, 2); ctx.fillRect(ix + 4 + wv, iy + 4, 2, 2); }
  if (r.pose === 'cheers') { ctx.fillStyle = '#d8dce8'; ctx.fillRect(ix, iy, 4, 6); ctx.fillStyle = '#c42a1a'; ctx.fillRect(ix, iy + 2, 4, 2); }
  if (r.pose === 'scope') { ctx.fillStyle = '#1b1b22'; ctx.fillRect(ix - 2, iy - 2, 8, 5); ctx.fillStyle = '#7ab0d8'; ctx.fillRect(ix - 1, iy - 1, 2, 2); ctx.fillRect(ix + 3, iy - 1, 2, 2); }
  ctx.restore();
  txt(r.name.toUpperCase(), x + 62, y + 6, 8, '#ff8a3d'); const words = r.text.split(' '), lines = ['']; for (const wd of words) { if ((lines[lines.length - 1] + ' ' + wd).trim().length > 18) lines.push(wd); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + wd).trim(); }
  lines.slice(0, 4).forEach((l, i) => txt(l, x + 62, y + 19 + i * 11, 8, '#fff')); ctx.globalAlpha = 1;
}
function drawRangefinder(p) {
  const e = estimate(), L = projG(e.land[0], e.land[1]); if (!L) return; const R = 66;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(L.x, L.y, R, 0, Math.PI * 2, true); ctx.fillStyle = 'rgba(8,10,16,.86)'; ctx.fill('evenodd');
  ctx.strokeStyle = '#1b1b22'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(L.x, L.y, R, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,60,40,.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L.x - 20, L.y); ctx.lineTo(L.x - 5, L.y); ctx.moveTo(L.x + 5, L.y); ctx.lineTo(L.x + 20, L.y); ctx.moveTo(L.x, L.y - 20); ctx.lineTo(L.x, L.y - 5); ctx.moveTo(L.x, L.y + 5); ctx.lineTo(L.x, L.y + 20); ctx.stroke();
  ctx.strokeRect(Math.round(L.x) - 3, Math.round(L.y) - 3, 7, 7); ctx.restore();
  const hh = hole(), el = toFt(gz(e.land[0], e.land[1]) - gz(p.x, p.y)), fd = frontDist(p, G.aim, G.tgt), pin = pinDistP(p);
  const rows = [['CARRY', toYd(e.carry).toFixed(1) + ' YD'], ['ELEV', (el >= 0 ? '+' : '') + el.toFixed(1) + ' FT'], ['FRONT', fd != null ? toYd(fd).toFixed(1) + ' YD' : '--'], ['PIN', toYd(pin).toFixed(1) + ' YD']];
  const bx = clamp(Math.round(L.x + R + 8), 4, W - 124), by = clamp(Math.round(L.y - 30), 4, H - 60); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 4, by - 4, 124, 54);
  G.rangeRows = rows; rows.forEach(([k, v], i) => { txt(k, bx, by + i * 12, 8, '#ff5a3a', 'left', null); txt(v, bx + 116, by + i * 12, 8, '#ff8a5a', 'right', null); });
  txt('RANGEFINDER · R TO CLOSE', W / 2, OY + PH - 58, 8, '#ff8a5a', 'center');
}
function makeLedge(v) { // weathered sandstone: rounded slabs lit from the west, darker undercut
  const [c, x] = cv(48, 24), base = v ? hex('#c8703a') : hex('#b45e30'), col = k => `rgb(${base.map(q => clamp(q * k, 0, 255) | 0).join(',')})`;
  const slab = (cx, cy, rw, rh) => { for (let j = -rh; j <= rh; j++) { const w = Math.round(rw * Math.sqrt(1 - (j / (rh + .5)) ** 2)); for (let i = -w; i <= w; i++) {
      const k = 1 + (-i / rw * .25) + (-j / rh * .3) + (hash2(cx + i, cy + j) - .5) * .12; x.fillStyle = col(j === -rh ? 1.35 : k); x.fillRect(cx + i, cy + j, 1, 1); } }
    x.fillStyle = col(.55); x.fillRect(cx - Math.round(rw * .8), cy + rh, Math.round(rw * 1.6), 1); };
  const n = 4 + (v ? 1 : 0); for (let i = 0; i < n; i++) { const cx = 6 + Math.round(i * 36 / (n - 1)) + Math.round((hash2(i, v) - .5) * 4), rw = 5 + Math.round(hash2(v, i) * 4), rh = 3 + Math.round(hash2(i + 3, v) * 3); slab(cx, 22 - rh - 1, rw, rh); }
  for (let i = 0; i < n - 1; i++) { const cx = 11 + Math.round(i * 28 / Math.max(1, n - 2)), rw = 4 + Math.round(hash2(i + 9, v) * 3), rh = 3; slab(cx, 12 - Math.round(hash2(i, 5 + v) * 3), rw, rh); }
  x.fillStyle = col(.7); for (let i = 0; i < 10; i++) x.fillRect(Math.floor(hash2(i, 77 + v) * 44) + 2, 14 + Math.floor(hash2(77 + v, i) * 8), 2, 1);
  return c; }
function makeShrub(v) { const [c, x] = cv(30, 20), cols = [['#9aa83a', '#c8d060', '#5f6a22'], ['#7a9a3a', '#a8c45a', '#4a5f22'], ['#b0a840', '#e0d070', '#6a6022']][v];
  const blob = (cx, cy, r, col) => { x.fillStyle = col; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j) * 1.4); x.fillRect(cx - w, cy + j, w * 2, 1); } };
  blob(15, 12, 7, cols[2]); blob(14, 11, 6, cols[0]); blob(9, 13, 4, cols[0]); blob(21, 13, 4, cols[0]); blob(12, 8, 3, cols[1]); blob(8, 11, 2, cols[1]);
  for (let i = 0; i < 18; i++) { const px = 4 + Math.floor(hash2(i, v) * 22), py = 5 + Math.floor(hash2(v, i) * 12); x.fillStyle = hash2(i, 9) < .5 ? cols[1] : cols[2]; if (x.getImageData(px, py, 1, 1).data[3]) x.fillRect(px, py, 1, 1); }
  x.fillStyle = '#5a3d26'; x.fillRect(14, 17, 2, 3); return c; }
function makeJoshua(v) { // Joshua tree: shaggy trunk forking into spiky pom-pom heads
  const [c, x] = cv(34, 42), B = [[[17, 41, 17, 26], [17, 27, 9, 17], [17, 26, 25, 15], [9, 17, 6, 9], [9, 18, 14, 10], [25, 15, 29, 8]], [[16, 41, 17, 24], [17, 25, 25, 18], [17, 24, 13, 12], [25, 18, 27, 10], [13, 14, 7, 9]], [[18, 41, 17, 28], [17, 28, 8, 21], [17, 28, 19, 14], [19, 18, 27, 13], [8, 21, 7, 14], [19, 14, 16, 7]]][v];
  for (const [x0, y0, x1, y1] of B) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const px = Math.round(lerp(x0, x1, i / n)), py = Math.round(lerp(y0, y1, i / n)), w = y0 > 38 ? 4 : 3; x.fillStyle = i % 3 ? '#7a5c3e' : '#5a4028'; x.fillRect(px - 1, py, w, 1); x.fillStyle = '#a07c54'; x.fillRect(px - 1, py, 1, 1); } }
  const ends = B.filter(([, , a, b]) => !B.some(q => Math.abs(q[0] - a) < 2 && Math.abs(q[1] - b) < 3));
  for (const [, , ex, ey] of ends) for (let a = 0; a < 20; a++) { const t = a / 20 * Math.PI * 2, L = a % 2 ? 6 : 4; for (let r = 1; r <= L; r++) { x.fillStyle = Math.sin(t) > .35 ? '#3f5a2a' : r > L - 2 ? '#a9c25e' : '#6f8f3c'; x.fillRect(Math.round(ex + Math.cos(t) * r), Math.round(ey + Math.sin(t) * r * .85), 1, 1); } }
  return c; }
const HSPR = {}; function envHouse(v) { const E = hole().env, st = E && E.house; if (!st || st === 'stucco') return ART.house[v]; return HSPR[st + v] || (HSPR[st + v] = makeHouse(v, window.ENV.HOUSE[st])); }
function makeHouse(v, H) { // back of a tract home over a block wall: stucco, tile roof, slider and windows
  const [c, x] = cv(78, 46), wall = (H ? H[0] : ['#e0c8a4', '#d8b48c', '#e8dcc8', '#cfb8a0'])[v], wallD = (H ? H[1] : ['#c0a480', '#b89068', '#c8b8a0', '#a89078'])[v], roof = (H ? H[2] : ['#b8583a', '#8a6a5e', '#c06a40', '#7a6470'])[v], roofL = (H ? H[3] : ['#d87a50', '#a88878', '#dc8a58', '#988490'])[v], roofD = (H ? H[4] : ['#8a3c28', '#64483e', '#90482a', '#54424e'])[v], R = (a, b, w, h, f) => { x.fillStyle = f; x.fillRect(a, b, w, h); };
  const two = v % 2 === 0; if (two) { R(16, 9, 44, 14, wall); R(16, 9, 2, 14, wallD); for (let i = 0; i < 8; i++) { R(20 - i, 1 + i, 36 + i * 2, 1, i % 3 === 2 ? roofD : roof); R(20 - i, 1 + i, 3, 1, roofL); } R(13, 9, 50, 1, roofD); [[22, 13], [46, 13]].forEach(([a, b]) => { R(a - 1, b - 1, 11, 8, '#f4ecdc'); R(a, b, 9, 6, '#4a6a86'); R(a, b, 9, 2, '#8ab4cc'); R(a + 4, b, 1, 6, '#f4ecdc'); }); }
  R(6, 26, 66, 16, wall); R(6, 26, 2, 16, wallD); for (let i = 0; i < 7; i++) { const y = 19 + i; R(9 - i, y, 60 + i * 2, 1, i % 3 === 2 ? roofD : roof); for (let k = 9 - i + (i % 2) * 2; k < 68 + i; k += 4) R(k, y, 1, 1, roofL); } R(2, 26, 74, 1, roofD); if (two) R(16, 19, 44, 1, wallD);
  R(12, 29, 11, 6, '#f4ecdc'); R(13, 30, 9, 4, '#4a6a86'); R(13, 30, 9, 1, '#8ab4cc'); R(34, 28, 14, 9, '#f4ecdc'); R(35, 29, 12, 8, '#3a5670'); R(35, 29, 12, 2, '#7aa6c0'); R(41, 29, 1, 8, '#f4ecdc'); R(56, 29, 10, 6, '#f4ecdc'); R(57, 30, 8, 4, '#4a6a86');
  R(0, 35, 78, 7, (H ? H[5] : '#b8a48c')); R(0, 35, 78, 1, (H ? H[6] : '#dccab0')); for (let k = 0; k < 78; k += 6) { R(k, 36, 1, 3, (H ? H[7] : '#96826c')); R(k + 3, 39, 1, 3, (H ? H[7] : '#96826c')); } R(0, 38, 78, 1, (H ? H[7] : '#a08c74')); // planted front: a dark footing with a hedge growing over the wall
  R(0, 41, 78, 5, '#33401f'); for (let k = 0; k < 78; k += 5) { const h = 4 + Math.floor(hash2(k, v + 3) * 5), y = 45 - h; R(k, y, 6, h, '#3f6a2a'); R(k, y, 5, Math.max(1, h - 3), '#5f9238'); R(k + 1, y, 2, 1, '#8fc04a'); } R(0, 45, 78, 1, '#24301a'); return c; }
function makeOcotillo() { const [c, x] = cv(16, 30); [[8, 0], [4, 3], [12, 2], [2, 8], [14, 7]].forEach(([tx, ty], i) => { for (let y = ty; y < 29; y++) { const px = Math.round(lerp(tx, 8, (y - ty) / (29 - ty))); x.fillStyle = y % 3 ? '#5a6a2a' : '#7a8a3a'; x.fillRect(px, y, 1, 1); }
  x.fillStyle = '#ff3a1a'; x.fillRect(tx - 1, ty, 2, 3); x.fillStyle = '#ff8a3a'; x.fillRect(tx, ty, 1, 1); }); return c; }
function makeCulvert() { const [c, x] = cv(52, 20); x.fillStyle = '#9a8a74'; x.fillRect(0, 4, 52, 16); for (let r = 0; r < 4; r++) for (let b = 0; b < 7; b++) { x.fillStyle = (r + b) % 2 ? '#b8a68a' : '#a8967a'; x.fillRect(b * 8 - (r % 2) * 4, 5 + r * 4, 7, 3); }
  x.fillStyle = '#c8b898'; x.fillRect(0, 2, 52, 3); x.fillStyle = '#7c766c'; x.fillRect(0, 1, 52, 1);
  x.fillStyle = '#2a1a14'; x.beginPath(); x.moveTo(17, 20); x.arc(26, 20, 9, Math.PI, 0); x.fill(); x.fillStyle = '#5a4a3a'; x.fillRect(17, 19, 18, 1); return c; }
function makeMarker() { const [c, x] = cv(18, 15); x.fillStyle = '#d8b88a'; x.fillRect(0, 1, 18, 14); x.fillStyle = '#f0d8a8'; x.fillRect(0, 1, 18, 3); x.fillRect(0, 1, 2, 14); x.fillStyle = '#e0761a'; x.fillRect(0, 8, 18, 3); x.fillStyle = '#b86010'; x.fillRect(14, 8, 4, 3); x.fillStyle = '#a8865a'; x.fillRect(14, 4, 4, 11); x.fillStyle = '#8a6a44'; x.fillRect(0, 14, 18, 1); return c; } // 0.36 x 0.30 m tee block
function makeFence() { const [c, x] = cv(32, 16); x.fillStyle = '#9a9aa4'; x.fillRect(0, 0, 32, 1); x.fillRect(0, 0, 1, 16); x.fillRect(31, 0, 1, 16);
  for (let i = -16; i < 32; i += 4) for (let j = 0; j < 16; j++) { const a = i + j, b = i + 16 - j; if (a >= 0 && a < 32) { x.fillStyle = 'rgba(200,200,210,.55)'; x.fillRect(a, j, 1, 1); } if (b >= 0 && b < 32) { x.fillStyle = 'rgba(160,160,175,.55)'; x.fillRect(b, j, 1, 1); } } return c; }
const TRUCK_COLS = ['#c42a1a', '#e8e2d2', '#2f5a8a', '#3a3a40', '#b08a3a', '#6a8a4a'];
function makeTruckSide(v) { const [c, x] = cv(48, 22), col = TRUCK_COLS[v % TRUCK_COLS.length];
  x.fillStyle = col; x.fillRect(2, 9, 44, 8); x.fillRect(22, 2, 16, 8); x.fillStyle = '#7ab0d8'; x.fillRect(25, 4, 10, 5); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(2, 9, 44, 1);
  x.fillStyle = '#1a1a1a'; x.fillRect(6, 15, 8, 7); x.fillRect(32, 15, 8, 7); x.fillStyle = '#9a9aa0'; x.fillRect(9, 17, 2, 2); x.fillRect(35, 17, 2, 2); x.fillStyle = '#ffe9a0'; x.fillRect(45, 11, 2, 2); return c; }

const BL = { on: false };
function updateBacklot() { } function drawBacklot() { }
const walkHold = {}; const hideDlg = () => { }, openLot = () => { }, startBacklot = () => { }, bubble = () => { };
/* ---------- hit effects: PVFX pixel sheets (CC0, from Doopie Quest) + particle bursts (after Space Mission) ---------- */
let VFX = {};
async function loadVfx() {
  try { const j = await fetch('vfx/vfx.json').then(r => r.json());
    await Promise.all(Object.entries(j.fx).map(([k, f]) => new Promise(res => { const img = new Image(); img.onload = () => { VFX[k] = Object.assign({ img }, f); res(); }; img.onerror = res; img.src = 'vfx/' + f.file; })));
    const L = await window.LIFE.ready; if (L) for (const k of ['pfxSplash', 'fireA', 'fireB']) { const f = L.fx[k], img = new Image(); img.onload = () => { VFX[k] = Object.assign({ img }, f); }; img.src = f.file; }
  } catch (e) { console.warn('effects pack missing', e); }
}
const FX = [], PARTS = []; for (let i = 0; i < 360; i++) PARTS.push({ on: false }); let partHead = 0;
function fx(key, x, y, z, o = {}) { if (!VFX[key]) return; FX.push(Object.assign({ key, x, y, z, t: 0, scale: 1, add: false, life: null }, o)); }
function emit(x, y, z, vx, vy, vz, life, size, color, grav = GRAV) { const p = PARTS[partHead]; partHead = (partHead + 1) % PARTS.length; Object.assign(p, { on: true, x, y, z, vx, vy, vz, life, max: life, size, color, grav }); }
function burst(x, y, z, n, colors, speed, up, size, life, grav) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = speed * (.35 + Math.random() * .65);
    emit(x, y, z + .05, Math.cos(a) * s, Math.sin(a) * s, up * (.5 + Math.random() * .7), life * (.6 + Math.random() * .6), size * (.6 + Math.random() * .8), colors[i % colors.length], grav); }
}
function updateFx(dt) {
  for (let i = FX.length - 1; i >= 0; i--) { const f = FX[i], v = VFX[f.key]; if (!v) { FX.splice(i, 1); continue; } f.t += dt; const fr = Math.floor(f.t * 1000 / v.ms); if (f.life != null ? f.t > f.life : (!v.loop && fr >= v.frames)) FX.splice(i, 1); }
  for (const p of PARTS) { if (!p.on) continue; p.life -= dt; if (p.life <= 0) { p.on = false; continue; } p.vz -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const g = gz(p.x, p.y); if (p.z < g) { p.z = g; p.vz *= -.25; p.vx *= .6; p.vy *= .6; } }
}
function drawFx() {
  for (const p of PARTS) { if (!p.on) continue; const q = proj(p.x, p.y, p.z); if (!q) continue; const s = clamp(p.size * q.s, 1, 4); ctx.globalAlpha = clamp(p.life / p.max * 1.6, 0, 1); ctx.fillStyle = p.color; ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), Math.ceil(s), Math.ceil(s)); }
  ctx.globalAlpha = 1;
  for (const f of FX) { if (f.t < 0 || !VFX[f.key]) continue; const v = VFX[f.key], q = f.screen ? f.screen : proj(f.x, f.y, f.z); if (!q) continue;
    const fr = v.loop ? Math.floor(f.t * 1000 / v.ms) % v.frames : Math.min(v.frames - 1, Math.floor(f.t * 1000 / v.ms)), sx = (fr % 8) * v.w, sy = Math.floor(fr / 8) * v.h;
    const k = (f.screen ? 1 : clamp(q.s / 14, .3, 1.1)) * f.scale; if (f.add) ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(v.img, sx, sy, v.w, v.h, Math.round(q.x - v.px * k), Math.round(q.y - v.py * k), Math.round(v.w * k), Math.round(v.h * k)); ctx.globalCompositeOperation = 'source-over'; }
}
const DIRT = { [T.FAIR]: ['#6aa83a', '#8fd14e', '#6a4a2a'], [T.TEE]: ['#6aa83a', '#8fd14e', '#6a4a2a'], [T.ROUGH]: ['#3f7f2a', '#5a9a3a', '#5a3a1a'], [T.FRINGE]: ['#6aae38', '#9ad853'], [T.GREEN]: ['#9ad853'],
  [T.SAND]: ['#f6e6b8', '#e8d098', '#fff4d0'], [T.WASH]: ['#cdbf9f', '#9a8a72'], [T.HARD]: ['#c9a271', '#e0c090'], [T.PATH]: ['#ffffff', '#ffe680', '#d9d4c8'], [T.DESERT]: ['#d69c60', '#b5743f'], [T.LOT]: ['#8a8590', '#c8c4cc'] };

/* ---------- Sakuga VFX: drawn anime hits + manga lettering on the moments that matter ----------
   The effects live on Sakuga's own page canvas; these hooks just say where and how big. World points go through the same projection
   as everything else, so a hit far down the fairway is drawn small. Off with reduced motion. */
const SK = () => { const S = window.SakugaFX; return S && !settings.reduce && $('#game').classList.contains('on') ? S : null; };
let skTuned = false;
function skTune(S) { if (skTuned) return; skTuned = true; const P = S.P; P.fill = '#ffffff'; P.shade = '#ffd6a0'; P.line = '#2a1d36'; P.accent = '#ff4a3a'; P.ink = '#2a1d36'; P.sfx = ['#2a1d36', '#ffffff']; }
function skAt(x, y, z) { const q = proj(x, y, z); if (!q) return null; const r = $('#cv').getBoundingClientRect(), k = r.width / W;
  return { x: r.left + q.x * k, y: r.top + q.y * k, s: clamp(q.s * k / 70, .32, 1.25) }; }

/* English sound-effect lettering in the Sakuga style (Sakuga's own words are traced Japanese shapes): chunky slanted caps, a thick ink edge,
   a hard drop and optional screentone dots, landing a size too big on a spring and wobbling while it stays, then shrinking away. */
const SKW = new Map();
function skBake(text, dots, col, edge) { const key = text + dots + col; let c = SKW.get(key); if (c) return c;
  const fs = 120, f = `${fs}px "Lilita One", "Arial Black", Impact, sans-serif`, m = document.createElement('canvas').getContext('2d'); m.font = f;
  const w = Math.ceil(m.measureText(text).width) + 80, h = fs + 70; c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.font = f; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.setTransform(1, 0, -.18, 1, 30, 0); const tx = 30, ty = h / 2 + 4;
  x.fillStyle = edge; x.strokeStyle = edge; x.lineWidth = 26; x.strokeText(text, tx + 8, ty + 9); x.fillText(text, tx + 8, ty + 9);   // hard drop
  x.lineWidth = 22; x.strokeText(text, tx, ty);
  if (dots) { const t = document.createElement('canvas'); t.width = 14; t.height = 14; const y = t.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, 14, 14); y.fillStyle = col; y.beginPath(); y.arc(3.5, 3.5, 3, 0, 7); y.arc(10.5, 10.5, 3, 0, 7); y.fill(); x.fillStyle = x.createPattern(t, 'repeat'); }
  else x.fillStyle = col;
  x.fillText(text, tx, ty); x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.55)'; x.strokeText(text, tx - 2, ty - 3);
  SKW.set(key, c); return c; }
function skWord(S, text, x, y, { size = 64, rot = -.14, life = .95, dots = false, hollow = false, col } = {}) {
  const c = skBake(text, dots, col || (hollow ? '#ffffff' : '#ffd23f'), '#2a1d36'), k0 = size / 120, sp = new S.Spring(.2, 520, 17); sp.to = 1; let lt = 0;
  const h = S.persist((k, t) => { const g = S.g, sc = sp.step(t - lt) * (1 - Math.pow(Math.max(0, (k - .86) / .14), 3)) * k0; lt = t;
    g.translate(x + Math.sin(t * 31) * .8, y + Math.cos(t * 27) * .8); g.rotate(rot + Math.sin(t * 6) * .03); g.drawImage(c, -c.width / 2 * sc, -c.height / 2 * sc, c.width * sc, c.height * sc); });
  h.life = life; }
function skImpact(p, shot) { const S = SK(); if (!S) return; skTune(S); const a = skAt(p.x, p.y, gz(p.x, p.y) + .05); if (!a) return; const s = a.s, P = M.P || 0;
  if (shot.putt) { S.ticks(a.x, a.y - 8 * s, { n: 3, r: 12 * s, len: 8 * s, dir: -1.2 }); skWord(S, 'TIK!', a.x + 40 * s, a.y - 44 * s, { size: 40 * s, rot: .12, life: .7, hollow: true }); return; }
  const big = shot.tag === 'PURE' || P > .9 || !!shot.special, chip = G.shotKind === 'chip';
  S.burst(a.x, a.y, { r: (chip ? 26 : 34 + 34 * P) * s, spikes: big ? 15 : 11 });
  S.lines(a.x, a.y - 10 * s, { n: big ? 9 : 6, dir: -Math.PI / 2, len: (chip ? 34 : 60) * s, spread: 30 * s });
  if (p.lie === T.SAND) { S.puff(a.x, a.y, { n: 6, size: 16 * s, vy: -26 }); S.shards(a.x, a.y, { n: 9, size: 4 * s, speed: 170 }); }
  else if (!chip && big) S.puff(a.x + 6 * s, a.y + 4 * s, { n: 4, size: 10 * s, vx: 20, vy: -10 });
  if (shot.special) skWord(S, 'RUMBLE!', a.x + 70 * s, a.y - 110 * s, { size: 52 * s, rot: .1, life: 1.1, dots: true });
  skWord(S, big && !chip ? 'BOOM!' : 'SWISH!', a.x - 62 * s, a.y - 70 * s, { size: (big && !chip ? 72 : 46) * s, rot: -.16, life: big ? 1 : .8 }); }
function skLand(e, b) { const S = SK(); if (!S || b.skLanded || b.putt) return; const t = typeAt(b.x, b.y), sandy = e === 'sand' || t === T.SAND, dusty = [T.DESERT, T.HARD, T.WASH, T.LOT].includes(t);
  if (!(e === 'land' || e === 'sand' || e === 'path' || e === 'bank' || e === 'clack')) return; b.skLanded = true; skTune(S);
  const a = skAt(b.x, b.y, gz(b.x, b.y)); if (!a) return; const s = a.s;
  if (sandy) { S.puff(a.x, a.y, { n: 6, size: 15 * s, vy: -22 }); S.shards(a.x, a.y, { n: 8, size: 3.6 * s, speed: 150 }); skWord(S, 'POOF!', a.x + 34 * s, a.y - 40 * s, { size: 46 * s, rot: .14, dots: true }); }
  else if (e === 'path' || e === 'bank') { S.ticks(a.x, a.y - 4 * s, { n: 4, r: 12 * s, len: 9 * s }); skWord(S, 'CLACK!', a.x + 30 * s, a.y - 36 * s, { size: 42 * s, rot: .1, hollow: true }); }
  else if (dusty) { S.puff(a.x, a.y, { n: 5, size: 11 * s, vy: -16 }); skWord(S, 'SKID!', a.x + 30 * s, a.y - 34 * s, { size: 38 * s, rot: .1, life: .7, dots: true }); }
  else S.ring(a.x, a.y, { rx: 18 * s, ry: 5 * s, life: .4, w: 3 }); }
function skCup(good) { const S = SK(); if (!S) return; skTune(S); const pin = hole().pin, a = skAt(pin[0], pin[1], gz(pin[0], pin[1])); if (!a) return; const s = Math.max(.6, a.s);
  S.ticks(a.x, a.y - 10 * s, { n: 5, r: 14 * s, len: 10 * s, fan: .6 }); S.kira(a.x - 16 * s, a.y - 26 * s, { r: 10 * s }); S.kira(a.x + 18 * s, a.y - 18 * s, { r: 7 * s });
  if (good) { S.burst(a.x, a.y - 6 * s, { r: 50 * s, spikes: 15 }); skWord(S, 'SINK IT!', a.x, a.y - 70 * s, { size: 70 * s, rot: -.1 }); }
  else skWord(S, 'PLOP!', a.x + 30 * s, a.y - 50 * s, { size: 48 * s, rot: .1, hollow: true }); }
function skPenalty(x, y) { const S = SK(); if (!S) return; skTune(S); const a = skAt(x, y, gz(x, y)); if (!a) return; const s = a.s; S.puff(a.x, a.y, { n: 6, size: 13 * s, vy: -20 }); skWord(S, 'DROP!', a.x, a.y - 44 * s, { size: 46 * s, rot: -.1, dots: true }); }
function skArm(on) { const S = SK(), b = $('#bSpecial'); if (!S || !b || !on) return; skTune(S); const a = S.at(b); S.burst(a.x, a.y, { r: 40 }); S.kira(a.x + 24, a.y - 26, { r: 10 }); skWord(S, 'POWER UP!', a.x - 10, a.y - 70, { size: 44, rot: -.1, life: .9, dots: true }); }
const SQ = []; function skButtons() { const S = window.SakugaFX; if (!S || SQ.length) return; ['#swing', '#bSpecial', '#sprint'].forEach(q => { const el = $(q); if (el) SQ.push(S.squashy(el, { low: .8, wide: .5 })); }); }
function impactFx(p, shot) {
  try { skImpact(p, shot); } catch (e) { }
  const x = p.x, y = p.y, z = gz(x, y), lie = p.lie, c = DIRT[lie] || DIRT[T.FAIR], putt = shot.putt;
  if (putt) { burst(x, y, z, 4, ['#ffffff'], .6, .5, .05, .25); return; }
  fx(shot.tag === 'PURE' ? 'crit' : 'hit', x, y, z + .4, { add: true, scale: shot.tag === 'PURE' ? 1 : .8 });
  if (lie === T.SAND) { fx('pebble2', x, y, z, { scale: .9 }); burst(x, y, z, 26, c, 4, 5, .12, .9); }
  else if (lie !== T.GREEN) burst(x, y, z, lie === T.TEE ? 8 : 14, c, 2.5, 4, .1, .7);
  G.freeze = settings.reduce ? 0 : shot.tag === 'PURE' ? .13 : .05;
  if (shot.tag === 'PURE') { if (!settings.reduce) G.flash = .45; callout('NICE SHOT!', '#ffe680'); G.pureTrail = true; }
  else G.pureTrail = false;
  if (shot.tag === 'SHANK') { const s = SPR[p.name]; fx('dizzy', x - .6, y, z + 2.1 * s.h / 96, { life: 1.6 }); }
}
function landFx(e, b) {
  try { skLand(e, b); } catch (e2) { }
  if (b.soft && !b.touched && e !== 'splash' && DASH.on) { b.touched = true; DASH.touch = { x: b.x, y: b.y, t: performance.now() }; }
  const t = typeAt(b.x, b.y), z = gz(b.x, b.y), c = DIRT[t] || DIRT[T.DESERT];
  if (e === 'splash') { fx('pfxSplash', b.x, b.y, z, { scale: 1.1 }); burst(b.x, b.y, z, 14, ['#ffffff', '#bfe8f4', '#5fb4d8'], 2.6, 7, .11, .9); burst(b.x, b.y, z, 14, ['#e8fbff', '#8fd0e8'], 5, 2.5, .08, .6); }
  else if (e === 'sand') { fx('pebble2', b.x, b.y, z, { scale: .8 }); burst(b.x, b.y, z, 24, c, 3, 5, .12, .9); }
  else if (e === 'path') { fx('spark', b.x, b.y, z + .2, { add: true, scale: .5 }); burst(b.x, b.y, z, 12, c, 4, 4, .08, .5); }
  else if (e === 'bank') { fx('spark2', b.x, b.y, z, { add: true, scale: .55 }); burst(b.x, b.y, z, 18, DIRT[T.PATH], 5, 5, .08, .6); }
  else if (e === 'land' || e === 'clack') { burst(b.x, b.y, z, t === T.GREEN ? 5 : 9, c, 1.6, 3, .08, .5); if (t === T.DESERT || t === T.HARD || t === T.WASH || t === T.LOT) fx('pebble', b.x, b.y, z, { scale: .5 }); }
  else if (e === 'backspin' || e === 'topspin') { fx('breeze', b.x, b.y, z + .3, { scale: .4, add: true }); }
  else if (e === 'cactus') fx('dizzy', b.x, b.y, z + 1.5, { life: 1.2 });
}
function cupFx(p, good) { if (!settings.reduce && (p.strokes === 1 || p.strokes <= hole().par - 2)) { const q = hole().pin, w = gz(q[0], q[1]), n = p.strokes === 1 ? 6 : 3; for (let i = 0; i < n; i++) FX.push({ key: i % 2 ? 'fireB' : 'fireA', x: q[0] + Math.cos(i * 2.4) * (3 + i), y: q[1] + 5 + i, z: w + (i % 2 ? 0 : 5), t: -i * .45, scale: .9, add: false, life: null }); } try { skCup(good); } catch (e) { } const pin = hole().pin, z = gz(pin[0], pin[1]); fx('sparkle', pin[0], pin[1], z + .4, { add: true, life: 1.2 }); burst(pin[0], pin[1], z, 16, ['#ffe680', '#ffffff', '#ff8a3d'], 1.5, 6, .08, 1);
  if (good) { fx('levelup', pin[0], pin[1], z, { add: true, scale: .9 }); burst(pin[0], pin[1], z + .5, 40, ['#ff4a3a', '#ffd23f', '#4fd04a', '#3fa0ff', '#ff8ad8'], 3, 8, .1, 1.8, 6); } }
function drawSpinPrompt() {
  const p = curP(); if (!p || !p.human || G.auto || G.phase !== 'flight' || ball.mode !== 'air' || ball.putt) return;
  if (ball.spin) { txt(ball.spin < 0 ? 'BACKSPIN ON' : 'TOPSPIN ON', W / 2, PH - 22, 8, '#7dd8ff', 'center'); return; }
  const y = PH - 26, blink = Math.floor(performance.now() / 300) % 2; plate(W / 2 - 118, y - 6, 236, 20);
  ctx.fillStyle = blink ? '#7dd8ff' : '#ffe680'; ctx.beginPath(); ctx.moveTo(W / 2 - 108, y + 8); ctx.lineTo(W / 2 - 102, y); ctx.lineTo(W / 2 - 96, y + 8); ctx.fill(); txt('TOPSPIN', W / 2 - 92, y, 8, '#fff');
  ctx.fillStyle = blink ? '#ffe680' : '#7dd8ff'; ctx.beginPath(); ctx.moveTo(W / 2 + 4, y); ctx.lineTo(W / 2 + 10, y + 8); ctx.lineTo(W / 2 + 16, y); ctx.fill(); txt('BACKSPIN', W / 2 + 20, y, 8, '#fff');
}
/* ---------- signature specials: pixel effects ---------- */
const SP_FX = {
  'heavy-roller': (p, x, y, z) => { fx('pebble2', x, y, z, { scale: 1 }); burst(x, y, z, 30, ['#ffb04a', '#c06a2a', '#ffe0a0'], 5, 2.5, .14, .9); },
  'steady-line': (p, x, y, z) => { fx('breeze', x, y, z + .6, { scale: .8, add: true }); burst(x, y, z + .5, 16, ['#7dd8ff', '#ffffff'], 2, 1, .06, .8, 0); },
  'send-it': (p, x, y, z) => { fx('crit', x, y, z + .5, { add: true, scale: 1.3 }); burst(x, y, z + .4, 40, ['#ff5a2a', '#ffd23f', '#ffffff'], 7, 7, .12, .8); if (!settings.reduce) G.flash = .6; },
  'picture-perfect': (p, x, y, z) => { fx('sparkle', x, y, z + .6, { add: true, life: .9 }); burst(x, y, z + .5, 18, ['#ffe680', '#ffffff'], 2.5, 4, .07, .8); },
  'sand-wizard': (p, x, y, z) => { fx('splash2', x, y, z, { scale: 1.1 }); fx('sparkle', x, y, z + 1, { add: true, life: 1 }); burst(x, y, z, 40, ['#f6e6b8', '#ffffff', '#c9a8ff'], 4, 8, .1, 1.1); },
  'planned-that': (p, x, y, z) => { fx('sparkle', x, y, z + .5, { add: true, life: .8 }); burst(x, y, z, 18, ['#7dff6a', '#3f8f2a', '#ffffff'], 2.5, 4, .08, .8); },
  'tilt-meter': (p, x, y, z) => { fx('spark2', x, y, z + .5, { add: true, scale: .8 }); burst(x, y, z + .5, 20, ['#ff6a5a', '#ffd23f'], 4, 3, .08, .6); },
  'lucky-kick': (p, x, y, z) => { fx('foam', x, y, z + .6, { scale: .45 }); burst(x, y, z + .4, 14, ['#ffd23f', '#fff6c8'], 2.5, 4, .08, .7); },
  'dialed-in': (p, x, y, z) => { fx('spark', x, y, z + .5, { add: true, scale: .7 }); burst(x, y, z + .4, 14, ['#ff8a5a', '#ffffff'], 2, 2, .06, .6); },
  'clutch-mode': (p, x, y, z) => { fx('levelup', x, y, z, { add: true, scale: .6 }); burst(x, y, z + .2, 16, ['#c9a8ff', '#ffffff'], 1.5, 3, .06, .9); },
  'dig-it-out': (p, x, y, z) => { fx('crit', x, y, z + .3, { add: true, scale: .8 }); burst(x, y, z, 44, ['#9be05a', '#3f8f2a', '#7a5230', '#ffffff'], 4, 7, .1, 1); },
  'shaka-spin': (p, x, y, z) => { fx('breeze', x, y, z + .6, { scale: .7, add: true }); fx('sparkle', x, y, z + .8, { add: true, life: .9 }); burst(x, y, z + .4, 22, ['#4ad0ff', '#ffffff', '#7dff6a'], 3, 4, .08, .8); },
  'tiger-read': (p, x, y, z) => { fx('spark', x, y, z + .4, { add: true, scale: .7 }); burst(x, y, z + .2, 18, ['#ffb03a', '#17121f', '#ffffff'], 2, 2.5, .06, .8); },
  'ace-chase': (p, x, y, z) => { fx('sparkle', x, y, z + .6, { add: true, life: .9 }); burst(x, y, z + .4, 24, ['#ff7ac8', '#ffffff', '#ffe68a'], 3, 5, .08, .9); },
  'night-drive': (p, x, y, z, shot) => { fx('sparkle', x, y, z + .7, { add: true, life: 1 }); burst(x, y, z + .4, shot && shot.night ? 44 : 16, ['#7a8cff', '#ffffff', '#ffe68a'], shot && shot.night ? 6 : 2.5, shot && shot.night ? 8 : 4, .09, .9); if (shot && shot.night) { fx('crit', x, y, z + .5, { add: true, scale: 1.2 }); } }
};
function auraToast(head, text, ms = 1900) { // pixel slam-in notice for specials
  const box = $('#pxToast'); if (!box || G.auto) return; box.querySelector('b').textContent = head; box.querySelector('span').textContent = text;
  box.classList.remove('show'); void box.offsetWidth; box.classList.add('show'); clearTimeout(box._tm); box._tm = setTimeout(() => box.classList.remove('show'), ms); }
function specialFx(p, shot) { const id = shot.special, z = gz(p.x, p.y); Snd.play('spFire'); auraToast(p.g.special.name.toUpperCase(), id === 'night-drive' ? shot.night ? 'Perfect strike! 12% farther.' : 'Just off perfect. Normal distance.' : p.name + ': ' + p.g.special.desc); (SP_FX[id] || (() => {}))(p, p.x, p.y, z, shot);
  G.spTrail = SPECIAL[id].col; G.spPlate = { name: p.g.special.name.toUpperCase(), col: SPECIAL[id].col, t: 0, life: 1.6 }; if (!settings.reduce) shake(1.5); }
function drawSpecialPlate() { // short cut-in strip, after the Aura Clash notification slam, drawn in pixels
  const c = G.spPlate; if (!c) return; const t = c.t, a = clamp((c.life - t) / .3, 0, 1), slide = settings.reduce ? 0 : Math.max(0, 1 - t / .14) * W;
  ctx.save(); ctx.globalAlpha = a; const y = 104, h = 26; ctx.fillStyle = 'rgba(20,8,22,.82)'; ctx.fillRect(0, y, W, h); ctx.fillStyle = c.col; ctx.fillRect(0, y, W, 2); ctx.fillRect(0, y + h - 2, W, 2);
  if (!settings.reduce) for (let i = 0; i < 9; i++) { const sx = ((i * 71 + t * 900) % (W + 60)) - 30; ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.35)' : c.col; ctx.fillRect(Math.round(sx), y + 5 + (i * 5) % 16, 18 + (i % 3) * 10, 1); }
  txt('★ ' + c.name + ' ★', W / 2 + slide, y + 9, 10, c.col, 'center'); ctx.restore();
}
function callout(text, col) { G.callout = { text, col, t: 0, life: 1.3 }; }
function drawCallout() {
  const c = G.callout; if (!c) return; const t = c.t, s = settings.reduce ? 1 : 1 - Math.exp(-7 * t) * Math.cos(15 * t), a = clamp((c.life - t) / .25, 0, 1);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 74); { ctx.font = '24px "Press Start 2P", monospace'; const fit = Math.min(1, (W - (isPort() ? 116 : 20)) / ctx.measureText(c.text).width); ctx.scale(s * fit, s * fit); } if (!settings.reduce) ctx.rotate(-.06);
  ctx.font = '24px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 6; ctx.strokeStyle = '#2a0f20'; ctx.strokeText(c.text, 0, 0);
  ctx.fillStyle = '#ff5a2a'; ctx.fillText(c.text, 2, 3); ctx.fillStyle = c.col; ctx.fillText(c.text, 0, 0); ctx.restore();
}
function spinPower(p) { const c = p.club, k = shotKind(p), base = U * (k === 'chip' ? 2.6 : [1.6, 2.2, 3, 3.4][c] || 0); return base * (c === WG || k === 'chip' ? .7 + p.g.shortGame * .05 : 1); }
function applySpin(dir) { // dir: -1 backspin, +1 topspin; once per shot, while airborne
  const p = curP(); if (!p || G.phase !== 'flight' || ball.mode !== 'air' || ball.spin || ball.putt) return false;
  ball.spin = dir; ball.spinPow = spinPower(p); if (G.net) netSpin(dir); Snd.play('tick'); banner(dir < 0 ? 'BACKSPIN' : 'TOPSPIN', null, .8, '#7dd8ff'); fx('breeze', ball.x, ball.y, ball.z, { scale: .35, add: true }); return true;
}

/* ---------- RING SHOT: fly the ball through every ring and hole out; medals by strokes ---------- */
const MKEY = 'gwt:medals';
const MEDALS = ['gold', 'silver', 'bronze'];
const RINGS = {}; // rings sit on this hole's own shot line: tee, layups along the hole, then the pin
function ringRoute(hi) { const h = HOLES[hi].src; if (RINGS[hi] && RINGS[hi].h === h) return RINGS[hi].r; const pin = h.pin, r = []; if (h.par === 3) r.push({ club: -1, aim: pin, fr: [.35, .72], r: [5.5, 5], short: 3 });
  else { let at = h.teeAim; r.push({ club: -1, aim: at, fr: [.5], r: [5.5] }); for (let k = 0; k < 2 && Math.hypot(pin[0] - at[0], pin[1] - at[1]) > 215; k++) { const c = h.aims.map(a => [a.x, a.y]).filter(a => a[1] > at[1] + 60 && Math.hypot(a[0] - at[0], a[1] - at[1]) < 205).pop(); if (!c) break; at = c; r.push({ club: -1, aim: at, fr: [.55], r: [5.5] }); } r.push({ club: -1, aim: pin, fr: [.6], r: [5.5], short: 5 }); }
  RINGS[hi] = { h, r }; return r; }
const ringCount = hi => ringRoute(hi).reduce((a, s) => a + s.fr.length, 0);
function buildRings(hi, golfer) { // place rings on simulated reference shots for this golfer, so every ring is reachable
  const C = buildCourse(hi), h = HOLES[hi], p = newPlayer({ name: golfer, human: true, num: 1 }); [p.x, p.y] = h.tee; p.lie = T.TEE; const rings = [];
  for (const s of ringRoute(hi)) {
    const aim = sc2(s.aim), d = Math.hypot(aim[0] - p.x, aim[1] - p.y) - yd(s.short || 0); let club = s.club;
    if (club < 0) { club = p.lie === T.TEE ? 0 : 1; for (let c = WG; c >= 0; c--) { p.club = c; if (carryMax(p, c, 'full', false) >= d) { club = c; break; } } }
    p.club = club; p.low = false; const max = carryMax(p, club, 'full', false), P = clamp(d / max, .2, 1);
    const shot = resolveShot(p, 'full', P, 0, Math.atan2(aim[0] - p.x, aim[1] - p.y), true), b = newBall(p.x, p.y); b.trail = []; launchBall(b, shot, null, C);
    while (b.mode === 'air' && b.t < 20) stepBall(b, 1 / 120, C, null);
    const tr = b.trail; s.fr.forEach((f, i) => { const k = Math.floor(tr.length * f), a = tr[k], n = tr[Math.min(tr.length - 1, k + 2)]; rings.push({ x: a[0], y: a[1], z: a[2], r: yd(s.r[i]), yaw: Math.atan2(n[0] - a[0], n[1] - a[1]), passed: false, club, fr: f }); });
    runBall(b, C, 1 / 120); p.x = b.x; p.y = b.y; p.lie = typeAtC(C, b.x, b.y); if (p.lie === T.OB || PENALTY(p.lie)) { [p.x, p.y] = reliefSpot(C, b.x, b.y); p.lie = T.ROUGH; }
  }
  return rings;
}
function ringCross(prev, b) { // did the ball pass through any ring between two steps?
  for (const r of G.ring.rings) { if (r.passed) continue; const nx = Math.sin(r.yaw), ny = Math.cos(r.yaw), s0 = (prev[0] - r.x) * nx + (prev[1] - r.y) * ny, s1 = (b.x - r.x) * nx + (b.y - r.y) * ny;
    if (s0 <= 0 && s1 > 0) { const k = s0 / (s0 - s1), ix = lerp(prev[0], b.x, k), iy = lerp(prev[1], b.y, k), iz = lerp(prev[2], b.z, k);
      if (Math.hypot(ix - r.x, iy - r.y, iz - r.z) < r.r) { r.passed = true; Snd.play('cheer'); fx('sparkle', r.x, r.y, r.z, { add: true, life: .9 }); burst(r.x, r.y, r.z, 22, ['#ffe680', '#ffffff', '#7dff6a'], 3, 3, .1, .9, 2);
        const n = G.ring.rings.filter(q => q.passed).length; callout(n === G.ring.rings.length ? 'ALL RINGS!' : 'RING ' + n + '/' + G.ring.rings.length, '#ffe680'); } } }
}
function drawRings() {
  if (!G.ring) return;
  for (const r of G.ring.rings) { const rx = Math.cos(r.yaw), ry = -Math.sin(r.yaw), pts = [];
    for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.283, q = proj(r.x + rx * Math.cos(a) * r.r, r.y + ry * Math.cos(a) * r.r, r.z + Math.sin(a) * r.r); if (!q) { pts.length = 0; break; } pts.push(q); }
    if (pts.length < 2) continue; const c = r.passed ? '#5fe05a' : '#ffd23f', w = clamp(pts[0].s * .5, 1.5, 4);
    ctx.lineWidth = w + 2; ctx.strokeStyle = 'rgba(40,10,30,.6)'; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.stroke();
    ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); pts.slice(2, 10).forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.stroke();
    const g = projG(r.x, r.y); if (g) { ctx.fillStyle = 'rgba(40,10,30,.3)'; ctx.beginPath(); ctx.ellipse(g.x, g.y, Math.max(2, r.r * g.s * .9), Math.max(1, r.r * g.s * .25), 0, 0, 7); ctx.fill(); } }
}
function medals() { return store.get(MKEY, {}); }
let ringGolfer = null;
function openRings(result) {
  if (!ringGolfer) ringGolfer = ROSTER[0].name; const all = medals(), CN = courseNow(), md = all[CN.id] || {};
  $('#rings').classList.remove('hub'); $('#ringsBody').innerHTML = `<h2 class="sr">Ring Shots</h2><img class="gtop" src="ui/mode/g-rings.webp" alt="Ring Shots"><div class="head"><h2 class="sub">${esc(CN.name)}</h2><button class="btn alt" id="ringsBack">Back</button></div>
    ${result ? `<div class="plate box" style="margin-bottom:14px"><div class="champ"><span class="medal ${result.medal || 'none'}" style="width:48px;height:48px"></span><div><div class="px">${result.medal ? result.medal.toUpperCase() + ' MEDAL' : result.allRings ? 'NO MEDAL' : 'MISSED A RING'}</div><div style="font-size:21px">${esc(HOLES[result.hi].name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()))} in ${result.strokes} (par ${HOLES[result.hi].par}) · rings ${result.passed}/${result.total}${result.best ? ' · new best' : ''}</div></div></div></div>` : ''}
    <div class="plate box"><button class="btn alt infoB" id="rInfo">How to play</button><p class="deskOnly" style="margin:0 0 4px">Fly the ball through every ring, then hole out. Gold for a birdie or better, silver for par, bronze for a bogey. Miss a ring and there's no medal.</p>
    <p class="muted deskOnly" style="margin:0">The rings sit on a real shot line for the golfer you pick, so every one is reachable. Spin still works in the air.</p>
    <div class="pick" role="group" aria-label="Golfer">${ROSTER.map(r => `<button data-n="${esc(r.name)}" aria-pressed="${r.name === ringGolfer}" title="${esc(r.name)}"><img src="${SPR[r.name].src}" alt="${esc(r.name)}"></button>`).join('')}</div>
    <div class="muted" style="margin:-8px 0 12px;font-size:19px">Golfer: ${esc(ringGolfer)}</div>
    <div class="rhs">${CN.holes.map(i => { const h = HOLES[i], m = md[h.n]; return `<div class="rh${m ? ' m-' + m.medal : ''}" data-n="${h.n}"><div><div class="t">Hole ${h.n} · ${esc(h.name)} · par ${h.par}</div><div style="font-size:19px">${ringCount(i)} rings · best: ${m ? `<span class="medal ${m.medal}" style="width:16px;height:16px;border-width:2px"></span>${m.medal} (${m.strokes}, ${esc(m.golfer)})` : 'none yet'}</div></div><button class="btn" data-h="${i}">${result && result.hi === i ? 'Retry' : 'Play'}</button></div>`; }).join('')}</div></div>
    <div class="foot"><button class="btn alt" id="rBack">World map</button></div>`;
  document.querySelectorAll('#ringsBody .pick button').forEach(b => b.onclick = () => { ringGolfer = b.dataset.n; Snd.play('tick'); openRings(result); });
  document.querySelectorAll('#ringsBody [data-h]').forEach(b => b.onclick = () => { Snd.play('ui'); startRingShot(+b.dataset.h); });
  $('#rBack').onclick = () => { Snd.play('ui'); show('tour'); }; $('#rInfo').onclick = () => openInfo('Ring Shots', '<p>Fly the ball through every ring, then hole out.</p><p>Gold for a birdie or better, silver for par, bronze for a bogey. Miss a ring and there is no medal.</p><p>The rings sit on a real shot line for the golfer you pick, so every one is reachable. Spin still works in the air.</p>');
  show('rings'); { const rb = $('#ringsBack'); if (rb) rb.onclick = () => { Snd.play('back'); openAdv(); }; }
}
function startRingShot(hi) {
  G.practice = null; G.po = null; G.calib = false; G.mode = 'rings'; G.players = [newPlayer({ name: ringGolfer, human: true, num: 1 })]; G.order = [0]; G.winds = HOLES.map(() => ({ mph: 0, dir: 0 }));
  G.winds[hi] = { mph: Math.round(1 + Math.random() * 3), dir: Math.random() * 6.283 };
  G.ring = { hi, rings: buildRings(hi, ringGolfer) }; G.holeIdx = hi; $('#bReset').hidden = false; startHole();
}
function ringComplete() {
  const p = G.players[0], hi = G.ring.hi, par = HOLES[hi].par, passed = G.ring.rings.filter(r => r.passed).length, all = passed === G.ring.rings.length, d = p.strokes - par;
  const medal = all ? (d <= -1 ? 'gold' : d === 0 ? 'silver' : d === 1 ? 'bronze' : null) : null, allM = medals(), cid = courseNow().id, md = allM[cid] || (allM[cid] = {}), old = md[HOLES[hi].n];
  const better = medal && (!old || MEDALS.indexOf(medal) < MEDALS.indexOf(old.medal) || (medal === old.medal && p.strokes < old.strokes));
  if (better) { md[HOLES[hi].n] = { medal, strokes: p.strokes, golfer: p.name }; store.set(MKEY, allM); }
  if (medal) Snd.play(medal === 'gold' ? 'winner' : 'cheer'); else Snd.play('bad');
  G.mode = null; G.ring = null; $('#bReset').hidden = true; openRings({ hi, medal, strokes: p.strokes, passed, total: ringCount(hi), allRings: all, best: better });
}

/* ---------- side games (rules in adventure.js): Bingo Bango Bongo, Wolf, Three-Club Challenge, Worst Ball and Tee-Box Croquet ---------- */
const ADV = window.ADV, AKEY = 'gwt:adv', advIs = id => G.mode === 'adv' && !!G.adv && G.adv.id === id, bladed = p => advIs('kill') || !!(p.bag && !p.bag.includes(PT)); // bladed: putting without a putter
const clubOK = (p, c) => !p.bag || p.bag.includes(c) || c === PT && (p.lie === T.GREEN || p.lie === T.FRINGE), pickedUp = p => p.holed && (p.x !== hole().pin[0] || p.y !== hole().pin[1]);
const BAGS = [[1, 3, 4], [0, 2, 4], [1, 2, 4], [0, 3, 4], [1, 3, 4]], bagTxt = b => b.map(c => CLUBS[c].id).join(' · '), listTxt = L => L.length < 3 ? L.join(' and ') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
let advS = null, advCup = null;
function openAdv() { const d = store.get(AKEY, {}), CN = courseNow(), row = (id, name, line) => { const w = (d.wins || {})[id]; return `<button class="mart" data-g="${id}" aria-label="${esc(name + ': ' + line + (w ? '. ' + w + (w === 1 ? ' win' : ' wins') : ''))}"><img src="ui/mode/g-${id}.webp" alt="">${w ? `<em>${w} ${w === 1 ? 'win' : 'wins'}</em>` : ''}</button>`; };
  $('#rings').classList.add('hub'); $('#ringsBody').innerHTML = `<h2 class="sr">Golf Adventure</h2><img class="mtop" src="ui/mode/top-adv.webp" alt="Golf Adventure">
    <div class="mslots">${row('rings', 'Ring Shots', 'fly through the rings, win medals')}${ADV.ORDER.map(id => row(id, ADV.GAMES[id].name, ADV.GAMES[id].line)).join('')}</div>
    <div class="mfoot"><div class="mcourse">${esc(CN.name)}</div><button class="btn alt" id="ringsBack">World map</button></div>`;
  $('#ringsBody').querySelectorAll('[data-g]').forEach(b => b.onclick = () => { Snd.play('hapSel'); if (b.dataset.g === 'rings') openRings(); else advSetup(b.dataset.g); });
  $('#ringsBack').onclick = () => { Snd.play('back'); show('tour'); }; show('rings'); scrollTo(0, 0); $('#rings').scrollTop = 0; }
const WFMT = { solo: ['Solo', 1], team: ['Team of two', 2], h2h: ['Head to head', 2], teams: ['Two teams', 4] };
function drawOne(free) { const L = free.filter(r => !r.shows || Math.random() < r.shows), P = L.length ? L : free; return P[Math.floor(Math.random() * P.length)]; } // a random golfer; the ones who rarely play rarely come up
function advFill(S, n) { while (S.slots.length < n) { const used = S.slots.map(q => q.name), free = ROSTER.filter(r => !used.includes(r.name)); S.slots.push({ name: drawOne(free).name, human: false }); } S.slots.length = n; if (!S.slots.some(q => q.human)) S.slots[0].human = true; }
function advSetup(id) {
  const g = ADV.GAMES[id], N = courseNow().holes.length; if (!advS || advS.id !== id) { const o = (store.get(AKEY, {}).last || {})[id]; advS = o && o.slots.every(q => ROSTER.some(r => r.name === q.name)) ? JSON.parse(JSON.stringify(o)) : { id, slots: [{ name: ringGolfer || ROSTER[0].name, human: true }], holes: g.dh, start: 0, fmt: 'solo' }; if (!o) advFill(advS, g.def); }
  const S = advS, hs = g.holes.filter(h => h <= N); if (!hs.length) hs.push(N); if (!hs.includes(S.holes)) S.holes = hs.includes(g.dh) ? g.dh : hs[0]; if (id === 'worst') advFill(S, WFMT[S.fmt][1]); S.start = clamp(S.start || 0, 0, N - S.holes);
  if (id === 'three') S.slots.forEach(q => { if (!q.bag) q.bag = q.human ? [2, 3, 4] : BAGS[Math.floor(Math.random() * BAGS.length)].slice(); });
  const h0 = HOLES[courseNow().holes[S.start]], chip = (k, v, on, t) => `<button class="opt" data-k="${k}" data-v="${v}" aria-pressed="${on}">${t}</button>`, bad = id === 'three' && S.slots.some(q => q.bag.length !== 3);
  const fresh = $('#rings').classList.contains('hub') || !$('#rings.on'); $('#rings').classList.remove('hub'); $('#ringsBody').innerHTML = `<h2 class="sr">${esc(g.name)}</h2><img class="gtop" src="ui/mode/g-${id}.webp" alt="${esc(g.name)}">
    <div class="plate box deskOnly"><ul class="advr">${g.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
    <div class="plate box" style="margin-top:12px"><button class="btn alt infoB" id="aInfo">How to play</button>${id === 'worst' ? `<h3>Format</h3><div class="advo">${Object.entries(WFMT).map(([k, v]) => chip('fmt', k, S.fmt === k, v[0])).join('')}</div>` : ''}
    <h3>Golfers</h3>${S.slots.map((q, i) => `${id === 'worst' && S.fmt === 'teams' && i % 2 === 0 ? `<p class="muted" style="margin:6px 0">Team ${i / 2 + 1}</p>` : ''}<div class="advp"><button class="btn alt" data-go="${i}" data-d="-1" aria-label="Previous golfer">◀</button><img src="${SPR[q.name].src}" alt=""><button class="btn alt" data-go="${i}" data-d="1" aria-label="Next golfer">▶</button><b>${esc(q.name)}</b><button class="opt" data-hum="${i}" aria-pressed="${q.human}">${q.human ? 'You' : 'Computer'}</button></div>${id === 'three' ? `<div class="advb" role="group" aria-label="${esc(q.name)}'s clubs">${CLUBS.map((c, k) => `<button class="opt" data-bag="${i}" data-c="${k}" aria-pressed="${q.bag.includes(k)}">${c.id}</button>`).join('')}</div>` : ''}`).join('')}
    ${g.min !== g.max && id !== 'worst' ? `<div class="advo"><button class="btn alt" id="aLess" ${S.slots.length <= g.min ? 'disabled' : ''}>Remove</button><button class="btn alt" id="aMore" ${S.slots.length >= g.max ? 'disabled' : ''}>Add golfer</button></div>` : ''}
    ${hs.length > 1 ? `<h3>Length</h3><div class="advo">${hs.map(h => chip('holes', h, S.holes === h, h + (h === 1 ? ' hole' : ' holes'))).join('')}</div>` : ''}
    <h3>${id === 'kill' ? 'Which tee' : 'Start on'}</h3><div class="advp"><button class="btn alt" id="aH0" aria-label="Earlier hole" ${S.start <= 0 ? 'disabled' : ''}>◀</button><b>Hole ${h0.n} · ${esc(titleCase(h0.name))}</b><button class="btn alt" id="aH1" aria-label="Later hole" ${S.start >= N - S.holes ? 'disabled' : ''}>▶</button></div></div>
    <div class="foot stick"><button class="btn alt" id="ringsBack">Back</button><button class="btn big" id="aGo" ${bad ? 'disabled' : ''}>${bad ? 'Pick three clubs each' : 'Tee off'}</button></div>`;
  const B_ = $('#ringsBody'), re = s => { Snd.play(s || 'tick'); const y = $('#rings').scrollTop, y2 = scrollY; advSetup(id); $('#rings').scrollTop = y; scrollTo(0, y2); };
  B_.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { S[b.dataset.k] = b.dataset.k === 'holes' ? +b.dataset.v : b.dataset.v; re('hapSel'); });
  B_.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const i = +b.dataset.go, d = +b.dataset.d; let k = ROSTER.findIndex(r => r.name === S.slots[i].name); do { k = (k + d + ROSTER.length) % ROSTER.length; } while (S.slots.some((q, j) => j !== i && q.name === ROSTER[k].name)); S.slots[i].name = ROSTER[k].name; re(); });
  B_.querySelectorAll('[data-hum]').forEach(b => b.onclick = () => { const q = S.slots[+b.dataset.hum]; if (q.human && S.slots.filter(z => z.human).length === 1) { Snd.play('bad'); return; } q.human = !q.human; re('hapSel'); });
  B_.querySelectorAll('[data-bag]').forEach(b => b.onclick = () => { const q = S.slots[+b.dataset.bag], c = +b.dataset.c; if (q.bag.includes(c)) q.bag = q.bag.filter(z => z !== c); else if (q.bag.length < 3) q.bag = q.bag.concat(c).sort(); else { Snd.play('bad'); return; } re('hapSel'); });
  if ($('#aLess')) { $('#aLess').onclick = () => { advFill(S, S.slots.length - 1); re(); }; $('#aMore').onclick = () => { advFill(S, S.slots.length + 1); re(); }; }
  $('#aInfo').onclick = () => openInfo(g.name, `<ul class="advr">${g.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`);
  $('#aH0').onclick = () => { S.start--; re(); }; $('#aH1').onclick = () => { S.start++; re(); }; $('#ringsBack').onclick = () => { Snd.play('back'); openAdv(); };
  $('#aGo').onclick = () => { Snd.play('hapStart'); const d = store.get(AKEY, {}); d.last = Object.assign({}, d.last, { [id]: S }); store.set(AKEY, d); startAdv(S); }; show('rings'); if (fresh) { $('#rings').scrollTop = 0; scrollTo(0, 0); } }
function startAdv(S) { const g = ADV.GAMES[S.id]; let h = 0, c = 0; if (advCup == null) advCup = CUP.id;
  CUP = Object.assign({}, CUP, { adv: true, base: courseNow().holes[S.start], n: S.holes, title: g.name, tab: g.name });
  G.season = null; G.practice = null; G.po = null; G.ring = null; G.calib = false; G.mode = 'adv'; G.backlotDone = true; G.saidCount = {}; G.winner = -1; G.next = null; G.auto = false; document.body.classList.remove('calib'); $('#bReset').hidden = true; $('#mPractice').hidden = true;
  G.players = S.slots.map(q => { const p = newPlayer({ name: q.name, human: q.human, num: q.human ? ++h : ++c }); if (S.id === 'three') p.bag = q.bag.slice(); return p; });
  const L = G.players.map((_, i) => i); G.adv = { id: S.id, S: JSON.parse(JSON.stringify(S)), pts: L.map(() => 0), log: [], h: {}, sides: S.id !== 'worst' ? null : S.fmt === 'teams' ? [[0, 1], [2, 3]] : S.fmt === 'team' ? [[0, 1]] : L.map(i => [i, i]) };
  G.order = L; G.holeIdx = CUP.base; G.winds = randWinds(); startHole(); }
function advExit() { G.mode = null; G.adv = null; G.next = null; $('#mPractice').hidden = false; $('#ovAdv').classList.remove('on'); if (advCup != null) { const id = advCup; advCup = null; setCup(id); } }
const sideName = s => s[0] === s[1] ? G.players[s[0]].name : G.players[s[0]].name + ' + ' + G.players[s[1]].name;
function advHole() { const A = G.adv, k = cupK(), h = A.h = {}; // a fresh hole
  if (A.id === 'wolf') { h.wolf = k % 4; h.mate = null; G.order = ADV.wolfOrder(k); }
  if (A.id === 'worst') { const t = hole().tee; h.sides = A.sides.map(s => ({ s, x: t[0], y: t[1], lie: T.TEE, teed: false, strokes: 0, holed: false, first: null })); h.cur = null; }
  if (A.id === 'kill') { const t = hole().tee, F = norm(hole().teeAim[0] - t[0], hole().teeAim[1] - t[1]), R = [F[1], -F[0]], n = G.players.length; Object.assign(h, { F, R, t, post: [-1, 1].map(s => [t[0] + R[0] * yd(3.6) * s, t[1] + R[1] * yd(3.6) * s]), st: G.players.map(() => ({ stage: 0, out: false })), turns: 0, mood: -1, club: hole().par === 3 ? 2 : 0 });
    G.players.forEach((p, i) => { const f = yd((i - (n - 1) / 2) * .45); p.x = h.post[0][0] + R[0] * yd(.7) + F[0] * f; p.y = h.post[0][1] + R[1] * yd(.7) + F[1] * f; p.teed = true; p.lie = T.TEE; }); h.b = G.players.map(p => newBall(p.x, p.y)); G.order = G.players.map((_, i) => i); } }
function advNext() { // who plays now: an index, or null when a screen has taken over
  const A = G.adv, h = A.h, P = G.players, far = L => L.slice().sort((a, b) => pinDistP(P[b]) - pinDistP(P[a]))[0];
  if (A.id === 'kill') { const L = ADV.alive(h.st); if (L.length < 2 || h.turns >= P.length * 14) { holeComplete(); return null; } h.mood = -1; h.turns++; return G.cur < 0 ? L[0] : ADV.nextUp(h.st, G.cur); }
  if (A.id === 'worst') { let q = h.cur; if (!q || !q.first) { const L = h.sides.filter(s => !s.holed); if (!L.length) { holeComplete(); return null; } q = L.find(s => !s.teed) || L.sort((a, b) => Math.hypot(b.x - hole().pin[0], b.y - hole().pin[1]) - Math.hypot(a.x - hole().pin[0], a.y - hole().pin[1]))[0]; h.cur = q; }
    h.sides.forEach(s => s.s.forEach(i => { Object.assign(P[i], { x: s.x, y: s.y, lie: s.lie, teed: s.teed, strokes: s.strokes, holed: s.holed }); })); const i = q.s[q.first ? 1 : 0]; if (q.first && q.s[0] !== i && !q.first.holed) Object.assign(P[q.s[0]], { x: q.first.x, y: q.first.y, teed: true }); return i; }
  const left = G.order.filter(i => !P[i].holed); const unteed = left.filter(i => !P[i].teed);
  if (A.id === 'wolf' && h.mate === null && unteed.length === 1 && unteed[0] === h.wolf) { wolfAsk(); return null; }
  if (unteed.length) return unteed[0];
  if (A.id === 'bbb') { const off = left.filter(i => P[i].lie !== T.GREEN); if (off.length) return far(off);
    if (h.bango == null) { h.bango = ADV.bango(P.map((p, i) => ({ i, on: p.lie === T.GREEN, holed: p.holed && !pickedUp(p), picked: pickedUp(p), d: pinDistP(p) }))); if (h.bango >= 0) advShout('BANGO! ' + P[h.bango].name.toUpperCase(), '#7dd8ff'); } }
  if (!left.length) { holeComplete(); return null; } return far(left); }
function advShout(t, col) { callout(t, col); G.callout.life = 2.4; Snd.play('hapWin'); }
function wolfAsk() { const A = G.adv, h = A.h, w = h.wolf, P = G.players, L = G.order.slice(0, 3), ev = i => P[i].strokes + (P[i].holed ? 0 : expStrokes(P[i].x, P[i].y, P[i].lie, COURSE)), done = m => { h.mate = m; $('#ovAdv').classList.remove('on'); Snd.play(m < 0 ? 'spFire' : 'hapSel'); G.phase = 'pre'; nextTurn(); advShout(m < 0 ? 'LONE WOLF!' : 'WITH ' + P[m].name.toUpperCase() + '!', '#c9a8ff'); };
  if (!P[w].human || G.auto) { done(ADV.wolfPick(null, expStrokes(P[w].x, P[w].y, T.TEE, COURSE), L.map(i => ({ i, e: ev(i) })))); return; }
  G.phase = 'ask'; G.cur = w; $('#ovAdv').innerHTML = `<div class="plate box advw"><h2>${esc(P[w].name)}, you're the Wolf</h2><p>Pick a partner for this hole, or play alone for 4 points.</p>${L.map(i => `<button class="opt" data-m="${i}"><img src="${SPR[P[i].name].src}" alt=""><b>${esc(P[i].name)}</b><small>${P[i].holed ? 'In the hole!' : esc(titleCase(lieName(P[i].lie))) + ' · ' + fmtDist(pinDistP(P[i]), P[i].lie === T.GREEN).toLowerCase() + ' left' + (P[i].penNow ? ' · penalty' : '')}</small></button>`).join('')}<button class="btn big" data-m="-1">Lone Wolf</button></div>`;
  $('#ovAdv').querySelectorAll('[data-m]').forEach(b => b.onclick = () => done(+b.dataset.m)); $('#ovAdv').classList.add('on'); }
function advBanner(p, pre) { // Worst Ball: one ball in is not a finished hole
  if (!advIs('worst')) return false; const q = G.adv.h.cur; if (!q || q.first && q.first.holed) return false; Snd.play('cup'); banner(q.first ? 'IN, BUT…' : 'THAT ONE\'S IN', q.first ? 'THE OTHER BALL MISSED. IT STILL COUNTS' : 'NOW DO IT AGAIN FROM THE SAME SPOT', 2.2, '#7dd8ff'); void pre; return true; }
function advAfter() { const A = G.adv, h = A.h, p = curP(), i = G.cur; // a shot has come to rest
  if (A.id === 'bbb') { const ok = !pickedUp(p), won = []; if (h.bingo == null && ok && (p.holed || p.lie === T.GREEN)) { h.bingo = i; won.push('BINGO'); } if (h.bongo == null && p.holed && ok) { h.bongo = i; won.push('BONGO'); } if (won.length) advShout(won.join(' + ') + '! ' + p.name.toUpperCase(), won[0] === 'BINGO' ? '#ffd23f' : '#7dff6a'); }
  if (A.id === 'worst') { const q = h.cur, r = { x: p.x, y: p.y, lie: p.lie, teed: p.teed, holed: p.holed && !pickedUp(p), cost: p.strokes - q.strokes }; r.e = r.holed ? 0 : expStrokes(p.x, p.y, p.lie, COURSE);
    if (pickedUp(p)) { q.strokes = PICKUP; q.holed = true; q.first = null; }
    else if (!q.first) q.first = r; else { const w = ADV.worse(q.first, r), u = w ? r : q.first; q.strokes = Math.min(PICKUP, q.strokes + u.cost); q.holed = u.holed || q.strokes >= PICKUP; if (!u.holed) { Object.assign(q, { x: u.x, y: u.y, lie: u.lie, teed: u.teed }); if (!q.holed) advShout(w ? 'THIS ONE!' : 'FIRST ONE!', '#ff8a5a'); } q.first = null; q.s.forEach(j => { G.players[j].strokes = q.strokes; }); } } }
/* Tee-Box Croquet */
function killTarget(i) { const h = G.adv.h, s = h.st[i], p = G.players[i]; if (s.stage < 2) { const q = h.post[s.stage ? 0 : 1]; return { x: q[0], y: q[1], t: s.stage ? 'FIRST MARKER' : 'FAR MARKER' }; }
  const j = ADV.alive(h.st).filter(k => k !== i).sort((a, b) => Math.hypot(G.players[a].x - p.x, G.players[a].y - p.y) - Math.hypot(G.players[b].x - p.x, G.players[b].y - p.y))[0]; return { x: G.players[j].x, y: G.players[j].y, t: G.players[j].name.toUpperCase() }; }
function killSetup(p) { const q = killTarget(G.players.indexOf(p)), d = Math.hypot(q.x - p.x, q.y - p.y); p.club = PT; p.low = false; G.aim = Math.atan2(q.x - p.x, q.y - p.y); G.puttMax = puttMaxFor(d + yd(1)); G.tgt = Math.min(G.puttMax, d + yd(.8)); EST = null; }
function killPlan(p) { const q = killTarget(G.players.indexOf(p)), d = Math.hypot(q.x - p.x, q.y - p.y), y0 = Math.atan2(q.x - p.x, q.y - p.y), P = clamp((d + yd(1)) / G.puttMax, .05, 1); let best = y0, bd = 1e9;
  for (let a = -8; a <= 8; a += .5) { const b = newBall(p.x, p.y); launchBall(b, resolveShot(p, 'putt', P, 0, y0 + a * DEG, true)); let m = 1e9; while (b.mode !== 'rest' && b.t < 12) { stepBall(b, 1 / 60, COURSE, null); m = Math.min(m, Math.hypot(b.x - q.x, b.y - q.y)); } if (m + Math.abs(a) * .002 < bd) { bd = m + Math.abs(a) * .002; best = y0 + a * DEG; } }
  const k = 10 - p.g.putting; return { wait: .6 + Math.random() * .4, club: PT, low: false, yaw: best + gauss() * (.45 + k * .13) * DEG, P, tgt: P * G.puttMax, execP: clamp(P * (1 + gauss() * (.05 + k * .012)), .05, 1), execE: clamp(gauss() * .03, -.2, .2) }; }
const killBall = i => i === G.cur ? ball : G.adv.h.b[i], killMoving = () => G.adv.h.b.some((b, i) => i !== G.cur && !G.adv.h.st[i].out && b.mode !== 'rest');
function killStep(dt) { const h = G.adv.h, me = G.cur, L = G.players.map((_, i) => i).filter(i => !h.st[i].out || i === me);
  for (const i of L) if (i !== me) stepBall(h.b[i], dt, COURSE, null);
  for (const i of L) { const b = killBall(i); if (b.mode === 'rest') continue; h.post.forEach((q, w) => { const dx = b.x - q[0], dy = b.y - q[1], d = Math.hypot(dx, dy); if (d > yd(.2) || d < 1e-6) return; const n = [dx / d, dy / d], v = b.vx * n[0] + b.vy * n[1]; if (v >= 0) return; b.vx -= 1.45 * v * n[0]; b.vy -= 1.45 * v * n[1]; Snd.play('clack');
      if (i === me) { const r = ADV.post(h.st, me, w); if (r) { h.ev = r; h.mood = 0; burst(q[0], q[1], gz(q[0], q[1]) + .3, 18, r === 'poison' ? ['#7dff6a', '#c9a8ff', '#ffffff'] : ['#ffd23f', '#ffffff'], 2.5, 3, .07, .8); advShout(r === 'poison' ? 'POISON!' : 'HALFWAY!', r === 'poison' ? '#9be05a' : '#ffd23f'); } } }); }
  for (let a = 0; a < L.length; a++) for (let c = a + 1; c < L.length; c++) { let i = L[a], j = L[c]; if (h.st[i].out || h.st[j].out) continue; const A = killBall(i), Z = killBall(j), dx = Z.x - A.x, dy = Z.y - A.y, d = Math.hypot(dx, dy); if (d > yd(.13) || d < 1e-6) continue; const n = [dx / d, dy / d], v = (A.vx - Z.vx) * n[0] + (A.vy - Z.vy) * n[1]; if (v <= .02) continue;
    const e = v * .92; A.vx -= e * n[0]; A.vy -= e * n[1]; Z.vx += e * n[0]; Z.vy += e * n[1]; A.mode = Z.mode = 'roll'; Snd.play('clack'); if (i !== me && j !== me) continue; const o = ADV.touch(h.st, me, i === me ? j : i);
    if (o >= 0) { const B1 = killBall(o); h.ev = o === me ? 'self' : 'kill'; h.who = o; h.mood = o === me ? 3 : 1; burst(B1.x, B1.y, gz(B1.x, B1.y) + .1, 30, ['#ff5a5a', '#ffd23f', '#ffffff'], 3, 4, .08, .9); advShout(G.players[o].name.toUpperCase() + ' IS OUT!', '#ff5a5a'); if (!settings.reduce) shake(3); if (o !== me) B1.mode = 'rest'; } } }
function killSettle() { const h = G.adv.h, p = curP(), me = G.cur; let off = false; G.lastPen = false; h.b[me] = Object.assign(newBall(ball.x, ball.y), { mode: 'rest' });
  G.players.forEach((q, i) => { const b = h.b[i], dx = b.x - h.t[0], dy = b.y - h.t[1], r = dx * h.R[0] + dy * h.R[1], f = dx * h.F[0] + dy * h.F[1], r2 = clamp(r, -yd(6), yd(6)), f2 = clamp(f, -yd(4.8), yd(4.8)); if (r !== r2 || f !== f2) { if (i === me) off = true; b.x = h.t[0] + h.R[0] * r2 + h.F[0] * f2; b.y = h.t[1] + h.R[1] * r2 + h.F[1] * f2; } q.x = b.x; q.y = b.y; q.lie = T.TEE; q.holed = h.st[i].out; }); ball.x = p.x; ball.y = p.y;
  const e = h.ev, you = p.human && !G.auto, Me = p.name.toUpperCase(); h.ev = null; if (e) G.callout = null; banner(e === 'kill' ? 'GOT ' + G.players[h.who].name.toUpperCase() : e === 'self' ? 'RAN INTO POISON' : e === 'poison' ? (you ? 'YOU ARE POISON' : Me + ' IS POISON') : e === 'half' ? 'HALFWAY' : off ? 'OFF THE TEE' : 'NO TOUCH', e === 'kill' ? ADV.alive(h.st).length + ' LEFT' : e === 'self' ? p.name.toUpperCase() + ' IS OUT' : e === 'poison' ? (you ? 'TOUCH A BALL TO KNOCK THEM OUT' : 'STAY AWAY FROM THAT BALL') : e === 'half' ? (you ? 'NOW HIT THE FIRST MARKER' : Me + ' IS ON THE WAY BACK') : off ? 'BACK ON AT THE EDGE' : fmtDist(Math.hypot(killTarget(me).x - p.x, killTarget(me).y - p.y), true) + ' TO THE ' + (h.st[me].stage < 2 ? '' : 'BALL: ') + killTarget(me).t, 1.6, e === 'self' ? '#ff6a5a' : e ? '#7dff6a' : '#ffe9a0'); }
function killVis(add) { const h = G.adv.h; if (!h.post) return; const aim = ['aim', 'power', 'return', 'handoff'].includes(G.phase) && G.cur >= 0 && h.st[G.cur].stage;
  h.post.forEach((q, w) => add({ k: 'dash', x: q[0], y: q[1], draw: p => { const hp = Math.max(6, .42 * p.s), wp = Math.max(3, .15 * p.s), x = Math.round(p.x - wp / 2), y = Math.round(p.y - hp), col = w ? '#ff4a3a' : '#3f8aff'; ctx.fillStyle = 'rgba(30,10,30,.4)'; ctx.fillRect(x - 2, Math.round(p.y) - 1, wp + 5, 3); ctx.fillStyle = '#17121f'; ctx.fillRect(x - 1, y - 1, wp + 2, hp + 2); ctx.fillStyle = col; ctx.fillRect(x, y, wp, hp); ctx.fillStyle = '#fff'; ctx.fillRect(x, y + hp * .3, wp, hp * .2); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(x, y, Math.max(1, wp * .25), hp);
    if (aim === (w ? 0 : 1)) { const by = y - 12 - (settings.reduce ? 0 : Math.round(Math.abs(Math.sin(performance.now() / 260)) * 4)); ctx.fillStyle = '#17121f'; for (let k = 0; k < 6; k++) ctx.fillRect(Math.round(p.x) - 6 + k, by + k - 1, 12 - k * 2, 2); ctx.fillStyle = '#ffd23f'; for (let k = 0; k < 5; k++) ctx.fillRect(Math.round(p.x) - 5 + k, by + k - 1, 10 - k * 2, 1); } } }));
  G.players.forEach((q, i) => { if (i === G.cur || h.st[i].out) return; const b = h.b[i]; add({ k: 'dash', x: b.x, y: b.y, draw: p => { const d = Math.max(4, Math.round(BALL_D * 2.3 * p.s)), x = Math.round(p.x - d / 2), y = Math.round(p.y - d), ps = h.st[i].stage === 2; ctx.fillStyle = 'rgba(30,10,30,.45)'; ctx.fillRect(x, Math.round(p.y) - 1, d + 1, 2); ctx.fillStyle = ps ? '#2f7a1a' : '#8a93a8'; ctx.fillRect(x + 1, y, d - 2, d); ctx.fillRect(x, y + 1, d, d - 2); ctx.fillStyle = ps ? '#9be05a' : q.human ? '#ffe680' : '#ffffff'; ctx.fillRect(x + 1, y + 1, Math.max(1, d - 3), Math.max(1, d - 3)); txt(q.name.toUpperCase(), p.x, y - 11, 8, ps ? '#9be05a' : '#fff', 'center'); } }); }); }
/* what the panel over the course says while a side game is on */
function advHud(p) { if (G.mode !== 'adv' || !G.adv) return null; const A = G.adv, h = A.h, P = G.players, N = i => i == null || i < 0 ? '–' : P[i].name.toUpperCase(), o = {};
  if (A.id === 'bbb') o.line = `BINGO ${N(h.bingo)}<br>BANGO ${N(h.bango)}<br>BONGO ${N(h.bongo)}`;
  if (A.id === 'wolf') o.line = h.mate === null ? 'WOLF ' + N(h.wolf) : h.mate < 0 ? 'LONE WOLF ' + N(h.wolf) : `WOLF ${N(h.wolf)}<br>WITH ${N(h.mate)}`;
  if (A.id === 'three') { o.line = 'BAG ' + bagTxt(p.bag); if (p.club === PT && bladed(p)) o.hClub = 'PUTTING WITH ' + CLUBS[p.bag.filter(c => c !== 0).pop() || 0].id; }
  if (A.id === 'worst' && h.cur) o.line = (h.cur.first ? 'SECOND BALL' : 'FIRST BALL') + (h.cur.first && h.cur.first.holed ? '<br>FIRST ONE IS IN' : '');
  if (A.id === 'kill' && h.st) { const i = G.cur, s = h.st[i], L = ADV.alive(h.st); if (s && L.length > 1 && !s.out) { const q = killTarget(i); o.hYd = fmtDist(Math.hypot(q.x - p.x, q.y - p.y), true); o.hFront = q.t; } o.hClub = CLUB_NAMES[CLUBS[h.club].id]; o.hInfo = L.length + ' STILL IN'; const ps = L.filter(k => h.st[k].stage === 2).map(N); o.line = ps.length ? 'POISON ' + ps.map(esc).join(', ') : 'NO POISON YET'; }
  return o; }
/* points and results */
function advTable() { const A = G.adv, pts = A.id === 'bbb' || A.id === 'wolf', rows = (A.sides || G.players.map((_, i) => [i, i])).map((s, k) => ({ s, k, tot: pts ? A.pts[s[0]] : A.log.reduce((a, l) => a + l.sc[s[0]], 0) })), par = A.log.reduce((a, l) => a + l.par, 0), L = A.log.slice(Math.floor(Math.max(0, A.log.length - 1) / 9) * 9); rows.sort((a, b) => pts ? b.tot - a.tot : a.tot - b.tot);
  return `<div class="scroll"><table class="sc adv${L.length > 3 ? ' nine' : ''}"><thead><tr><th></th><th>Golfer</th>${L.map(l => `<th>${l.n}</th>`).join('')}<th>${pts ? 'Pts' : 'Tot'}</th>${pts ? '' : '<th>±</th>'}</tr></thead><tbody>${rows.map(r => `<tr><td class="pos">${rows.findIndex(q => q.tot === r.tot) + 1}</td><td><img class="pt" src="${SPR[G.players[r.s[0]].name].src}" alt="">${esc(sideName(r.s))}<span class="tag ${r.s.some(i => G.players[i].human) ? 'hum' : 'cpu'}">${r.s.some(i => G.players[i].human) ? 'You' : 'CPU'}</span></td>${L.map(l => `<td>${pts ? l.pts[r.s[0]] || '·' : l.sc[r.s[0]]}</td>`).join('')}<td class="pts">${r.tot}</td>${pts ? '' : `<td class="${r.tot < par ? 'under' : r.tot > par ? 'over' : ''}">${A.log.length ? relTxt(r.tot - par) : '—'}</td>`}</tr>`).join('')}</tbody></table></div>`; }
function advHoleDone() { if (G.phase === 'holeDone') return; G.phase = 'holeDone'; const A = G.adv, h = A.h, P = G.players, k = cupK(), H_ = hole(), N = i => esc(P[i].name); if (A.id === 'kill') { advFinal(); return; }
  P.forEach(p => { p.scores[k] = p.strokes; p.pens[k] = p.penNow; }); const sc = P.map(p => p.strokes); let pts = P.map(() => 0), note = '';
  if (A.id === 'bbb') { const L = [['Bingo', h.bingo, 'first on the green'], ['Bango', h.bango, 'closest once everyone was on'], ['Bongo', h.bongo, 'first in the hole']]; L.forEach(q => { if (q[1] != null && q[1] >= 0) pts[q[1]]++; }); note = L.map(q => `<li><b>${q[0]}</b> ${q[1] != null && q[1] >= 0 ? N(q[1]) + ', ' + q[2] : 'nobody'}</li>`).join(''); }
  if (A.id === 'wolf') { const m = h.mate == null ? -1 : h.mate, r = ADV.wolfScore(sc, h.wolf, m); pts = r.pts; const W_ = m < 0 ? N(h.wolf) + ' (Lone Wolf)' : N(h.wolf) + ' and ' + N(m); note = `<li>${r.win === null ? W_ + ' tied the others. No points.' : r.win === 'wolf' ? W_ + ' won the hole' + (m < 0 ? ' alone: 4 points.' : ': 2 points each.') : listTxt(r.b.map(N)) + ' beat ' + W_ + ': 2 points each.'}</li>`; }
  pts.forEach((v, i) => { A.pts[i] += v; }); A.log.push({ n: H_.n, par: H_.par, sc, pts }); const last = G.holeIdx >= cupLast();
  $('#holeBody').innerHTML = `<div class="head"><h2>Hole ${H_.n} · ${esc(H_.name)}</h2><span class="muted">${esc(ADV.GAMES[A.id].name)}</span></div>${H_.W ? '<canvas id="hMap" class="cmap" aria-label="Course map with every hole"></canvas>' : ''}
    <div class="plate box">${note ? `<ul class="advr">${note}</ul>` : ''}${advTable()}${A.sides ? '' : moodRow(P.map((p, i) => { const up = A.id === 'three' ? p.strokes - H_.par : pts[i] ? -1 : 2; return [p.name, up < 0 ? 1 : up === 0 ? 0 : up === 1 ? 2 : 3]; }))}</div>
    <div class="foot"><button class="btn alt" id="hTitle">Quit game</button><button class="btn" id="hNext">${last ? 'Final result' : 'Next hole'}</button></div>`;
  if (H_.W) wholeMap($('#hMap'), H_.W, CUP.base, CUP.n, last ? G.holeIdx : G.holeIdx + 1, G.holeIdx); const go = () => { if (last) advFinal(); else { G.rideFrom = H_.W ? H_.wi : null; G.holeIdx++; startHole(); } };
  $('#hNext').onclick = () => { Snd.play('ui'); go(); }; $('#hTitle').onclick = () => { Snd.play('ui'); advExit(); openAdv(); }; show('hole'); setTimeout(() => Snd.play('hapCheck'), 150); if (G.auto) setTimeout(go, 20); }
function advFinal() { const A = G.adv, P = G.players, g = ADV.GAMES[A.id], S = A.S, sides = A.sides || P.map((_, i) => [i, i]); let win, sub;
  if (A.id === 'kill') { const L = ADV.alive(A.h.st), top = Math.max(...L.map(i => A.h.st[i].stage)); win = L.length === 1 ? L : L.filter(i => A.h.st[i].stage === top); sub = L.length === 1 ? 'Last ball standing after ' + A.h.turns + ' turns' : 'Time ran out with ' + L.length + ' still in'; }
  else { const pts = A.id === 'bbb' || A.id === 'wolf', tot = sides.map(s => pts ? A.pts[s[0]] : A.log.reduce((a, l) => a + l.sc[s[0]], 0)), par = A.log.reduce((a, l) => a + l.par, 0); win = ADV.leaders(tot, !pts); sub = pts ? tot[win[0]] + ' points over ' + A.log.length + ' holes' : tot[win[0]] + ' strokes · ' + relTxt(tot[win[0]] - par); }
  const solo = sides.length === 1, names = win.map(k => sideName(sides[k])), mine = win.some(k => sides[k].some(i => P[i].human)), W1 = P[sides[win[0]][0]]; if (mine && !solo) { const d = store.get(AKEY, {}); d.wins = d.wins || {}; d.wins[A.id] = (d.wins[A.id] || 0) + 1; store.set(AKEY, d); }
  $('#finalBody').innerHTML = `<div class="head"><h2>${esc(g.name)}</h2><span class="muted">${esc(courseNow().club)}</span></div><div class="plate box"><div class="champ"><div class="mood big" role="img" aria-label="${esc(W1.name)} celebrating"><i class="party" style="background-image:url(${moodSrc(W1.name)})"></i></div><div><div class="px">${solo ? 'Round complete' : esc(listTxt(names)) + (win.length > 1 ? ' share it' : A.id === 'worst' && sides[win[0]][0] !== sides[win[0]][1] ? ' win!' : ' wins!')}</div><div style="font-size:22px">${esc(sub)}</div></div></div>${A.id === 'kill' ? moodRow(P.map((p, i) => [p.name, win.includes(i) ? 1 : 3])) : advTable()}</div>
    <div class="foot"><button class="btn alt" id="fTitle">World map</button><button class="btn alt" id="fSetup">More games</button><button class="btn big" id="fRe">Play again</button></div>`;
  $('#fRe').onclick = () => { Snd.play('ui'); advExit(); startAdv(S); }; $('#fSetup').onclick = () => { Snd.play('ui'); openAdv(); }; $('#fTitle').onclick = () => { Snd.play('ui'); show('tour'); }; advExit(); show('final'); Snd.play(mine ? 'winner' : 'clap'); if (mine && !solo) window.LIFE.party($('#finalBody .champ').parentNode, false); }

/* ---------- main loop ---------- */
let last = performance.now(), settleT = 0, paused = false, tourTick = 0;
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; try { pollPad(dt); } catch (e) { }
  try { powSync(dt); tbarSync(); itemTick(dt); itemHud(); } catch (e) { } SQ.forEach(q => q.step(dt));
  Snd.meter((G.phase === 'power' || G.phase === 'return') && !paused && $('#game').classList.contains('on') ? clamp(M.u, 0, 1) : -1);
  const on = $('#game').classList.contains('on') && COURSE;
  if (on && !paused) { const n = G.speed > 1 ? G.speed : 1; for (let i = 0; i < n; i++) { if (BL.on) { updateBacklot(dt); if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.life) G.banner = null; } } else update(dt); } }
  if (on && BL.on) { drawBacklot(); ppGrade(); if (G.banner) drawHUDBannerOnly(); } else if (on) draw(); else if ($('#title').classList.contains('on')) drawTitle(now / 1000); else if ($('#tour').classList.contains('on')) { const M = TOUR.M, k = keys, q = !$('#ovWorld').classList.contains('on'); M.keys = q ? { l: k.ArrowLeft || k.a ? 1 : 0, r: k.ArrowRight || k.d ? 1 : 0, u: k.ArrowUp || k.w ? 1 : 0, d: k.ArrowDown || k.s ? 1 : 0 } : {}; TOUR.mapDraw($('#tourCv'), $('#tPanel').offsetHeight); if ((tourTick = (tourTick + 1) % 15) === 0) tourPanel(); }
  requestAnimationFrame(tick);
}
function update(dt) {
  const p = curP(), fast = (G.ff && p && !p.human) ? 4 : 1, sdt = dt * fast;
  try { liveTick(dt); } catch (e) { }
  if (G.banner) { G.banner.t += sdt; if (G.banner.t > G.banner.life) G.banner = null; }
  if (G.react) { G.react.t += sdt; if (G.react.t > G.react.life) G.react = null; } G.shake = Math.max(0, (G.shake || 0) - dt * 8);
  G.flash = Math.max(0, (G.flash || 0) - dt * 2.5); if (G.callout) { G.callout.t += dt; if (G.callout.t > G.callout.life) G.callout = null; } if (G.spPlate) { G.spPlate.t += dt; if (G.spPlate.t > G.spPlate.life) G.spPlate = null; } updateFx(dt);
  if (G.freeze > 0) { G.freeze -= dt; return; }
  overSync(dt); if (G.mode === 'dash' && typeof dashUpdate === 'function' && dashUpdate(dt)) return;
  if (G.phase === 'flyover') { updateFlyover(dt); return; }
  if (p && p.human && !G.auto && G.phase === 'aim') {
    const putt = p.club === PT, rate = (putt ? .22 : .5) * dt; let moved = false;
    const kL = keys.ArrowLeft || keys.a || keys.A || hold.l || hold.padL, kR = keys.ArrowRight || keys.d || keys.D || hold.r || hold.padR, kU = keys.ArrowUp || keys.w || keys.W || keys.padUp, kD = keys.ArrowDown || keys.s || keys.S || keys.padDn;
    if (kL) { G.aim -= rate; moved = true; } if (kR) { G.aim += rate; moved = true; }
    if (kU || kD) { const m = carryMax(p), st = (putt ? yd(2.5) : clamp(m * .35, yd(8), yd(60))) * dt; G.tgt = clamp(G.tgt + (kU ? st : -st), putt ? yd(.5) : yd(3), m); moved = true; frameFor(p); }
    if (moved) aimCamTarget();
  }
  updateMeter(sdt); updateCPU(sdt);
  if (G.phase === 'swing' && M.launched) G.phase = 'flight';
  if (G.phase === 'flight' || G.phase === 'result') M.animT = (M.animT || 0) + dt * 1000;
  if (G.phase === 'flight') {
    if (G.ring) G.prevPos = [ball.x, ball.y, ball.z];
    G.flightT += sdt; if (G.cpuSpin && G.flightT > G.cpuSpin.at) { applySpin(G.cpuSpin.dir); G.cpuSpin = null; }
    if (G.spTrail && ball.mode !== 'rest' && ball.mode !== 'cup' && Math.random() < .8) emit(ball.x, ball.y, ball.z, (Math.random() - .5) * .6, (Math.random() - .5) * .6, Math.random() * .8, .6, .12, Math.random() < .6 ? G.spTrail : '#ffffff', 0);
    if (G.pureTrail && ball.mode === 'air' && Math.random() < .7) emit(ball.x, ball.y, ball.z, (Math.random() - .5) * .8, (Math.random() - .5) * .8, (Math.random() - .5) * .8, .5, .1, Math.random() < .5 ? '#ffe680' : '#ffffff', 0);
    if (G.net) netStep(sdt); let acc = G.net ? 0 : sdt; while (acc > 1e-6) { const h = Math.min(acc, 1 / 120), pv = [ball.x, ball.y, ball.z]; stepBall(ball, h, COURSE, ballEvent); if (G.ring && ball.mode === 'air') ringCross(pv, ball); acc -= h; if (advIs('kill')) { killStep(h); continue; } if (ball.mode === 'rest' || ball.mode === 'cup' || ball.t > 40) break; }
    if (ball.t > 40) ball.mode = 'rest';
    if (G.follow && G.flightT > .35) { const F = norm(Math.sin(G.shotYaw), Math.cos(G.shotYaw)); const gb = gz(ball.x, ball.y); if (!G.landed && G.flightT > .8 && ball.z - gb < .25) G.landed = true; const bk = G.landed ? 12 : 22; Object.assign(camT, { x: ball.x - F[0] * bk, y: ball.y - F[1] * bk, z: gb + (G.landed ? 4.9 : 7.3) + Math.max(0, ball.z - gb) * .55, yaw: G.shotYaw, pitch: (G.landed ? 19 : 16) * DEG, f: FOCAL }); }
    if ((ball.mode === 'rest' || ball.mode === 'cup') && !(advIs('kill') && killMoving() && ball.t < 40) && !(G.net && netHold())) { settleT += sdt; if (settleT > .45) { settleT = 0; G.phase = 'result'; G.resT = 0; settle(); lookAtResult(); } }
  } else if (G.phase === 'result') { G.resT += sdt; const need = Math.max(G.banner ? Math.min(G.banner.life - G.banner.t, 2.2) + .3 : .6, G.react ? G.react.life - G.react.t : 0); if (G.resT > need) { G.banner = null; G.phase = 'pre'; nextTurn(); } }
  const k = 1 - Math.exp(-dt * fast * (G.phase === 'aim' ? OV.t < .9 ? 5 : 14 : G.phase === 'flight' ? 3 : OV.t < 1.2 ? 7 : 4));
  cam.x = lerp(cam.x, camT.x, k); cam.y = lerp(cam.y, camT.y, k); cam.z = lerp(cam.z, camT.z, k); cam.pitch = lerp(cam.pitch, camT.pitch, k); cam.f = lerp(cam.f || FOCAL, camT.f || FOCAL, k); cam.yaw += angDiff(camT.yaw - cam.yaw) * k;
}
function lookAtResult() { // show where it ended (or the relief marker)
  const p = curP(), tx = G.relief ? G.relief.x : p.x, ty = G.relief ? G.relief.y : p.y, yaw = G.shotYaw || G.aim, F = [Math.sin(yaw), Math.cos(yaw)], fr = advIs('kill') ? solveFrame(7, 'putt', tx, ty, yaw) : solveFrame(28, 'chip', tx, ty, yaw);
  Object.assign(camT, { x: tx - F[0] * fr.back, y: ty - F[1] * fr.back, z: fr.hc + gz(tx, ty), yaw, pitch: fr.pitch, f: fr.f });
}
function draw() {
  if (G.phase === 'flyover' && G.dioT >= 0) { try { drawDioIntro(); return; } catch (e) { console.warn(e); G.dioT = -1; } }
  basis(); const sk = !settings.reduce && G.shake > 0 ? G.shake : 0; ctx.setTransform(1, 0, 0, 1, Math.round((Math.random() - .5) * sk * 2), Math.round((Math.random() - .5) * sk * 2)); G.tagAt = null; drawWorld(); const p = curP();
  if (p && G.phase !== 'flyover' && G.phase !== 'pre') {
    if (['flight', 'result', 'swing'].includes(G.phase) && ball.trail && ball.trail.length) drawTrail(ball.trail); drawFlightDepth();
    if (p.human || G.phase !== 'aim' || true) drawAimGuide(p);
    if (['aim', 'power', 'return', 'swing', 'flight', 'handoff'].includes(G.phase)) drawGolfer(); else if (G.phase === 'result') drawMood(p);
    if (G.phase === 'flight' || (G.phase === 'result' && ball.mode !== 'cup')) drawBall(ball); else if (!p.holed && G.phase !== 'result' && !OV.on) drawBall(p);
  }
  drawRings(); if (G.calib) drawCalibration(); drawFx(); if (G.flash > 0) { ctx.fillStyle = `rgba(255,250,230,${G.flash})`; ctx.fillRect(0, 0, W, H); }
  if (G.range && p && p.name === 'Pablo' && G.phase === 'aim') drawRangefinder(p);
  try { drawItemFx(); } catch (e) { }
  try { liveGrade(); lifeAir(); liveGolfer(p); if (liveOn() && LIVE.V.night > .35 && p && G.phase !== 'flyover' && G.phase !== 'pre') { if (G.phase === 'flight' || (G.phase === 'result' && ball.mode !== 'cup')) drawBall(ball); else if (!p.holed && G.phase !== 'result' && !OV.on) drawBall(p); } } catch (e) { console.warn(e); }
  try { lightAir(); } catch (e) { console.warn(e); }
  ppGrade(); if (G.tagAt) pinTag(G.tagAt[0], G.tagAt[1]);
  ctx.setTransform(1, 0, 0, 1, 0, OY); drawHUD(); drawReact(); drawSpecialPlate(); drawCallout(); drawSpinPrompt(); updateHud();
  if (G.mode === 'dash') try { dashSpeedLines(); dashHud(); } catch (e) { console.warn(e); }
  { const now = performance.now(), dt = Math.min(.05, ((now - (RV.last || now)) / 1000) * (G.ff ? 1 : 1)); RV.last = now; try { drawReveals(dt); } catch (e) { console.warn(e); } }
}

/* ---------- title scene ---------- */
const tcan = $('#titleCanvas'), tctx = tcan.getContext('2d');
let titleCache = null;
const ccan = $('#titleCrew'), cctx = ccan.getContext('2d');
function drawTitle(t) {
  if (document.body.classList.contains('posterOn')) return; // the poster is the start page; the drawn title scene stays as the fallback
  const vw = innerWidth, vh = innerHeight, Ht = vh > vw ? 420 : 288, Wt = Math.round(clamp(Ht * vw / vh, 180, 720));
  if (tcan.width !== Wt || tcan.height !== Ht) { tcan.width = Wt; tcan.height = Ht; titleCache = null; }
  const x = tctx; x.imageSmoothingEnabled = false; if (!titleCache) titleCache = buildTitleBg(Wt, Ht);
  TOUR.titleMap(x, Wt, Ht, settings.reduce ? 0 : t);
  x.drawImage(titleCache.land, 0, 0);
  /* The crew is drawn on its own layer at the screen's real resolution, straight from the full 128x192 art at a whole number of
     device pixels per art pixel, so every golfer stays crisp instead of being shrunk to the small sheet and then stretched back up. */
  const dpr = Math.min(3, devicePixelRatio || 1), cw = Math.round(vw * dpr), ch = Math.round(vh * dpr), c = cctx;
  if (ccan.width !== cw || ccan.height !== ch) { ccan.width = cw; ccan.height = ch; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch); c.imageSmoothingEnabled = false;
  const kx = cw / Wt, ky = ch / Ht;
  for (const m of titleCache.crew) { const s = SPR[m.name]; if (!s) continue; const art = s.full || s.img, sil = s.full ? s.fullSil : s.sil, r = art.width / s.w;
    const q0 = ky / r, q = Math.abs(q0 - Math.round(q0)) < .2 ? Math.round(q0) : q0, bob = Math.round(Math.max(0, Math.sin(t * 2.2 + m.ph))) * q * 2, X = Math.round(m.x * kx), Y = Math.round(m.y * ky);
    const ax = s.ax * r * q, ay = s.ay * r * q, h = art.height * q;
    c.save(); c.globalAlpha = .38; c.setTransform(q, 0, -1.9 * q, .22 * q, X - ax + 1.9 * h, Y - .22 * h); c.drawImage(sil, 0, 0); c.restore();
    c.drawImage(art, Math.round(X - ax), Math.round(Y - ay - bob), art.width * q, h); }
  c.drawImage(titleCache.front, 0, 0, cw, ch);
}
function buildTitleBg(Wt, Ht) {
  const port = Ht > Wt, [sky] = cv(1, 1), [land, l] = cv(Wt, Ht), [front] = cv(Wt, Ht), top = Math.round(Ht * (port ? .56 : .62));
  for (let i = 0; i < Wt; i++) { const y = top + Math.round((i / Wt - .5) ** 2 * 34 + Math.sin(i / 23) * 1.5); l.fillStyle = '#17321a'; l.fillRect(i, y - 2, 1, 3); for (let j = y; j < Ht; j++) { const k = (j - y) / (Ht - y), b = Math.floor((j - y) / (5 + k * 16)) % 2, h = hash2(i, j); l.fillStyle = h < .04 ? '#a3d95c' : h > .97 ? '#4d8a2c' : b ? '#7cc040' : '#6bb035'; l.fillRect(i, j, 1, 1); } }
  const fx = Math.round(Wt * .84), fy = top + 5; l.fillStyle = '#2c5a20'; l.fillRect(fx - 7, fy + 1, 15, 3); l.fillStyle = '#17121f'; l.fillRect(fx - 1, fy - 40, 3, 42); l.fillRect(fx, fy - 41, 19, 14); l.fillStyle = '#fff'; l.fillRect(fx, fy - 40, 1, 41); l.fillStyle = '#ff4a3a'; l.fillRect(fx + 1, fy - 40, 17, 12); l.fillStyle = '#ff8a6a'; l.fillRect(fx + 1, fy - 40, 17, 2);
  const ty0 = Math.round(Ht * (port ? .6 : .66)), ty1 = Math.round(Ht * .93), tw0 = Math.min(Wt * .7, 360), tw1 = Math.min(Wt * .98, 560), tc = Wt * .5;
  const names = ROSTER.map(r => r.name), avg = 52; let rows = 1; while (Math.ceil(10 / rows) * avg * .78 > tw0 * 1.05 && rows < 4) rows++;
  const per = Math.ceil(10 / rows), crew = [];
  for (let r = 0; r < rows; r++) { const row = names.slice(r * per, r * per + per), y = Math.round(lerp(ty0 + 30, ty1 - 6, rows === 1 ? .6 : r / (rows - 1))), w = lerp(tw0, tw1, (y - ty0) / (ty1 - ty0)) * .86;
    row.forEach((n, i) => crew.push({ name: n, x: Math.round(tc - w / 2 + (i + .5) * w / row.length + (r % 2 ? 8 : 0)), y, ph: i + r * 2 })); }
  return { sky, land, front, crew, artK: .55 };
}

/* ---------- screens ---------- */
/* Screen change: a Bayer-dither dissolve sweeping corner to corner (original canvas code; idea from cashew-olddew/Universal-Transition-Shader) */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function wipe(col = '#17121f', dur = 320) { if (settings.reduce || RM) return; let c = $('#wipe'); if (!c) { c = document.createElement('canvas'); c.id = 'wipe'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c); }
  const cs = 6, w = Math.ceil(innerWidth / cs), h = Math.ceil(innerHeight / cs); c.width = w; c.height = h; const x = c.getContext('2d'); c.style.display = 'block'; const t0 = performance.now(); cancelAnimationFrame(c._raf);
  const step = now => { const t = Math.min(1, (now - t0) / dur), q = Math.floor(t * 10) / 10; x.clearRect(0, 0, w, h); x.fillStyle = col;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const th = BAYER4[(i & 3) + (j & 3) * 4] / 16 * .45 + ((w - i) / w + j / h) / 2 * .55; if (th > q) x.fillRect(i, j, 1, 1); }
    if (t < 1) c._raf = requestAnimationFrame(step); else c.style.display = 'none'; }; c._raf = requestAnimationFrame(step); }
function show(id) { if (G.net && ['title', 'modes', 'tour', 'setup', 'season', 'rings', 'passport'].includes(id)) netExit(); if (id === 'tour' && !$('#tour').classList.contains('on')) setTimeout(tourEnter, 0); const prev = document.querySelector('.screen.on'); if (prev && prev.id !== id) { wipe(); if (id !== 'game') Snd.play('swoosh'); } setTimeout(liveAudio, 0); if (prev && prev.id !== id && id !== 'game') Snd.play('swoosh');
  Snd.setSong(id === 'game' ? 'course' : 'title'); Snd.setEnv(id === 'game' ? 'course' : id === 'title' ? 'title' : null); document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); document.querySelectorAll('.ov').forEach(o => o.classList.remove('on')); paused = false; if (id === 'game') layout(); }
/* Upright phones get every menu on one screen: index.html's phone block does the layout, and this shrinks whatever is still too tall (a little, never to unreadable). */
const PHONE = matchMedia('(max-width:600px) and (orientation:portrait)'), FITS = ['setup', 'select', 'hole', 'final', 'rings', 'season', 'online'];
function fitMenu() { const s = document.querySelector('.screen.on'); if (!s || !FITS.includes(s.id)) return; const w = s.querySelector('.wrap'); if (!w) return; w.style.zoom = ''; if (!PHONE.matches || s.classList.contains('hub')) return; const over = () => s.scrollHeight > s.clientHeight; if (!over()) return;
  let lo = .74, hi = 1; w.style.zoom = lo; if (over()) { w.style.zoom = .9; return; } for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; w.style.zoom = m; if (over()) hi = m; else lo = m; } w.style.zoom = lo; } // still too long at the smallest size: it scrolls
{ const ob = new MutationObserver(() => fitMenu()); FITS.forEach(id => { const s = document.getElementById(id); if (!s) return; ob.observe(s, { attributes: true, attributeFilter: ['class'] }); ob.observe(s, { childList: true, subtree: true }); s.addEventListener('load', fitMenu, true); }); addEventListener('resize', () => setTimeout(fitMenu, 30)); if (document.fonts) document.fonts.ready.then(fitMenu); }
function openInfo(title, html) { Snd.play('pop'); $('#inT').textContent = title; $('#inB').innerHTML = html; $('#ovInfo').classList.add('on'); $('#ovInfo .plate').scrollTop = 0; $('#inX').focus(); }
let setupH = 1, setupC = 3; // default field: you + 3 CPU golfers
function openSetup() { show('setup'); renderSetup(); syncAura(); }
function renderSetup() {
  setupC = Math.min(setupC, ROSTER.length - setupH); $('#hVal').textContent = setupH; $('#cVal').textContent = setupC;
  $('#hMinus').disabled = setupH <= 1; $('#hPlus').disabled = setupH >= ROSTER.length; $('#cMinus').disabled = setupC <= 0; $('#cPlus').disabled = setupH + setupC >= ROSTER.length;
  $('#fieldNote').textContent = `Field: ${setupH + setupC} of ${ROSTER.length} golfers. Each golfer can be picked once. The first tee goes in this order.`;
  $('#cupPick').hidden = CUP.id === 'world'; $('#cupPick').innerHTML = HOME_CUPS.map(id => CUPS[id]).map(c => `<button class="opt cupb" data-cup="${c.id}" aria-pressed="${c === CUP}"><b>${c.pick}</b><small>${c.len}</small></button>`).join('');
  { const o = $('#wOpts'); o.hidden = CUP.id !== 'world'; if (CUP.id === 'world') { const R = WM.rounds; o.innerHTML = (R.length > 1 ? R.map((r, i) => `<button class="opt cupb" data-r="${i}" aria-pressed="${i === WM.k}"><b>${esc(r.name || 'Main')}</b><small>${r.n} holes</small></button>`).join('') : '') + worldSpans(WM.count).map(([id, l]) => `<button class="opt cupb" data-s="${id}" aria-pressed="${id === WM.span}"><b>${l}</b></button>`).join('');
      const f = store.get(WENV, {})[WM.M.id] || ''; o.insertAdjacentHTML('beforeend', `<label id="wScn">Scenery <select aria-label="Scenery"><option value="">Match the real place</option>${Object.entries(window.ENV.K).map(([id, k]) => `<option value="${id}"${id === f ? ' selected' : ''}>${esc(k.label)}</option>`).join('')}</select></label>`);
      o.querySelector('select').onchange = e => { const m = store.get(WENV, {}); if (e.target.value) m[WM.M.id] = e.target.value; else delete m[WM.M.id]; store.set(WENV, m); worldSet(WM.M, WM.k, WM.span); setCup('world'); renderSetup(); };
      o.querySelectorAll('button').forEach(b => b.onclick = () => { Snd.play('hapSel'); if (b.dataset.r) worldSet(WM.M, +b.dataset.r, WM.span); else worldSpan(b.dataset.s); setCup('world'); renderSetup(); }); } }
  $('#cupPick').querySelectorAll('button').forEach(b => b.onclick = () => { Snd.play('hapSel'); setCup(b.dataset.cup); settings.cup = CUP.id; saveSettings(); renderSetup(); });
  syncLiveUi(); $('#cupTitle').textContent = CUP.title; { const h0 = HOLES[CUP.base], m = $('#mMap'); m.hidden = !h0.W; if (h0.W) wholeMap(m, h0.W, CUP.base, CUP.n, -1, -1); const m2 = $('#mMap2'), two = !!h0.W && CUP.id === 'full'; m2.hidden = !two; if (two) wholeMap(m2, h0.W, CUP.base + 9, 9, -1, -1); } $('#cupWhere').textContent = CUP.where; $('#cupAbout').textContent = CUP.about; 
  $('#cupRule').textContent = `Stroke play: lowest total after ${CUP.n} holes wins. A tie for first goes to sudden death on ${titleCase(HOLES[cupLast()].name)}.`;
  $('#cupPen').textContent = CUP.id === 'world' ? 'Water and out-of-play ground: +1 stroke and a marked drop. Out of bounds: +1 and replay from the last spot.' : 'Water, scrub and backyards are penalty areas: +1 stroke and a marked drop. The open sand is a waste area, so play it as it lies.';
  $('#holeList').classList.toggle('many', CUP.n > 3); $('#holeList').innerHTML = cupHoles().map(h => { const y = Math.round(toYd(Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]))), nm = esc(titleCase(h.name)); return CUP.n > 3 ? `<li><span>${h.n} · ${nm}</span><span class="muted">Par ${h.par} · ${y}</span></li>` : `<li><span>Hole ${h.n} · ${nm} · Par ${h.par} · ${y} yd</span><span class="tag ok">READY</span></li>`; }).join('');
}
let picks = [], slotIdx = 0, focusName = null; // picks: one golfer per slot. Once every slot is filled you are looking over the group: slotIdx is the golfer being changed, or -1
const pickFull = () => { const n = slots().length; for (let i = 0; i < n; i++) if (!picks[i]) return false; return true; }, pickNext = () => slots().findIndex((_, i) => !picks[i]);
function slots() { const a = []; for (let i = 0; i < setupH; i++) a.push({ human: true, num: i + 1 }); for (let i = 0; i < setupC; i++) a.push({ human: false, num: i + 1 }); return a; }
function openSelect() { picks = []; slotIdx = 0; focusName = null; show('select'); renderSelect(); }
function renderSelect() {
  const sl = slots(), full = pickFull(), s = sl[slotIdx] || sl[0], act = slotIdx >= 0 && full, taken = new Set(picks.filter(Boolean).map(p => p.name));
  if (full) focusName = (picks[slotIdx] || picks[0]).name; else
  if (!focusName || taken.has(focusName)) focusName = ROSTER.find(r => !taken.has(r.name)).name;
  $('#selHead').textContent = act ? `Swap ${picks[slotIdx].name} for…` : full ? 'Tap a golfer to change them' : s.human ? `Player ${s.num} · pick your golfer` : `CPU ${s.num} · pick or randomize`;
  $('#selTag').style.visibility = full && !act ? 'hidden' : ''; $('#selTag').className = 'tag ' + (s.human ? 'hum' : 'cpu'); $('#selTag').textContent = s.human ? 'HUMAN P' + s.num : 'CPU ' + s.num;
  $('#lineup').innerHTML = sl.map((q, i) => { const p = picks[i], n = q.human ? 'P' + q.num : 'CPU' + q.num; return p ? `<button data-slot="${i}" aria-pressed="${i === slotIdx}" aria-label="Change ${n}, ${esc(p.name)}">${n}: ${esc(p.name)}</button>` : `<span>${n}: ${i === slotIdx ? '…' : '—'}</span>`; }).join('');
  $('#cards').innerHTML = ROSTER.map(r => { const t = taken.has(r.name), sp = SPR[r.name], owner = picks.find(p => p && p.name === r.name), hot = full ? act && picks[slotIdx].name === r.name : r.name === focusName;
    return `<button class="card${hot ? ' sel' : ''}${t ? full ? ' in' : ' taken' : ''}" role="option" aria-selected="${hot}" data-n="${esc(r.name)}" ${t && !full ? 'aria-disabled="true"' : ''}>${owner ? `<span class="tag ${owner.human ? 'hum' : 'cpu'} who">${owner.human ? 'P' + owner.num : 'CPU'}</span>` : ''}<span class="sp"><img src="${sp.src}" alt="" width="64" height="96"></span><span class="nm">${esc(r.name)}</span><span class="spn" style="color:${SPECIAL[r.special.id].col}">★ ${esc(r.special.name)}</span></button>`; }).join('');
  const g = ROSTER.find(r => r.name === focusName), sp = SPR[g.name];
  $('#detail').innerHTML = `<div class="big"><canvas id="selAnim" width="150" height="200" role="img" aria-label="${esc(g.name)}"></canvas></div><div><h3>${esc(g.name)}</h3>${STATS.map(k => `<div class="stat"><span>${esc(k.label)}</span><span class="bar">${Array.from({ length: 10 }, (_, i) => `<i class="${i < g[k.key] ? 'f' + (g[k.key] >= 9 ? ' hi' : '') : ''}"></i>`).join('')}</span><span>${g[k.key]}</span></div>`).join('')}</div><div class="spc" style="--spc:${SPECIAL[g.special.id].col}"><b>★ SPECIAL · ${esc(g.special.name)}</b><span>${esc(g.special.desc)}</span><small>One charge per round</small></div><div class="style">${esc(g.style)}</div>`;
  { const D = typeof dashSelect !== 'undefined' && dashSelect, Pr = typeof pracSelect !== 'undefined' && pracSelect, h4 = HOLES[typeof dashSelect !== 'undefined' && dashSelect ? dashCourseList('quick')[0] : pracHole == null ? CUP.base : pracHole], cup = cupHoles();
    const info = D ? `<b>CART DASH · ${esc(h4.name)}</b><br>Par ${h4.par} · ${Math.round(toYd(Math.hypot(h4.pin[0] - h4.tee[0], h4.pin[1] - h4.tee[1])))} yd<br>${esc(courseNow().name)}. Watch the water and grab the item boxes.` : Pr ? `<b>PRACTICE · ${esc(h4.name)}</b><br>Hole ${h4.n}, par ${h4.par}. Unlimited swings.` : `<b>${esc(CUP.title.toUpperCase())}</b><br>${cup.length > 3 ? `${cup.length} holes · par ${cup.reduce((a, h) => a + h.par, 0)} · ${Math.round(toYd(cup.reduce((a, h) => a + Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]), 0)))} yd<br>${esc(CUP.about)}` : cup.map(h => `H${h.n} ${esc(titleCase(h.name))} · par ${h.par}`).join('<br>')}`;
    const d = $('#detail'); d.insertAdjacentHTML('beforeend', `<div class="course">${info}</div>`); }
  selAnimStart(g.name);
  $('#selRandom').style.display = sl.length > 1 ? '' : 'none'; $('#selLock').textContent = full ? 'Tee off' : sl.filter((_, i) => !picks[i]).length === 1 ? 'Lock in & tee off' : 'Lock in';
}
const FS_IMG = {}; let selAnimName = null, selAnimT0 = 0, selAnimRaf = 0;
function selAnimStart(name) { // idle front sprite, then the golfer's front swing every few seconds
  if (selAnimName !== name || !SELFX.landed) { selAnimT0 = performance.now(); SELFX.landed = false; Snd.play('hapDrop'); } SELFX.won = false; selAnimName = name; const fg = FRONT_SWING && FRONT_SWING.golfers.find(g => g.name === name);
  if (fg && !FS_IMG[name]) { const im = new Image(); im.onload = () => { FS_IMG[name] = im; }; im.src = 'sprites/' + fg.sheet; }
  if (!selAnimRaf) { const loop = () => { selAnimRaf = 0; const c = document.getElementById('selAnim'); if (!c || !$('#select').classList.contains('on')) return; drawSelAnim(c); selAnimRaf = requestAnimationFrame(loop); }; selAnimRaf = requestAnimationFrame(loop); }
}
let selWin = null; const SELFX = { parts: [], last: 0 };
function drawSelAnim(c) { // the golfer sits in a reveal card: lands when focused, idles, plays its win cycle on Lock in
  const x0 = c.getContext('2d'), now = performance.now(), dt = Math.min(.05, (now - (SELFX.last || now)) / 1000); SELFX.last = now; x0.clearRect(0, 0, c.width, c.height);
  const g = ROSTER.find(r => r.name === selAnimName), land = (now - selAnimT0) / 1000, win = selWin && selWin.name === selAnimName ? (now - selWin.t0) / 1000 : null, w = c.width - 22, h = c.height - 14;
  if (land >= .32 && !SELFX.landed) { SELFX.landed = true; Object.assign(SELFX, { cx: c.width / 2, cy: c.height / 2, w, h }); rvBurst(SELFX, c.width / 2, c.height / 2, w, h, 'land'); Snd.play('hapLand'); }
  if (win != null && !SELFX.won) { SELFX.won = true; rvBurst(SELFX, c.width / 2, c.height / 2, w, h, 'win'); }
  drawRevealCard(x0, c.width / 2, c.height / 2, w, h, { name: selAnimName, label: g && g.special && g.special.name ? g.special.name.toUpperCase() : String(selAnimName || '').toUpperCase(), col: g && g.special && SPECIAL[g.special.id] ? SPECIAL[g.special.id].col : '#ffd23f', t: land, land: settings.reduce ? null : land, win,
    body: (bx, iL, iT, iW, iH) => { bx.save(); bx.translate(iL + iW / 2 - 75, iT + iH - 186); drawSelSprite(bx); bx.restore(); } });
  rvParts(x0, SELFX, dt);
}
function drawSelSprite(x) {
  const name = selAnimName, s = SPR[name], fg = FRONT_SWING && FRONT_SWING.golfers.find(g => g.name === name), im = FS_IMG[name]; x.imageSmoothingEnabled = false;
  const cyc = (performance.now() - selAnimT0) % 3600, feetY = 190;
  if (fg && im && cyc > 1600 && !settings.reduce) { let t = cyc - 1600, i = 0; while (i < fg.frames.length - 1 && t > fg.frames[i].durationMs) { t -= fg.frames[i].durationMs; i++; }
    const f = fg.frames[i], pv = FRONT_SWING.pivot, k = .8; x.drawImage(im, f.x, f.y, f.width, f.height, Math.round(75 - pv.x * k), Math.round(feetY - pv.y * k), Math.round(f.width * k), Math.round(f.height * k)); }
  else { const im2 = s.fullImg || (s.fullImg = Object.assign(new Image(), { src: s.src })); const k = .95; if (im2.complete) x.drawImage(im2, Math.round(75 - 64 * k), Math.round(feetY - 184 * k), Math.round(128 * k), Math.round(192 * k)); }
}
function lockPick(name) { // the card plays its win cycle, then the pick goes through
  if (selWin) return; if (pickFull()) return lockPickNow(name); if (settings.reduce || G.debug.skipFly || G.debug.fastSel) return lockPickNow(name);
  selWin = { name, t0: performance.now() }; SELFX.won = false; Snd.play('hapWin'); setTimeout(() => { selWin = null; lockPickNow(name); }, 950); }
/* Random fills everybody who is left. Press it again and the CPU golfers are drawn over. */
function pickRandom() { if (selWin) return; const sl = slots(), again = pickFull(); if (again) sl.forEach((q, i) => { if (!q.human) picks[i] = null; }); if (pickFull()) return;
  sl.forEach((q, i) => { if (picks[i]) return; const used = new Set(picks.filter(Boolean).map(p => p.name)); picks[i] = Object.assign({ name: drawOne(ROSTER.filter(r => !used.has(r.name))).name }, q); }); slotIdx = -1; Snd.play('hapSel'); renderSelect(); }
/* a tap on a golfer in the grid */
function pickTap(name) { if (selWin) return; if (!pickFull()) { if (picks.some(p => p && p.name === name)) return; focusName = name; } else { const at = picks.findIndex(p => p.name === name); if (at >= 0 && slotIdx >= 0 && at !== slotIdx && picks.length >= ROSTER.length) { [picks[at].name, picks[slotIdx].name] = [picks[slotIdx].name, name]; Snd.play('lock'); slotIdx = -1; renderSelect(); return; } else if (at >= 0) slotIdx = at === slotIdx ? -1 : at; else if (slotIdx >= 0) { picks[slotIdx].name = name; Snd.play('lock'); slotIdx = -1; renderSelect(); return; } else { Snd.play('bad'); return; } } Snd.play('tick'); renderSelect(); }
function pickSlot(i) { if (selWin || !picks[i]) return; if (pickFull()) slotIdx = i === slotIdx ? -1 : i; else { focusName = picks[i].name; picks[i] = null; slotIdx = i; } Snd.play('tick'); renderSelect(); }
function lockPickNow(name) { const sl = slots(); if (!pickFull()) picks[slotIdx] = Object.assign({ name }, sl[slotIdx]); Snd.play('lock');
  if (!pickFull()) { slotIdx = pickNext(); focusName = null; renderSelect(); window.scrollTo(0, 0); } else if (pracSelect) { pracSelect = false; setupC = 3; const pk = picks.slice(), keep = store.get(TKEY, null); G.debug.skipFly = true; startTournament(pk); G.debug.skipFly = false; if (pracHole != null) G.holeIdx = pracHole; startPractice(); G.practice.back = null; if (keep) store.set(TKEY, keep); else store.del(TKEY); } else if (typeof dashSelect !== 'undefined' && dashSelect) { dashSelect = false; setupC = 3; startDash(picks.slice(), DASH.pendingMode, DASH.pendingBL); } else startTournament(picks); }

function layout() {
  const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight, port = vh > vw * 1.05, st = $('#stage');
  document.body.classList.toggle('port', port); document.body.classList.toggle('land', !port);
  let w = vw, h;
  if (port) { const ctl = document.body.classList.contains('walking') ? $('#walk') : $('#controls'), ch = (ctl && ctl.offsetHeight) || 0, s0 = Math.max(vw / 512, (vh - ch) / (PH + 84)),
      nw = clamp(Math.round(vw / s0 / 2) * 2, 256, 512), s = vw / nw, nh = Math.max(PH, Math.round(vh / s)), below = Math.round(ch / s), oy = clamp(nh - PH - below, 0, 220); setView(nw, nh, oy); h = vh;
    st.style.setProperty('--ctlH', ((ctl && ctl.offsetHeight) || 0) + 'px'); st.style.setProperty('--bandTop', (oy * s) + 'px'); }
  else { setView(clamp(Math.round(PH * vw / vh / 2) * 2, 512, 640)); h = Math.round(vw * H / W); if (h > vh) { h = vh; w = Math.round(vh * W / H); } }
  st.style.width = w + 'px'; st.style.height = h + 'px'; st.style.setProperty('--u', (w / W) + 'px'); hudCache = {}; $('#game').style.justifyContent = port ? 'flex-start' : 'center'; titleCache = null;
}
function syncControls() {
  const p = curP(), on = !!(p && p.human && !G.auto && ['aim', 'power', 'return'].includes(G.phase)), aimOn = on && G.phase === 'aim';
  ['#bLeft', '#bRight', '#bClubDn', '#bClubUp', '#bClub', '#bLow'].forEach(s => $(s).disabled = !aimOn);
  const spinOn = !!(p && p.human && !G.auto && G.phase === 'flight' && ball.mode === 'air' && !ball.spin && !ball.putt); $('#bClubUp').textContent = spinOn ? 'TOP' : '▲'; $('#bClubDn').textContent = spinOn ? 'BACK' : '▼'; if (spinOn) { $('#bClubUp').disabled = false; $('#bClubDn').disabled = false; } $('#swing').disabled = !on && G.phase !== 'flyover';
  $('#bRange').hidden = !(p && p.name === 'Pablo' && p.human && !G.auto); $('#bRange').disabled = !aimOn || (p && p.club === PT); $('#bRange').setAttribute('aria-pressed', !!G.range); if (G.phase !== 'aim') G.range = false;
  { const b = $('#bView'), can = overCan(p); b.hidden = !(p && p.human && !G.auto) || !!G.ring || advIs('kill'); b.disabled = !aimOn || !can; b.setAttribute('aria-pressed', settings.overAim !== false); $('#viewLbl').textContent = settings.overAim !== false ? 'TOP' : 'BACK'; }
  if (p) { $('#clubLbl').textContent = CLUBS[p.club === PT && p.bag && bladed(p) ? p.bag.filter(c => c).pop() : p.club].id; $('#lowLbl').textContent = p.low ? 'LOW' : 'HIGH'; $('#bLow').setAttribute('aria-pressed', p.low); $('#bLow').disabled = !aimOn || p.club === PT; }
  if (advIs('kill')) { ['#bClubDn', '#bClubUp', '#bClub'].forEach(q => $(q).disabled = true); $('#clubLbl').textContent = CLUBS[G.adv.h.club].id; }
  document.body.classList.toggle('reduce', !!settings.reduce); $('#bSkip').hidden = G.phase !== 'flyover' || isPort(); // on a phone the big SWING button already says SKIP
  { const ul = $('#hud .ul'), ll = $('#hud .ll'); ll.style.top = isPort() && ul.offsetHeight ? ul.offsetTop + ul.offsetHeight + 7 + 'px' : ''; }
  { const b = $('#bSpecial'), why = p ? specialBlock(p) : 'No special'; if (p && p.armed && why) { p.armed = false; EST = null; } // a club or lie change can make it not apply
    b.hidden = !(p && p.human && !G.auto && spId(p)); if (!b.hidden) { const st = p.specialUsed ? 'used' : p.armed ? 'armed' : why ? 'na' : 'ready';
      b.dataset.state = st; b.style.setProperty('--spc', SPECIAL[spId(p)].col); b.disabled = !aimOn || st === 'used'; b.setAttribute('aria-pressed', !!p.armed);
      $('#spLbl').textContent = st === 'used' ? 'USED' : st === 'armed' ? 'ARMED' : 'SPECIAL'; b.title = p.g.special.name + ': ' + (st === 'used' ? 'already used this round' : why || p.g.special.desc);
      b.setAttribute('aria-label', 'Special, ' + p.g.special.name + ', ' + (st === 'used' ? 'used this round' : st === 'armed' ? 'armed' : why ? 'not available: ' + why : 'ready')); } }
  $('#swingLbl').textContent = G.phase === 'power' ? 'POWER' : G.phase === 'return' ? 'HIT' : G.phase === 'flyover' ? 'SKIP' : 'SWING';
}
function updatePhud() {
  const el = $('#phud'); if (!isPort() || !$('#game').classList.contains('on')) return; let html = '';
  if (BL.on) { html = `<div><b>THE BACK LOT</b><br>${esc(BL.name)} leads</div><div class="r"><b>${BL.t.toFixed(1)}s</b><br>${BL.inLot ? 'Shortcut' : 'Marked path'}</div><div class="full">Sprint ${'█'.repeat(Math.round(BL.stam / 2.6 * 10))}${'░'.repeat(10 - Math.round(BL.stam / 2.6 * 10))}${BL.winded ? ' winded' : ''}</div>`; }
  else { const h = hole(), p = curP(), w = wind(); html = `<div><b>${G.po ? 'SUDDEN DEATH ' + G.po.round : 'HOLE ' + h.n + ' · ' + esc(h.name)}</b><br>Par ${h.par} · ${Math.round(toYd(Math.hypot(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1])))} yd</div>`;
    if (p && G.phase !== 'flyover') { const kind = shotKind(p), putt = kind === 'putt', d = pinDistP(p), fr = frontDist(p, Math.atan2(h.pin[0] - p.x, h.pin[1] - p.y), d), rel = ((w.dir - cam.yaw) * 180 / Math.PI + 720) % 360, arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][Math.round(rel / 45) % 8];
      html += `<div class="r"><b>PIN ${fmtDist(d, putt)}</b><br>${fr != null ? 'Front ' + Math.round(toYd(fr)) + ' yd' : ''} · Wind ${w.mph} ${arrow}</div>`;
      html += `<div>${esc(p.name)} <span class="tag ${p.human ? 'hum' : 'cpu'}">${G.practice ? 'PRACTICE' : tagOf(p)}</span><br>${CLUBS[p.club].id} ${putt ? 'putt' : kind === 'chip' ? 'chip' : 'full'}${p.low && !putt ? ' low' : ''} · ${putt ? fmtDist(G.tgt, true) : Math.round(toYd(G.tgt)) + ' yd'}</div>`;
      let er = ''; if (!putt && ['aim', 'power', 'return'].includes(G.phase)) { const e = estimate(); er = `Carry ${Math.round(toYd(e.carry))} · Roll ${Math.round(toYd(e.roll))}${e.banked ? ' · bank' : ''}`; } else if (putt) er = 'Max ' + Math.round(toFt(G.puttMax)) + ' ft';
      html += `<div class="r">Lie: ${lieName(p.lie).toLowerCase()}<br>${er}</div>`;
      if (p.g.special) html += `<div class="full" style="color:${p.specialUsed ? '#8a7a96' : SPECIAL[p.g.special.id].col}">★ ${esc(p.g.special.name)} · ${p.specialUsed ? 'used this round' : p.armed ? '<b>ARMED</b>' : specialBlock(p) ? 'not for this shot' : 'ready'}</div>`;
      if (isPressure(p) && ['handoff', 'aim', 'power', 'return'].includes(G.phase)) html += `<div class="full pr"><b style="color:#ff6a5a">PRESSURE SHOT</b> · nerves rating ${p.g.nerves}</div>`;
      if (G.range && G.rangeRows) html += `<div class="full" style="color:#ff8a5a">Rangefinder: ${G.rangeRows.map(r => r[0].toLowerCase() + ' ' + r[1]).join(' · ')}</div>`; } }
  if (G.react) html += `<div class="full say"><b style="color:var(--orange)">${esc(G.react.name)}:</b> “${esc(G.react.text)}”</div>`;
  if (el.innerHTML !== html) el.innerHTML = html;
}
function setClub(c) {
  const p = curP(); if (!p || !p.human || G.phase !== 'aim') return; if (advIs('kill')) return; if (p.bag) { const st = c < p.club ? -1 : 1; while (c >= 0 && c <= PT && !clubOK(p, c)) c += st; if (c < 0 || c > PT) return; } const before = G.tgt; p.club = clamp(c, 0, PT); if (p.club === PT) p.low = false;
  if (p.club === PT) { G.puttMax = puttMaxFor(pinDistP(p)); G.tgt = Math.min(G.puttMax, pinDistP(p)); } else G.tgt = clamp(Math.min(before > yd(3) ? Math.max(before, p.club === WG ? yd(3) : 0) : pinDistP(p), carryMax(p)), yd(3), carryMax(p));
  EST = null; frameFor(p); aimCamTarget(); syncControls(); Snd.play('club');
}

/* ---------- Back Lot items (optional, fictional arcade effects) ----------
   Picked up on foot in the Back Lot, one held at a time, used with ITEM on your next aim, consumed on use.
   joint / bud -> HAZY SWING: perfect window 15% narrower for the next two full swings (joint plays its light-up first) + a faint purple tint
   focus capsules -> FOCUS: next full swing gets a 30% wider window and a sharp landing marker, with a pulse around the golfer
   mystery capsules -> MYSTERY: a few seconds of drifting stars, a wavering horizon and a slightly shifted aim guide; no lasting effect
   None of them touch movement, hide hazards or stop a shot. "Back Lot items" in setup turns all of it off, beer cans included. */
const ITEMS = {
  joint: { name: 'Joint', label: 'HAZY SWING', img: 'joint', col: '#b88aff' },
  bud: { name: 'Weed bud', label: 'HAZY SWING', img: 'bud', col: '#8fd85a' },
  focus: { name: 'Focus capsules', label: 'FOCUS', img: 'capsule-bag', col: '#7ae8ff' },
  mystery: { name: 'Mystery capsules', label: 'MYSTERY', img: 'capsules-and-empty-bag', col: '#ff8ad8' }
};
const IIMG = {}; ['joint', 'joint-lit', 'joint-smoke', 'bud', 'capsule-bag', 'capsules-and-empty-bag', 'lot-items'].forEach(n => { const i = new Image(); i.src = 'sprites/items/' + n + '.png'; IIMG[n] = i; });
const itemsOn = () => settings.optItems !== false && !G.net;
const LOT_ITEM_COL = { joint: 0, bud: 1, focus: 2, mystery: 3, can: 4, canOpen: 5 };
function lotItems() { // two on the walking route, two on side routes worth a detour; plus three beer cans
  const kinds = ['joint', 'bud', 'focus', 'mystery'].sort(() => Math.random() - .5), spots = [[470, 296], [780, 288], [214, 168], [880, 384]];
  return spots.map((q, i) => ({ x: q[0], y: q[1], kind: kinds[i], taken: false, ph: i * 1.3 })).concat([[520, 352], [700, 196], [930, 300]].map(q => ({ x: q[0], y: q[1], kind: 'can', taken: false, ph: 0 }))); }
function lotItemsUpdate(B, dt) { if (!B.items) return; const p = B.p;
  for (const it of B.items) { if (it.taken) continue; const d = Math.hypot(it.x - B.x, it.y - B.y);
    if (it.kind === 'can') { if (d < 10) { it.taken = true; it.open = true; Snd.play('pop'); bubble(it.x, it.y, 'PSSHT!', 1.1, '#ffe9a0'); B.foam = { x: it.x, y: it.y, t: 0 }; } continue; }
    if (d < 11) { if (p.item) { if (!it.full) { it.full = true; bubble(it.x, it.y, 'HANDS FULL', 1, '#c9d6ff'); } continue; }
      it.taken = true; p.item = it.kind; Snd.play('pickup'); bubble(B.x, B.y, 'GOT ' + ITEMS[it.kind].name.toUpperCase() + '!', 1.6, ITEMS[it.kind].col); saveTournament(); }
    else it.full = false; }
  if (B.foam) B.foam.t += dt; }
function lotItemsDraw(B, L) { if (!B.items) return; const sh = IIMG['lot-items']; if (!sh.complete) return;
  for (const it of B.items) { if (it.taken && it.kind !== 'can') continue;
    L.push([it.y, () => { const col = it.kind === 'can' ? (it.open ? 5 : 4) : LOT_ITEM_COL[it.kind], bob = it.kind === 'can' ? 0 : Math.round(Math.sin(B.t * 3 + it.ph) * 1.5);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(it.x - 6, it.y - 1, 12, 2);
      if (it.kind !== 'can') { const a = .35 + .25 * Math.sin(B.t * 4 + it.ph); ctx.fillStyle = `rgba(255,240,170,${a})`; ctx.beginPath(); ctx.ellipse(it.x, it.y - 1, 9, 3, 0, 0, 7); ctx.fill(); }
      ctx.drawImage(sh, col * 24, 0, 24, 24, it.x - 12, it.y - 22 - bob, 24, 24);
      if (it.kind !== 'can' && Math.sin(B.t * 2.3 + it.ph) > .92) { ctx.fillStyle = '#fff'; ctx.fillRect(it.x + 5, it.y - 20 - bob, 1, 3); ctx.fillRect(it.x + 4, it.y - 19 - bob, 3, 1); } }]); }
  if (B.foam && B.foam.t < .52) { const f = B.foam; L.push([f.y + 1, () => { const fr = f.t < .12 ? 0 : f.t < .33 ? 1 : 2; fx2('foam', fr, f.x, f.y - 6, .22); }]); } }
function fx2(key, fr, x, y, k) { const V = VFX[key]; if (!V || !V.img) return; fr = Math.min(fr, V.frames - 1); const sx = (fr % 8) * V.w, sy = Math.floor(fr / 8) * V.h; ctx.drawImage(V.img, sx, sy, V.w, V.h, Math.round(x - V.w * k / 2), Math.round(y - V.h * k / 2), Math.round(V.w * k), Math.round(V.h * k)); }
function activateItem(p) { if (!p || !p.item || !itemsOn() || G.phase !== 'aim') return false; const k = p.item; p.item = null; EST = null;
  if (k === 'joint') { p.hazy = 2; G.itemAnim = { kind: 'joint', t: 0, p }; Snd.play('lighter'); }
  else if (k === 'bud') { p.hazy = 2; banner('HAZY SWING', 'TIMING WINDOW TIGHTER FOR 2 FULL SWINGS', 1.4, ITEMS.bud.col); Snd.play('spArm'); }
  else if (k === 'focus') { p.focus = 1; G.itemAnim = { kind: 'focus', t: 0, p }; banner('FOCUS', 'WIDER WINDOW + SHARP MARKER, NEXT FULL SWING', 1.4, ITEMS.focus.col); Snd.play('spCheck'); try { const S = SK(); const pl = golferPlacement(p); if (S && pl) { const r = $('#cv').getBoundingClientRect(), u = r.width / W; S.ring(r.left + pl.q.x * u, r.top + pl.q.y * u, { rx: 70, ry: 20, life: .6, w: 6 }); } } catch (e) { } }
  else if (k === 'mystery') { G.mystery = { t: 0, dur: 6, off: (Math.random() < .5 ? -1 : 1) * (.025 + Math.random() * .02) }; banner('MYSTERY CAPSULES', 'WHOA... HANG IN THERE', 1.4, ITEMS.mystery.col); Snd.play('spArm'); }
  saveTournament(); syncControls(); return true; }
function itemTick(dt) { const A = G.itemAnim; if (A) { A.t += dt;
    if (A.kind === 'joint' && A.t > 1.0 && !A.done) { A.done = true; EST = null; banner('HAZY SWING', 'TIMING WINDOW TIGHTER FOR 2 FULL SWINGS', 1.4, ITEMS.joint.col); try { const S = SK(), pl = golferPlacement(A.p); if (S && pl) { const r = $('#cv').getBoundingClientRect(), u = r.width / W; S.puff(r.left + (pl.q.x + 14) * u, r.top + (pl.q.y - 70 * pl.k) * u, { n: 6, size: 16, vy: -30 }); } } catch (e) { } }
    if (A.t > (A.kind === 'joint' ? 2.2 : 1.2)) G.itemAnim = null; }
  if (G.mystery) { G.mystery.t += dt; if (G.mystery.t > G.mystery.dur || !itemsOn()) G.mystery = null; } }
function drawItemFx() { if (!itemsOn()) return; const A = G.itemAnim, p = curP();
  if (A && A.p === p) { const pl = golferPlacement(p); if (pl) { const hx = pl.q.x + 16 * pl.k, hy = pl.q.y - 74 * pl.k;
      if (A.kind === 'joint') { const sz = Math.round(clamp(40 * pl.k, 24, 64)), k = sz / 96, jx = Math.round(hx - sz / 2), jy = Math.round(hy - sz / 2), im = IIMG[A.t < .35 ? 'joint' : 'joint-lit'];   // unlit, then lit, then the smoke plays once from the tip
        if (im.complete) ctx.drawImage(im, jx, jy, sz, sz);
        const st = A.t - .35, SM = IIMG['joint-smoke'], ends = [.13, .32, .58, .92]; if (st >= 0 && st < .92 && SM.complete) { const fr = ends.findIndex(e => st < e); ctx.drawImage(SM, fr * 160, 0, 160, 96, Math.round(jx + 70 * k - 80 * k), Math.round(jy + 26 * k - 80 * k), Math.round(160 * k), Math.round(96 * k)); } }
      if (A.kind === 'focus') { for (let i = 0; i < 3; i++) { const t = (A.t * 1.6 + i / 3) % 1, r = 10 + t * 46 * pl.k; ctx.strokeStyle = `rgba(122,232,255,${(1 - t) * .9})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(pl.q.x, pl.q.y - 2, r, r * .32, 0, 0, 7); ctx.stroke(); } } } }
  if (p && (p.hazy > 0 || G.mystery) && ['aim', 'power', 'return'].includes(G.phase)) { const pl = golferPlacement(p); if (pl) { const fr = Math.floor(performance.now() / 260) % 2, k = clamp(.42 * pl.k, .2, .7); fx2('woozy', fr, pl.q.x + 2 * pl.k, pl.q.y - 104 * pl.k, k); } } // woozy stars over the head (pack art)
  const Mx = G.mystery; if (Mx && !settings.reduce) { const k = Math.min(1, Mx.t / .6, (Mx.dur - Mx.t) / .8), hz = Math.round(HC - cam.f * Math.tan(cam.pitch)), top = Math.max(0, hz - 26), bot = Math.min(H, hz + 10);
    for (let y = top; y < bot; y++) { const dx = Math.round(Math.sin(y * .45 + Mx.t * 5) * 2.2 * k); if (dx) ctx.drawImage(ctx.canvas, 0, y * SS, W * SS, SS, dx, y, W, 1); }   // wavering horizon
    for (let i = 0; i < 9; i++) { const sx = (hash2(i, 9) * W + Mx.t * (14 + i * 3)) % W, sy = OY + 30 + hash2(i, 4) * 150 + Math.sin(Mx.t * 2 + i) * 6, tw = Math.sin(Mx.t * 6 + i) > 0;   // drifting stars
      ctx.fillStyle = i % 3 ? '#fff6a8' : '#ff9ae0'; ctx.globalAlpha = k; ctx.fillRect(Math.round(sx), Math.round(sy) - (tw ? 2 : 1), 1, tw ? 5 : 3); ctx.fillRect(Math.round(sx) - (tw ? 2 : 1), Math.round(sy), tw ? 5 : 3, 1); ctx.globalAlpha = 1; } } }
function itemHud() { const p = curP(), el = $('#hFx'), b = $('#bItem'), tint = $('#hazeTint'); if (!el || !b) return; const on = itemsOn() && $('#game').classList.contains('on') && !BL.on && p;
  const fx = []; if (on) { if (p.hazy > 0) fx.push(['bud', 'HAZY SWING', p.hazy + (p.hazy === 1 ? ' SWING' : ' SWINGS'), ITEMS.bud.col]); if (p.focus > 0) fx.push(['capsule-bag', 'FOCUS', 'NEXT SWING', ITEMS.focus.col]); if (G.mystery) fx.push(['capsules-and-empty-bag', 'MYSTERY', Math.ceil(G.mystery.dur - G.mystery.t) + 's', ITEMS.mystery.col]); }
  const html = fx.map(f => `<span class="fxc" style="--c:${f[3]}"><img src="sprites/items/${f[0]}.png" alt="">${f[1]} <i>${f[2]}</i></span>`).join(''); if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  if (tint) tint.classList.toggle('on', !!(on && p.hazy > 0 && !settings.reduce));
  if (G.mode === 'dash') { if (tint) tint.classList.toggle('on', !!(on && p.hazy > 0 && !settings.reduce)); return; }
  const show = on && p.human && !G.auto && !!p.item; b.hidden = !show; if (show) { const I = ITEMS[p.item]; if (b.dataset.k !== p.item) { b.dataset.k = p.item; b.querySelector('img').src = 'sprites/items/' + I.img + '.png'; b.title = I.name + ': ' + I.label; } b.disabled = G.phase !== 'aim' || paused; } }
function toggleSpecial() {
  const p = curP(); if (!p || !p.human || G.auto || G.phase !== 'aim' || paused) return; const why = specialBlock(p);
  if (why && !p.armed) { Snd.play('bad'); banner(p.g.special.name.toUpperCase(), why.toUpperCase(), 1.1, '#9a8aa8'); return; }
  p.armed = !p.armed; EST = null; G.tgt = Math.min(G.tgt, carryMax(p)); const col = SPECIAL[spId(p)].col;
  if (p.armed) { try { skArm(true); } catch (e) { } Snd.play('spArm'); banner(p.g.special.name.toUpperCase() + ' ARMED', 'SPENT WHEN THE BALL LAUNCHES', 1.0, col); const z = gz(p.x, p.y); burst(p.x, p.y, z + .3, 14, [col, '#ffffff'], 1.6, 3, .07, .7); }
  else { Snd.play('spOff'); banner('SPECIAL OFF', 'CHARGE SAVED', .8, '#9a8aa8'); }
  syncControls();
}
function toggleLow() { const p = curP(); if (!p || !p.human || G.phase !== 'aim' || p.club === PT) return; p.low = !p.low; G.tgt = Math.min(G.tgt, carryMax(p)); EST = null; syncControls(); Snd.play('tick'); }
function openScore() { if (G.mode === 'adv') { $('#scTitle').textContent = CUP.title + (CUP.n > 1 ? ' · hole ' + (cupK() + 1) + ' of ' + CUP.n : ''); $('#scBody').innerHTML = (advIs('kill') ? '<ul class="advr">' + G.players.map((p, i) => { const q = G.adv.h.st[i]; return `<li><b>${esc(p.name)}</b> ${q.out ? 'out' : ['heading for the far marker', 'on the way back', 'poison'][q.stage]}</li>`; }).join('') + '</ul>' : advTable()) + '<ul class="advr muted">' + ADV.GAMES[G.adv.id].rules.map(r => `<li>${esc(r)}</li>`).join('') + '</ul>'; $('#ovScore').classList.add('on'); paused = true; return; } $('#scTitle').textContent = G.po ? 'Scorecard · sudden death ' + G.po.round : 'Scorecard · hole ' + (cupK() + 1) + ' of ' + CUP.n; $('#scBody').innerHTML = scoreTable(true) + '<p class="muted" style="font-size:17px">* strokes so far on this hole. <span class="penNote">Pen = penalty strokes.</span> ± is against par for completed holes.</p>'; $('#ovScore').classList.add('on'); paused = true; }
function openMenu(fromTitle) { const t = fromTitle === true; $('#ovMenu').classList.toggle('fromTitle', t); $('#menuH').textContent = t ? 'Options' : 'Paused'; $('#mResume').firstChild.textContent = t ? 'Done' : 'Resume'; $('#mQuit').firstChild.textContent = G.net ? 'Leave game' : G.mode === 'adv' ? 'Quit game' : G.mode === 'dash' ? 'Quit race' : G.mode === 'rings' || G.practice ? 'Quit' : 'Save & quit';
  syncToggles(); syncAura(); syncLiveUi(); refreshPrompts(); $('#ovMenu').classList.add('on'); paused = true; if (!t) Snd.play('pop'); }
function closeOv() { const was = ['#ovMenu', '#ovScore', '#ovResume', '#ovInfo'].some(s => $(s).classList.contains('on')); ['#ovMenu', '#ovScore', '#ovResume', '#ovInfo'].forEach(s => $(s).classList.remove('on')); paused = false; if (was) Snd.play('back');
  if ($('#title').classList.contains('on')) { const b = $('#optBtn'); if (b && document.body.dataset.input !== 'touch') b.focus({ preventScroll: true }); } }
function syncToggles() { [['#tSfx', 'sfx'], ['#mSfx', 'sfx'], ['#tMus', 'music'], ['#mMus', 'music'], ['#mMute', 'mute'], ['#mReduce', 'reduce'], ['#mLive', 'liveSky'], ['#mLight', 'light']].forEach(([s, k]) => { const b = $(s); b.setAttribute('aria-pressed', settings[k]); if (s[1] === 'm') b.textContent = settings[k] ? 'ON' : 'OFF'; });
  $('#bMute').textContent = settings.mute ? 'MUTED' : 'SND'; $('#bMute').setAttribute('aria-pressed', settings.mute); }
function toggle(k) { settings[k] = !settings[k]; saveSettings(); if (k === 'liveSky') { if (settings.liveSky) liveRefresh(true); syncLiveUi(); liveAudio(); } Snd.init(); Snd.apply(); syncToggles(); syncAura(); Snd.play('ui'); document.body.classList.toggle('reduce', !!settings.reduce); }

/* ---------- input devices: prompt icons for whatever was used last, plus gamepad play ---------- */
const PROMPT = {
  kb: { item: 'I', swing: 'kb-space', special: 'E', low: 'L', clubUp: 'kb-num', clubDn: 'kb-num', menu: 'kb-esc', score: 'TAB', aimL: 'A', aimR: 'D', tgt: 'W/S', confirm: 'kb-enter', back: 'ESC', sprint: 'kb-shift', walk: 'kb-wasd', range: 'R', ff: 'F', spin: 'W/S' },
  xbox: { item: 'L3', swing: 'xb-a', special: 'xb-y', low: 'xb-x', clubUp: 'xb-rb', clubDn: 'xb-lb', menu: 'xb-start', score: 'xb-view', aimL: 'xb-dl', aimR: 'xb-dr', tgt: 'xb-du', confirm: 'xb-a', back: 'xb-b', sprint: 'xb-rt', walk: 'stick', range: 'R3', ff: 'xb-lt', spin: 'xb-du' },
  ps: { item: 'L3', swing: 'ps-a', special: 'ps-y', low: 'ps-x', clubUp: 'ps-rb', clubDn: 'ps-lb', menu: 'ps-start', score: 'ps-view', aimL: 'ps-dl', aimR: 'ps-dr', tgt: 'ps-du', confirm: 'ps-a', back: 'ps-b', sprint: 'ps-rt', walk: 'stick', range: 'R3', ff: 'ps-lt', spin: 'ps-du' }
};
const keyCapCache = {};
function keyCap(label) { // a text key drawn in the same slate keycap style as the pack
  if (keyCapCache[label]) return keyCapCache[label]; const w = Math.max(64, 34 + label.length * 20), [c, x] = cv(w, 64);
  const rr = (X, Y, Wd, Hd, r, col) => { x.fillStyle = col; x.beginPath(); x.roundRect(X, Y, Wd, Hd, r); x.fill(); };
  rr(4, 8, w - 8, 52, 14, '#262a35'); rr(6, 6, w - 12, 46, 12, '#3d4352'); rr(6, 4, w - 12, 40, 12, '#5f6779'); rr(10, 6, w - 20, 8, 6, 'rgba(255,255,255,.18)');
  x.font = '30px "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#262a35'; x.fillText(label, w / 2, 28); x.fillStyle = '#fff'; x.fillText(label, w / 2, 25);
  return (keyCapCache[label] = { url: c.toDataURL(), wide: w > 80 });
}
function promptFor(act, dev = document.body.dataset.input || 'kb') { const id = (PROMPT[dev] || PROMPT.kb)[act]; if (!id) return null;
  if (/^(kb|xb|ps|ms)-|^stick$/.test(id)) return { url: 'ui/icons/' + id + '.png', wide: id.startsWith('kb-') }; return keyCap(id); }
const PROMPT_AT = { '#swing': 'swing', '#bSpecial': 'special', '#bItem': 'item', '#bLow': 'low', '#bClubUp': 'clubUp', '#bClubDn': 'clubDn', '#bLeft': 'aimL', '#bRight': 'aimR', '#bMenu': 'menu', '#bScore': 'score', '#bRange': 'range', '#handGo': 'confirm', '#sprint': 'sprint', '#bSkip': 'swing', '#mResume': 'back', '#playBtn': 'confirm', '#scClose': 'back', '#rGo': 'confirm', '#setupGo': 'confirm', '#selLock': 'confirm', '#hNext': 'confirm', '#bFF': 'ff' };
function setInput(dev) { if (document.body.dataset.input === dev) return; document.body.dataset.input = dev; refreshPrompts(); }
function refreshPrompts() {
  { const h = $('#startHint'); if (h) { const d = document.body.dataset.input; h.textContent = d === 'touch' ? 'Tap to start' : d === 'kb' ? 'Press Enter to start' : 'Press A to start'; } }
  for (const sel in PROMPT_AT) { const el = $(sel); if (!el) continue; let i = el.querySelector(':scope > i.pr'); if (!i) { i = document.createElement('i'); i.className = 'pr'; i.setAttribute('aria-hidden', 'true'); el.appendChild(i); }
    const p = promptFor(PROMPT_AT[sel]); i.style.backgroundImage = p ? `url("${p.url}")` : ''; i.classList.toggle('wide', !!(p && p.wide)); }
  const tl = $('#titleLegend'); if (tl) { const dev = document.body.dataset.input || 'kb', ic = (k, alt) => { const p = promptFor(k, dev); return p ? `<img src="${p.url}" alt="">` : `<span class="keytxt">${alt}</span>`; };
    tl.innerHTML = dev === 'touch' ? '' : dev === 'kb' ? `<div><span class="keytxt">↑↓</span>Move</div><div>${ic('confirm', 'ENTER')}Select</div>` : `<div><img src="ui/icons/${dev === 'ps' ? 'ps' : 'xb'}-dpad.png" alt="">Move</div><div>${ic('confirm')}Select</div><div>${ic('back')}Back</div>`; }
  const lg = $('#ctlLegend'); if (lg) { const dev = document.body.dataset.input === 'touch' ? 'kb' : document.body.dataset.input || 'kb', rows = [['swing', 'Swing: start, power, contact'], ['aimL', 'Aim left / right', 'aimR'], ['tgt', 'Target distance'], ['clubUp', 'Change club', 'clubDn'], ['low', 'High / low shot'], ['special', 'Special (once per Cup)'], ['spin', 'Spin while the ball flies'], ['score', 'Scorecard'], ['menu', 'Pause menu'], ['ff', 'Fast-forward CPU'], ['walk', 'Back Lot: walk'], ['sprint', 'Back Lot: sprint']];
    lg.innerHTML = rows.map(([a, t, b]) => { const im = k => { const p = promptFor(k, dev); return p ? `<img src="${p.url}" alt="">` : ''; }; return `<div>${im(a)}${b && (PROMPT[dev] || PROMPT.kb)[b] !== (PROMPT[dev] || PROMPT.kb)[a] ? im(b) : ''}<span>${esc(t)}</span></div>`; }).join('');
    $('#ctlNote').textContent = dev === 'kb' ? 'Mouse: tap the course to drop the target; drag sideways to aim, up/down for distance. Arrow keys work too.' : 'Controller: left stick or D-pad aims; Back Lot uses the left stick.'; }
}
const PAD = { prev: {}, rep: 0, axHeld: null };
function pollPad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; } if (!gp) return;
  const now = {}; for (let i = 0; i < Math.min(17, gp.buttons.length); i++) now[i] = gp.buttons[i].pressed || gp.buttons[i].value > .5;
  const ax = Math.abs(gp.axes[0] || 0) > .35 ? gp.axes[0] : 0, ay = Math.abs(gp.axes[1] || 0) > .35 ? gp.axes[1] : 0, down = i => now[i] && !PAD.prev[i];
  if (Object.values(now).some(Boolean) || ax || ay) setInput(/054c|playstation|dualsense|dualshock|sony/i.test(gp.id) ? 'ps' : 'xbox');
  const L = now[14] || ax < 0, R = now[15] || ax > 0, U = now[12] || ay < 0, D = now[13] || ay > 0;
  const ovOn = [...document.querySelectorAll('.ov.on')].pop(), onGame = $('#game').classList.contains('on');
  if (down(9)) { if (onGame && !$('#ovHand').classList.contains('on')) { if (paused) closeOv(); else openMenu(); } }
  else if (ovOn || !onGame) { // menus: D-pad / stick moves focus, A clicks, B backs out
    const dir = L ? 'l' : R ? 'r' : U ? 'u' : D ? 'd' : null; PAD.rep -= dt; if (dir && (dir !== PAD.axHeld || PAD.rep <= 0)) { padFocus(dir, ovOn); PAD.rep = dir !== PAD.axHeld ? .32 : .14; } PAD.axHeld = dir;
    if (down(0)) { if (ovOn && ovOn.id === 'ovHand') handReady(); else if ($('#select').classList.contains('on') && !(document.activeElement && document.activeElement.closest('button'))) dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); else if (document.activeElement && document.activeElement !== document.body) document.activeElement.click(); else padFocus('d', ovOn); }
    if (down(1)) { if (ovOn && ovOn.id !== 'ovHand') closeOv(); else { const bk = ['#selBack', '#setupBack', '#fTitle', '#hTitle'].map(q => $(q)).find(b => b && b.offsetParent); if (bk) bk.click(); } }
    if (down(8) && ovOn && ovOn.id === 'ovScore') closeOv();
  } else if (BL.on) { walkHold.l = L; walkHold.r = R; walkHold.u = U; walkHold.d = D; walkHold.sprint = now[7] || now[0]; PAD.walk = true;
    if (BL.dlg && down(0) && BL.dlg.choices[0]) BL.dlg.choices[0].fn(); else if (BL.dlg && down(1) && BL.dlg.choices[1]) BL.dlg.choices[1].fn(); }
  else if (G.mode === 'dash' && G.phase === 'dash') { // Cart Dash driving: RT gas, LT brake/reverse, stick or D-pad steer, X drift, A exit, Y or L3 item, R3 recover
    const me = DASH.racers[G.cur]; padDash.gas = !!now[7]; padDash.brake = !!now[6]; padDash.hb = !!now[2]; padDash.boost = !!now[1] || !!now[5]; padDash.steer = Math.abs(gp.axes[0] || 0) > .2 ? gp.axes[0] : 0; hold.padL = !!now[14]; hold.padR = !!now[15];
    if (down(0)) dashPress(); if (down(3) || down(10)) dashUseItem(me); if (down(11) && me && me.st === 'drive') dashRecover(me); if (down(8)) openScore(); }
  else { const p = curP(); if (PAD.walk) { PAD.walk = false; walkHold.l = walkHold.r = walkHold.u = walkHold.d = walkHold.sprint = false; }
    if (G.mode === 'dash') { padDash.gas = padDash.brake = padDash.hb = padDash.boost = false; padDash.steer = 0; }
    if (down(8)) openScore(); if (down(6)) $('#bFF').click();
    if (G.phase === 'flyover' && down(0)) endFlyover();
    else if (p && p.human && !G.auto) {
      if (G.phase === 'flight') { if (down(12)) applySpin(1); if (down(13)) applySpin(-1); }
      else { if (down(0)) { press(); syncControls(); }
        if (G.phase === 'aim') { if (down(5)) setClub(p.club - 1); if (down(4)) setClub(p.club + 1); if (down(2)) toggleLow(); if (down(3)) toggleSpecial(); if (down(10)) { if (G.mode === 'dash' && DASH.on) dashUseItem(DASH.racers[G.cur]); else activateItem(p); } if (down(11) && p.name === 'Pablo') { G.range = !G.range; syncControls(); } } } }
    hold.padL = L; hold.padR = R; keys.padUp = U || now[7]; keys.padDn = D || now[6] && false; }
  PAD.prev = now;
}
function padFocus(dir, root) { // spatial focus: nearest visible button in that direction
  const scope = root || document.querySelector('.screen.on') || document; const els = [...scope.querySelectorAll('button:not([disabled]),.card:not(.taken)')].filter(e => e.offsetParent && e.getClientRects().length);
  if (!els.length) return; const cur = document.activeElement && els.includes(document.activeElement) ? document.activeElement : null; if (!cur) { els[0].focus(); return; }
  const a = cur.getBoundingClientRect(), ac = [a.left + a.width / 2, a.top + a.height / 2]; let best = null, bd = 1e9;
  for (const e of els) { if (e === cur) continue; const r = e.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2], dx = c[0] - ac[0], dy = c[1] - ac[1];
    const ok = dir === 'l' ? dx < -4 : dir === 'r' ? dx > 4 : dir === 'u' ? dy < -4 : dy > 4; if (!ok) continue; const d = (dir === 'l' || dir === 'r') ? Math.abs(dx) + Math.abs(dy) * 2.5 : Math.abs(dy) + Math.abs(dx) * 2.5; if (d < bd) { bd = d; best = e; } }
  if (best) { best.focus(); if (best.classList.contains('card')) best.click(); }
}
addEventListener('gamepadconnected', e => { setInput(/054c|playstation|dualsense|dualshock|sony/i.test(e.gamepad.id) ? 'ps' : 'xbox'); const n = $('#padNote'); if (n) { n.hidden = false; n.querySelector('span').textContent = 'Controller ready'; } });
addEventListener('keydown', () => setInput('kb'), { capture: true });
/* Full screen: the first tap on a phone or tablet asks for full screen and a landscape lock (where the browser allows it);
   FULL on the title and "Full screen" in the menu toggle it. Browsers without it (iPhone Safari, some embeds) hide the buttons;
   there "Add to Home Screen" opens it full screen in landscape via the manifest. */
const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function goFull(on = !isFull()) { const el = document.documentElement;
  try { if (on) { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); Promise.resolve(r).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait').catch(() => { }); } catch (e) { } }).catch(() => { }); }
    else (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { } }
function syncFull() { ['#tFull', '#mFull'].forEach(q => { const b = $(q); if (!b) return; b.hidden = !canFull; }); const t = $('#tFull'); if (t) t.setAttribute('aria-pressed', isFull()); const m = $('#mFull'); if (m) m.firstChild.textContent = isFull() ? 'Exit full screen' : 'Full screen'; }
let fullAsked = false;
addEventListener('pointerdown', e => { if (fullAsked || e.pointerType !== 'touch' || !canFull) return; fullAsked = true; if (!isFull()) goFull(true); }, { capture: true });
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { syncFull(); setTimeout(layout, 60); }));
{ let lastHover = null; const HOV = '.tm,.btn,.card:not(.taken),.ib,.sb,.chip,.opt';
  addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest && e.target.closest(HOV); if (b && b !== lastHover && !b.disabled) Snd.play('hover'); lastHover = b; });
  addEventListener('focusin', e => { const b = e.target.closest && e.target.closest(HOV); if (b && b.matches(':focus-visible') && b !== lastHover) Snd.play('hover'); lastHover = b; }); }
addEventListener('pointerdown', e => setInput(e.pointerType === 'touch' ? 'touch' : 'kb'), { capture: true });

/* ---------- input ---------- */
const keys = {}, hold = { l: false, r: false };
function bindHold(sel, k) { const b = $(sel); b.addEventListener('pointerdown', e => { e.preventDefault(); hold[k] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => hold[k] = false)); }
function bind() { bindOpts(); syncAura();
  ['pointerdown', 'pointerup', 'click', 'keydown'].forEach(ev => addEventListener(ev, () => { Snd.init(); Snd.trackSync(); }, { capture: true })); // touch screens only allow sound once the finger lifts
  $('#wGo').onclick = () => { Snd.play('ui'); worldSearch(); }; $('#wNear').onclick = () => { Snd.play('ui'); worldNear(); }; $('#wClose').onclick = () => { Snd.play('back'); wBusy++; $('#ovWorld').classList.remove('on', 'busy'); };
  $('#ovWorld').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && e.target.id === 'wQ') worldSearch(); else if (e.key === 'Escape') $('#wClose').click(); });
  $('#playBtn').onclick = () => { Snd.play('hapSel'); let s = store.get(TKEY, null); if (s && s.cup === 'world' && !CUPS.world && !worldRestore()) { store.del(TKEY); s = null; }
    if (s && s.v === 2 && s.players && s.players.every(q => ROSTER.some(r => r.name === q.name))) { $('#resumeTxt').textContent = `${s.po ? 'Sudden death ' + s.po.round : CUPS[s.cup || 'nine'].tab + ' · hole ' + (s.holeIdx - CUPS[s.cup || 'nine'].base + 1) + ' of ' + CUPS[s.cup || 'nine'].n} · ${s.players.length} golfer${s.players.length > 1 ? 's' : ''}: ${s.players.map(q => q.name).join(', ')}.`; $('#ovResume').classList.add('on'); }
    else modeMap('play'); };
  TOUR.mapBind($('#tourCv')); TOUR.M.cb = { arrive: () => { TOUR.M.near = TOUR.M.tgt; Snd.play('land'); tourTee(); }, change: tap => { if (tap) { Snd.play('tick'); tourNote(''); } tourPanel(); } };
  const tStep = d => { const M = TOUR.M; M.auto = false; M.tgt = (M.tgt + d + M.pins.length) % M.pins.length; Snd.play('tick'); tourNote(''); tourPanel(); }; $('#tPrev').onclick = () => tStep(-1); $('#tNext').onclick = () => tStep(1); $('#tGo').onclick = () => { const p = TOUR.M.pins[TOUR.M.tgt]; if (seasonGo && !seasonAt(p)) seasonGo = null; tourFly(); }; $('#tFind').onclick = () => { Snd.play('ui'); worldOpen(); }; $('#tHere').onclick = () => { Snd.play('ui'); tourHere(); }; $('#tRand').onclick = tourRandom; $('#tModes').onclick = () => { Snd.play('back'); TOUR.M.auto = false; openModes(); }; $('#seasBtn').onclick = () => { Snd.play('hapSel'); seasonFrom = 'modes'; openSeason(); }; $('#tPass').onclick = () => { Snd.play('ui'); openPassport(); }; $('#hpBack').onclick = () => { Snd.play('back'); $('#ovHoles').classList.remove('on'); };
  addEventListener('keydown', e => { if ($('#tour').classList.contains('on') && !document.querySelector('.ov.on')) { keys[e.key] = true; if (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') tourFly(); } }); addEventListener('keyup', e => { keys[e.key] = false; });
  $('#ringBtn').onclick = () => { Snd.play('hapSel'); modeMap('ring'); };
  $('#rGo').onclick = () => { Snd.play('ui'); closeOv(); resumeTournament(store.get(TKEY, null)); };
  $('#rNew').onclick = () => { Snd.play('ui'); store.del(TKEY); closeOv(); modeMap('play'); };
  $('#tFull').onclick = $('#mFull').onclick = () => { Snd.play('ui'); fullAsked = true; goFull(); }; syncFull();
  $('#tSfx').onclick = $('#mSfx').onclick = () => toggle('sfx'); $('#tMus').onclick = $('#mMus').onclick = () => toggle('music'); [['#trkP', -1], ['#trkN', 1]].forEach(([q, d]) => { $(q).onclick = () => { Snd.play('tick'); Snd.bad = 0; if (d < 0 && Snd.track && Snd.track.currentTime > 4) Snd.track.currentTime = 0; else Snd.trackGo(d); if (!settings.music) toggle('music'); }; });
  $('#bMute').onclick = $('#mMute').onclick = () => toggle('mute'); $('#mReduce').onclick = () => toggle('reduce'); $('#mLive').onclick = () => toggle('liveSky'); $('#mLight').onclick = () => { LT_.cap = 2; toggle('light'); };
  $('#bSpecial').onclick = toggleSpecial; $('#bItem').onclick = () => { if (G.mode === 'dash' && DASH.on) dashUseItem(DASH.racers[G.cur]); else activateItem(curP()); };
  $('#bRange').onclick = () => { G.range = !G.range; Snd.play('tick'); syncControls(); };
  document.querySelectorAll('#walk .pad [data-d]').forEach(b => { const k = b.dataset.d; b.addEventListener('pointerdown', e => { e.preventDefault(); walkHold[k] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => walkHold[k] = false)); });
  { const sb = $('#sprint'); sb.addEventListener('pointerdown', e => { e.preventDefault(); walkHold.sprint = true; sb.classList.add('on'); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => sb.addEventListener(ev, () => { walkHold.sprint = false; sb.classList.remove('on'); })); }
  const st = fn => () => { fn(); Snd.play('tick'); renderSetup(); };
  $('#hMinus').onclick = st(() => setupH = Math.max(1, setupH - 1)); $('#hPlus').onclick = st(() => { setupH = Math.min(ROSTER.length, setupH + 1); if (setupH + setupC > ROSTER.length) setupC = ROSTER.length - setupH; });
  $('#cMinus').onclick = st(() => setupC = Math.max(0, setupC - 1)); $('#cPlus').onclick = st(() => setupC = Math.min(ROSTER.length - setupH, setupC + 1));
  $('#mInfo').onclick = () => openInfo('Controls and credits', $('#ctlLegend').outerHTML.replace(/ id="[^"]*"/g, '') + [...document.querySelectorAll('#ovMenu .menu>p')].filter(p => !p.hidden && p.textContent.trim()).map(p => `<p>${p.innerHTML.replace(/ id="[^"]*"/g, '')}</p>`).join(''));
  $('#inX').onclick = () => { Snd.play('back'); $('#ovInfo').classList.remove('on'); }; $('#setInfo').onclick = () => openInfo(CUP.title, `<p>${esc(CUP.about)}</p><ul class="holes many">${$('#holeList').innerHTML}</ul><p>${esc($('#cupRule').textContent)}</p><p>${esc($('#cupPen').textContent)}</p><p>Pickup rule: 12 strokes is the most you can take on a hole. Reach 12 and you record a 12 and move on.</p>`);
  $('#setupBack').onclick = () => { Snd.play('back'); show('tour'); };
  $('#startBtn').onclick = () => { Snd.play('hapStart'); liveRefresh(false); if (netLink) { const c = netLink; netLink = null; openOnline(); netJoin(c); } else openModes(); };
  $('#netBtn').hidden = !window.NET || !window.NET.on; $('#netBtn').onclick = () => { Snd.play('hapSel'); openOnline(); };
  $('#modesBack').onclick = () => { Snd.play('back'); show('title'); };
  $('#pracBtn').onclick = () => { Snd.play('hapSel'); modeMap('prac'); }; pracGo = () => { pracSelect = true; dashSelect = false; setupH = 1; setupC = 0; openSelect(); }; $('#setupGo').onclick = () => { Snd.play('ui'); openSelect(); };
  $('#cards').addEventListener('click', e => { const c = e.target.closest('.card'); if (!c) return; const n = c.dataset.n; pickTap(n); document.querySelector(`.card[data-n="${CSS.escape(n)}"]`)?.focus(); });
  $('#cards').addEventListener('dblclick', e => { const c = e.target.closest('.card'); if (c && !pickFull() && !c.classList.contains('taken')) lockPick(c.dataset.n); });
  $('#selLock').onclick = () => lockPick(focusName);
  $('#selRandom').onclick = pickRandom; $('#lineup').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (b) pickSlot(+b.dataset.slot); });
  $('#selBack').onclick = () => { Snd.play('ui'); if (selWin) return; if (pickFull() && slotIdx >= 0) { slotIdx = -1; renderSelect(); } else if (picks.some(Boolean)) { if (pickFull()) { picks = []; slotIdx = 0; } else { slotIdx = slotIdx > 0 && picks[slotIdx - 1] ? slotIdx - 1 : picks.findLastIndex(Boolean); picks[slotIdx] = null; } focusName = null; renderSelect(); } else if (dashSelect || pracSelect) show('tour'); else openSetup(); };
  bindHold('#bLeft', 'l'); bindHold('#bRight', 'r');
  $('#bClubUp').onclick = () => { if (G.phase === 'flight') applySpin(1); else setClub(curP().club - 1); }; $('#bClubDn').onclick = () => { if (G.phase === 'flight') applySpin(-1); else setClub(curP().club + 1); }; $('#bClub').onclick = () => { const p = curP(); let c = p.club; do { c = (c + 1) % 5; } while (!clubOK(p, c) && c !== p.club); if (p.bag && c < p.club) p.club = -1; setClub(c); }; $('#bLow').onclick = toggleLow; $('#bView').onclick = overToggle;
  $('#swing').addEventListener('pointerdown', e => { e.preventDefault(); if (G.phase === 'flyover') return endFlyover(); const p = curP(); if (p && p.human && !paused) { press(); syncControls(); } });
  $('#bSkip').onclick = endFlyover; $('#handGo').onclick = handReady;
  $('#bMenu').onclick = openMenu; $('#bScore').onclick = openScore; $('#scClose').onclick = closeOv; $('#mResume').onclick = closeOv;
  $('#bFF').onclick = () => { G.ff = !G.ff; $('#bFF').setAttribute('aria-pressed', G.ff); };
  $('#mPractice').onclick = startPractice; $('#mExitPr').onclick = exitPractice; $('#bReset').onclick = () => { if (G.practice) practiceReset(); else if (G.ring) { Snd.play('ui'); startRingShot(G.ring.hi); } };
  $('#mQuit').onclick = () => { if (G.net) { closeOv(); netLeave(); return; } if (G.mode === 'dash') dashExit(); if (G.mode === 'adv') { advExit(); closeOv(); openAdv(); return; } if (G.ring) { G.ring = null; G.mode = null; $('#bReset').hidden = true; } if (G.practice) exitPractice(); if (BL.on) { BL.on = false; document.body.classList.remove('walking'); $('#walk').hidden = true; hideDlg(); Snd.ambStop(); } show('tour'); };
  let down = null;
  cvs.addEventListener('pointerdown', e => { if (BL.on) { BL.joyStart = [e.clientX, e.clientY]; BL.joy = { x: 0, y: 0 }; cvs.setPointerCapture(e.pointerId); return; } const r = cvs.getBoundingClientRect(); down = { x: e.clientX, y: e.clientY, aim: G.aim, tgt: G.tgt, moved: false, sx: (e.clientX - r.left) / r.width * W, sy: (e.clientY - r.top) / r.height * H, sc: W / r.width }; cvs.setPointerCapture(e.pointerId); });
  cvs.addEventListener('pointermove', e => { if (G.phase === 'flight') return; if (BL.on) { if (BL.joyStart) { const dx = e.clientX - BL.joyStart[0], dy = e.clientY - BL.joyStart[1], m = Math.hypot(dx, dy); BL.joy = m < 8 ? { x: 0, y: 0 } : { x: dx / Math.max(m, 40), y: dy / Math.max(m, 40) }; } return; } const p = curP(); if (!down || !p || !p.human || G.phase !== 'aim') return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 7) down.moved = true;
    if (down.moved) { const putt = p.club === PT; G.aim = down.aim + dx * down.sc * (putt ? .0015 : .003); G.tgt = clamp(down.tgt - dy * down.sc * (putt ? yd(.03) : yd(.6)), putt ? yd(.5) : yd(3), carryMax(p)); aimCamTarget(); } });
  cvs.addEventListener('pointerup', e => { if (BL.on) { BL.joy = null; BL.joyStart = null; return; } if (!down) return;
    if (G.phase === 'flight' && Math.abs(e.clientY - down.y) > 30) { applySpin(e.clientY < down.y ? 1 : -1); down = null; return; } const d = down; down = null; if (d.moved) { const p = curP(); if (p) { frameFor(p); aimCamTarget(); } return; }
    if (G.phase === 'flyover') { endFlyover(); return; } const p = curP(); if (!p || !p.human) return;
    if (G.phase === 'power' || G.phase === 'return') { press(); syncControls(); return; }
    if (G.phase === 'aim') { const q = unproj(d.sx, d.sy, gz(p.x, p.y)); if (q && d.sy > 40) { G.aim = Math.atan2(q[0] - p.x, q[1] - p.y); G.tgt = clamp(Math.hypot(q[0] - p.x, q[1] - p.y), p.club === PT ? yd(.5) : yd(3), carryMax(p)); aimCamTarget(); Snd.play('tick'); } } });
  addEventListener('keydown', e => {
    if ($('#select').classList.contains('on')) { const taken = new Set(picks.filter(Boolean).map(p => p.name)), free = ROSTER.filter(r => !taken.has(r.name)).map(r => r.name), i = free.indexOf(focusName);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { focusName = free[(i + 1) % free.length]; renderSelect(); e.preventDefault(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { focusName = free[(i - 1 + free.length) % free.length]; renderSelect(); e.preventDefault(); }
      if (e.key === 'Enter' && !e.target.closest('button')) lockPick(focusName); return; }
    if ($('#title').classList.contains('on')) { const ov = $('#ovMenu').classList.contains('on') ? $('#ovMenu') : $('#ovResume').classList.contains('on') ? $('#ovResume') : null;
      if (e.key === 'Escape' && ov) { closeOv(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); padFocus({ ArrowDown: 'd', ArrowUp: 'u', ArrowLeft: 'l', ArrowRight: 'r' }[e.key], ov); }
      if (e.key === 'Enter' && !ov && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); $('#startBtn').click(); } return; }
    if (!$('#game').classList.contains('on')) return;
    if (G.mode === 'dash' && typeof dashKey === 'function' && dashKey(e, true)) return;
    if ($('#ovHand').classList.contains('on')) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handReady(); } return; }
    if (BL.on) { if (e.key === 'Escape') { if (paused) closeOv(); else openMenu(); return; } keys[e.key] = true; if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault(); if ((e.key === 'Enter' || e.key === ' ') && BL.dlg && BL.dlg.choices[0]) BL.dlg.choices[0].fn(); if ((e.key === '2') && BL.dlg && BL.dlg.choices[1]) BL.dlg.choices[1].fn(); return; }
    if (e.key === 'Escape') { if (paused) closeOv(); else openMenu(); return; }
    if (paused) return;
    if (e.key === 'Tab') { e.preventDefault(); openScore(); return; }
    if (e.key === 'f' || e.key === 'F') { $('#bFF').click(); return; }
    const p = curP();
    if (p && p.human && (e.key === 'r' || e.key === 'R') && p.name === 'Pablo' && G.phase === 'aim') { G.range = !G.range; syncControls(); }
    if (e.key === 'v' || e.key === 'V') { overToggle(); return; }
    if (p && p.human && (e.key === 'e' || e.key === 'E')) { toggleSpecial(); return; }
    if (p && p.human && (e.key === 'i' || e.key === 'I')) { if (G.mode === 'dash' && DASH.on) dashUseItem(DASH.racers[G.cur]); else activateItem(p); return; }
    if (p && p.human && G.phase === 'flight' && (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) { e.preventDefault(); applySpin(1); return; }
    if (p && p.human && G.phase === 'flight' && (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S')) { e.preventDefault(); applySpin(-1); return; }
    if (p && p.human) { if (e.key === 'z' || e.key === 'Z') setClub(p.club - 1); if (e.key === 'x' || e.key === 'X') setClub(p.club + 1); if (e.key >= '1' && e.key <= '5') setClub(+e.key - 1); if (e.key === 'l' || e.key === 'L') toggleLow(); }
    keys[e.key] = true;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && (G.phase === 'flyover' || (p && p.human))) { press(); syncControls(); } }
    if (e.key.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.key] = false; if (e.key.length === 1) { keys[e.key.toLowerCase()] = false; keys[e.key.toUpperCase()] = false; } if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const p = curP(); if (p && G.phase === 'aim') { frameFor(p); aimCamTarget(); } } });
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200));
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; hold.l = hold.r = false; });
  setInterval(() => { if ($('#game').classList.contains('on')) { if (!BL.on) syncControls(); updatePhud(); } }, 150);
}

/* ---------- boot ---------- */
(async () => {
  try {
    await loadData();
    ART = { sag: [0, 1, 2].map(makeSaguaro), rock: [0, 1].map(makeRock), mesa: makeMesa(), tree: makeTree(), cart: [0, 1].map(makeCart), ledge: [0, 1].map(makeLedge), shrub: [0, 1, 2].map(makeShrub), ocotillo: makeOcotillo(), joshua: [0, 1, 2].map(makeJoshua), house: [0, 1, 2, 3].map(v => makeHouse(v)), culvert: makeCulvert(), marker: makeMarker(), fence: makeFence(), truckSide: [0, 1, 2, 3, 4, 5].map(makeTruckSide), sky: makeSky(false), sky2: makeSky(true), dtile: makeDesertTile() };
    
    bind(); syncToggles(); layout(); skButtons(); liveBoot(); setInterval(liveAudio, 1500); document.addEventListener('visibilitychange', liveAudio); { // poster behind, layered logo pinned to the sky in it (box in poster pixels, tall and wide art)
  const im = $('#poster'), fx = $('#logoFx');
  const fit = () => { if (!im.naturalWidth) return; const bw = im.clientWidth || innerWidth, bh = im.clientHeight || innerHeight, w = im.naturalWidth, h = im.naturalHeight, k = (getComputedStyle(im).objectFit === 'contain' ? Math.min : Math.max)(bw / w, bh / h), b = w > h ? [833, 2, 640] : [470, 62, 830];
    fx.style.width = b[2] * k + 'px'; fx.style.left = (bw - w * k) / 2 + (b[0] - b[2] / 2) * k + 'px'; fx.style.top = b[1] * k + 'px'; };
  const on = () => { document.body.classList.add('posterOn'); requestAnimationFrame(fit); }; if (im.complete && im.naturalWidth) on(); im.addEventListener('load', on); addEventListener('resize', () => setTimeout(fit, 60));
  Promise.all([...fx.children].map(q => q.decode().catch(() => 0))).then(() => { fit(); document.body.classList.add('logoOn'); });
} loadStep(1); { const L = $('#loading'), go = () => { show('title'); L.style.transition = 'opacity .35s .45s'; requestAnimationFrame(() => { L.style.opacity = 0; }); L.style.pointerEvents = 'none'; setTimeout(() => L.remove(), 900); };
  if (await Snd.musicStart() !== 'blocked') go(); else { L.classList.add('ready'); L.querySelector('b').textContent = 'Ready to play'; $('#loadPct').textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to start' : 'Click to start';
    let done = false; const tap = e => { if (done) return; done = true; if (e) { e.preventDefault(); e.stopImmediatePropagation(); } removeEventListener('keydown', key, true); clearInterval(pad); Snd.init(); Snd.trackSync(); Snd.play('hapStart'); go(); }, key = e => { if (!e.repeat && !/^(Tab|Shift|Control|Alt|Meta|Escape)$/.test(e.key)) tap(e); }, pad = setInterval(() => { if ([...(navigator.getGamepads ? navigator.getGamepads() : [])].some(p => p && p.buttons.some(b => b.pressed))) tap(); }, 80);
    L.addEventListener('click', tap); addEventListener('keydown', key, true); } } setInput(matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb'); refreshPrompts(); if (/[?&]calibrate\b/.test(location.search)) setTimeout(calibrate, 50);
    requestAnimationFrame(t => { last = t; tick(t); });
    window.__cpo = { openOnline, netJoin, netHost, netFeed, setCup, startAdv, openAdv, advSetup, advExit, PPL, get camFrame() { return frame; }, RIG, solveFrame, get G() { return G; }, get hole() { return hole(); }, typeAt, defaultSetup, frameFor, aimCamTarget, curP, get DASH() { return DASH; }, revealCard, RV, cam, camT, dashHold, dashUseItem, planCPU0, press, keys, startDash, dashRank, adjT, buildCourse, Snd, get ball() { return ball; }, activateItem, zoneW, ITEMS, get BL() { return BL; }, startBacklot,
      contactCheck: () => { const p = curP(), pl = golferPlacement(p); return { phase: G.phase, k: pl.k, feet: [pl.q.x, pl.q.y], frame: REAR[p.name].frames[rearFrame(p)].pose, contactScreen: [pl.ox + pl.R.contact.x * pl.k, pl.oy + pl.R.contact.y * pl.k], ballScreen: [+pl.bp.x.toFixed(2), +pl.bp.y.toFixed(2)], ballRightOfFeet: pl.bp.x > pl.ox + pl.R.pivot.x, ballAheadOfFeet: pl.bp.y < pl.oy + pl.R.pivot.y, ballScreenFrac: [+(pl.bp.x / W).toFixed(2), +(pl.bp.y / H).toFixed(2)] }; },
      swingProbe: () => { const p = curP(); return { launched: M.launched, animT: M.launchAnimT, cue: M.cue, frame: REAR[p.name].frames[rearFrame(p)].pose, phase: G.phase }; },
      camCheck: () => { const p = curP(), F = [Math.sin(G.aim), Math.cos(G.aim)]; return { lie: SURF[p.lie].name, pin: +pinDistP(p).toFixed(1), camToTarget: +Math.hypot(cam.x - camT.x, cam.y - camT.y, cam.z - camT.z).toFixed(2), camBehindBall: +(((p.x - cam.x) * F[0] + (p.y - cam.y) * F[1])).toFixed(1), ballScreenY: (() => { basis(); const q = projG(p.x, p.y); return q ? +(q.y / H).toFixed(2) : null; })() }; },
      get Gtgt() { return G.tgt; }, stepBallPub: (b, dt) => stepBall(b, dt, COURSE, null), buildRings, startRingShot, applySpin, spinPower, zoneW, shotParams, meterSpec, SPECIAL, specialBlock, toggleSpecial, estimate: () => estimate(), wind: () => wind(), get EST() { return EST; }, set EST(v) { EST = v; }, get VFX() { return VFX; }, startHoleAt: i => { G.holeIdx = i; startHole(); }, gz: (x, y) => gz(x, y), BL, startBacklot, openLot, settings, G, M, ball, curP, press, CLUBS, HOLES, ROSTER, T, SURF, buildCourse, newBall, launchBall, runBall, resolveShot, carryMax, shotKind, typeAtC, reliefSpot, planCPU, newPlayer, startTournament, store, TKEY, LX, LIVE, cupFx, landFx, FX, openSeason, seasonGet,
      placeAt: (x, y) => { const p = curP(); p.x = x; p.y = y; p.lie = typeAt(x, y); p.teed = true; G.phase = 'pre'; G.react = null; G.pendingReact = null; nextTurn(); aimCamTarget(true); return SURF[p.lie].name; },
      calibrate, MPF: () => MPF, MPR: () => MPR, scaleInfo: () => ROSTER.map(g => ({ name: g.name, Hm: +SPR[g.name].Hm.toFixed(3), visPx: SPR[g.name].vis.h })), CART, pinFar, frame: () => frame, cam,
      setCourse: i => { G.holeIdx = i; COURSE = buildCourse(i); return COURSE; }, get COURSE() { return COURSE; }, expStrokes, wind, defaultSetup, PENALTY, isPressure, setWind: (i, w) => { G.winds[i] = w; } };
  } catch (e) { $('#loading').textContent = 'Could not load the game files: ' + e.message; console.error(e); }
})();

/* ======================================================================== CART DASH ======================================================================== */
/* GOLFFELLAS · CART DASH
   A real-time race: up to four golfers tee off together on GO, drive their own carts to their own balls, and race to hole out.
   Adjusted time = elapsed + 30 s per counted stroke; lowest wins (so the first in the cup can still lose).
   The player's shots use the normal behind-the-ball rig, meter and ball (`ball`, G.phase aim → flight → result); everything else
   (countdown, clocks, carts, walking, CPU golfers with their own balls, item boxes, results) lives here. game.js calls in at a few hooks:
   update() → dashUpdate, nextTurn() → dashAfterShot, press() → dashPress, drawWorld() → dashVis, draw() → dashHud. */
const DASH = { on: false, mode: 'quick', holes: [], hi: 0, t: 0, count: 0, racers: [], boxes: [], blItems: [], limit: 360, done: false, totals: {}, spect: null };
const DASH_COL = ['#ff4a3a', '#3fa0ff', '#ffd23f', '#7ae06a'];
const STROKE_S = 30;
const PU = { // Cart Dash power-ups (boxes); separate from signature specials and from the optional Back Lot items
  turbo: { name: 'Turbo Battery', when: 'drive', col: '#7ae06a', desc: 'Burst of speed' },
  sand: { name: 'Sand Tires', when: 'drive', col: '#ffd27a', desc: 'No rough or sand slowdown' },
  caddie: { name: 'Caddie Chip', when: 'shot', col: '#7ae8ff', desc: 'See where the next shot lands' },
  steady: { name: 'Steady Grip', when: 'shot', col: '#ffb04a', desc: 'Wider perfect window, next shot' },
  soft: { name: 'Soft Landing', when: 'shot', col: '#ff9ad8', desc: 'Less bounce and rollout, next shot' }
};
const PU_BAG = ['turbo', 'turbo', 'sand', 'sand', 'caddie', 'caddie', 'steady', 'steady', 'soft'];
const fmtT = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
const fmtT0 = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const adjT = r => (r.finish != null ? r.finish : DASH.t) + STROKE_S * r.p.strokes;

/* ---------- icons (drawn once, pixel style) ---------- */
const puIcon = k => 'sprites/pow/icon-' + k + '.png';
/* ---------- power-up art (tools/make_powerups.py): strips of six frames for each golfer, loaded when he joins a race ----------
   rear: he uses it at the ball, seen from the shot camera (Steady Grip and Soft Landing run through his whole swing); front: the same for the CPU golfers; cart: him at the wheel, for the cut-in. */
const POW_MS = { shot: [140, 110, 170, 60, 110, 410], caddie: [120, 140, 140, 140, 180, 280], cart: [130, 130, 110, 110, 110, 220], touch: [85, 90, 100, 120, 160] }, POWS = {}, POWI = {};
const powAt = (L, ms) => { let i = 0, a = 0; for (; i < L.length; i++) { a += L[i]; if (ms < a) return i; } return -1; };
function powImg(f) { if (POWI[f]) return POWI[f].naturalWidth ? POWI[f] : null; const im = POWI[f] = new Image(); im.src = 'sprites/pow/' + f + '.png'; return null; }
function powLoad(n, human) { const id = n.toLowerCase().replace(/ /g, '-'); for (const k of ['caddie', 'steady', 'soft']) powImg(id + '-' + k + (human ? '-rear' : '-front')); if (human) for (const k of ['turbo', 'sand']) powImg(id + '-' + k + '-cart'); for (const k in PU) powImg('icon-' + k); powImg('touchdown'); }
function powSheet(p) { // stands in for his swing sheet while the item is in play
  if (G.mode !== 'dash' || !DASH.on) return null; const r = DASH.racers[G.cur], k = r && r.p === p && r.powFx; if (!k) return null; if (k === 'caddie' && (G.phase !== 'aim' || powAt(POW_MS.caddie, performance.now() - r.powT) < 0)) return null;
  const R = REAR[p.name], im = R && powImg(p.name.toLowerCase().replace(/ /g, '-') + '-' + k + '-rear'); if (!im) return null; const id = p.name + k; if (POWS[id]) return POWS[id]; const P = { x: 72, y: 109 };
  return (POWS[id] = { img: im, sh: R, pow: k, hd: 2, pivot: P, contact: { x: P.x + R.contact.x - R.pivot.x, y: P.y + R.contact.y - R.pivot.y }, frames: [0, 1, 2, 3, 4, 5].map(i => ({ x: i * 144, y: 0, width: 144, height: 128 })) }); }
function drawPow() { // race extras over the course: the item popping up over a cart, Soft Landing's touchdown, and the driver cut-in
  const now = performance.now(); if (DASH.touch) { const D = DASH.touch, i = powAt(POW_MS.touch, now - D.t), im = powImg('touchdown'), q = i >= 0 && projG(D.x, D.y); if (i < 0) DASH.touch = null; else if (q && im) { const w = clamp(Math.round(q.s * 5), 48, 144), k = w / 96; ctx.drawImage(im, i * 96, 0, 96, 56, Math.round(q.x - 48 * k), Math.round(q.y - 42 * k), w, Math.round(56 * k)); } }
  for (const r of DASH.racers) { const t = (now - (r.popT || -9e9)) / 1000; if (t > 1) continue; const im = powImg('icon-' + r.popK), at = r.st === 'drive' || r.st === 'enter' ? r.cart : r.pos, q = im && projG(at.x, at.y, CART.h + .7); if (!q) continue; const k = clamp(q.s / 26, .35, 1.1) * (t < .12 ? t / .12 : 1); ctx.globalAlpha = clamp((1 - t) / .25, 0, 1); ctx.drawImage(im, Math.round(q.x - 20 * k), Math.round(q.y - 36 * k - 10 * Math.min(1, t * 2)), Math.round(40 * k), Math.round(36 * k)); ctx.globalAlpha = 1; }
  const c = DASH.cut; if (c) { const ms = now - c.t, tot = 1250, im = powImg(c.f); if (ms > tot) DASH.cut = null; else if (im) { const i = powAt(POW_MS.cart, ms * .81), e = settings.reduce ? 1 : Math.min(1, ms / 130, (tot - ms) / 160), w = 138, h = 104, x = Math.round(5 - (1 - e) * (w + 12)), y = isPort() ? 152 : 92, col = PU[c.k].col; ctx.save(); ctx.fillStyle = '#17121f'; ctx.fillRect(x - 3, y - 3, w + 6, h + 22); ctx.fillStyle = col; ctx.fillRect(x - 1, y - 1, w + 2, h + 18); ctx.fillStyle = '#232a52'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.16)'; for (let k = 0; k < 9; k++) ctx.fillRect(x + w - ((ms * (.35 + k % 3 * .12) + k * 47) % (w + 60)), y + 6 + k * 11, 26 + k % 4 * 9, 2); ctx.drawImage(im, (i < 0 ? 5 : i) * 320, 0, 320, 232, x - 10, y - 4, 160, 116); ctx.restore(); txt(PU[c.k].name.toUpperCase(), x + w / 2, y + h + 5, 8, '#17121f', 'center', null); } } }

/* ---------- setup ---------- */
function dashCourseList(mode = DASH.mode) { const L = courseNow().holes, yds = i => toYd(Math.hypot(HOLES[i].pin[0], HOLES[i].pin[1])), best = L.filter(i => HOLES[i].par === 4).concat(L).sort((a, b) => (HOLES[a].par !== 4) - (HOLES[b].par !== 4) || Math.abs(yds(a) - 350) - Math.abs(yds(b) - 350)); return mode === 'cup' ? [...new Set(best)].slice(0, 3).sort((a, b) => a - b) : [best[0]]; }
function startDash(slots, mode = 'quick', blItems = false) {
  DASH.mode = mode; DASH.holes = dashCourseList(); DASH.hi = 0; DASH.totals = {}; DASH.blOn = !!blItems; DASH.finished = false;
  G.practice = null; G.ring = null; G.po = null; G.calib = false; G.mode = 'dash'; G.backlotDone = true; G.auto = !!G.debug.dashAuto;
  // fill to four from the roster, keeping the player's pick first
  const names = slots.map(s => s.name), pool = ROSTER.map(r => r.name).filter(n => !names.includes(n)).map(n => { const s = ROSTER.find(r => r.name === n).shows; return [n, Math.random() + (s && Math.random() > s ? 1 : 0)]; }).sort((a, b) => a[1] - b[1]).map(q => q[0]);
  while (slots.length < 4 && pool.length) slots.push({ name: pool.shift(), human: false, num: slots.length + 1 });
  G.players = slots.slice(0, 4).map(newPlayer); G.winds = randWinds(); G.order = G.players.map((_, i) => i);
  G.cur = Math.max(0, G.players.findIndex(p => p.human)); if (!G.players[G.cur].human && !G.debug.dashAuto) G.players[G.cur].human = true;
  dashStartHole();
}
function dashStartHole() {
  const hi = DASH.holes[DASH.hi]; G.holeIdx = hi; COURSE = buildCourse(hi); const h = hole(), C = COURSE, F = C.teeF, R = C.teeR;
  DASH.on = true; DASH.t = 0; DASH.count = 3.99; DASH.done = false; DASH.limit = h.par >= 5 ? 480 : 360; DASH.spect = null; DASH.radarT = 0;
  DASH.racers = G.players.map((p, i) => {
    p.strokes = 0; p.penNow = 0; p.holed = false; p.teed = false; p.lie = T.TEE; p.scr = false; p.armed = false; p.specialUsed = !!p.specialUsed; p.dashSteady = false;
    const lat = (i - 1.5) * 2.4, tx = h.tee[0] + R[0] * lat, ty = h.tee[1] + R[1] * lat; p.x = tx; p.y = ty; p.prevX = tx; p.prevY = ty; p.prevLie = T.TEE;
    const [cx, cy] = C.teeAt(-10.5 - i * 3, 3 + i * .8); // parked in a row beside the tee box, out of the shot camera
    const r = { i, p, col: DASH_COL[i], human: p.human && !G.auto, cart: { x: cx, y: cy, yaw: Math.atan2(F[0], F[1]) - .25, v: 0, steer: 0, turbo: 0, sand: 0, stuck: 0, bump: 0, last: [cx, cy] },
      st: 'tee', t: 0, ball: p.human && !G.auto ? ball : newBall(tx, ty), finish: null, item: null, shotItem: null, pos: { x: tx - F[0] * .6, y: ty - F[1] * .6 }, walk: null, face: 0, cpu: null, picked: false, sawGreen: false };
    if (!r.human) { r.cpu = { wait: 1 + Math.random() * 2.2 + i * .35, skill: (p.g.power + p.g.accuracy + p.g.shortGame) / 3 }; }
    return r; });
  Object.assign(ball, newBall(DASH.racers[G.cur].p.x, DASH.racers[G.cur].p.y));
  DASH.racers.forEach(r => powLoad(r.p.name, r.human)); DASH.cut = DASH.touch = null;
  DASH.boxes = dashBoxSpots(h).map((q, k) => ({ x: q[0], y: q[1], t: 0, gone: 0, ph: k * .7 }));
  DASH.blItems = DASH.blOn && itemsOn() ? dashBlSpots(h).map((q, k) => ({ x: q[0], y: q[1], kind: ['joint', 'bud', 'focus', 'mystery'][k % 4], taken: false })) : [];
  G.players.forEach(q => { q.item = null; q.hazy = 0; q.focus = 0; });
  G.react = null; G.banner = null; G.relief = null; G.mystery = null; G.itemAnim = null; EST = null; M.P = 0; M.u = A0; M.launched = false;
  show('game'); document.body.classList.add('dash'); document.body.classList.remove('walking'); $('#walk').hidden = true; $('#dashHud').hidden = false; layout();
  const me = DASH.racers[G.cur]; defaultSetup(me.p); frameFor(me.p); aimCamTarget(); Object.assign(cam, camT);
  G.phase = 'dwait'; syncControls(); dashSyncCtl(); Snd.play('start');
  banner(isPort() ? 'CART DASH' : 'CART DASH · ' + h.name, (DASH.mode === 'cup' ? 'HOLE ' + (DASH.hi + 1) + ' OF ' + DASH.holes.length + ' · ' : '') + 'PAR ' + h.par + ' · +30s PER STROKE', isPort() ? 1 : 2.4, '#ffd23f');
}
function dashBoxSpots(h) { // meters. Some on the direct route, some on side routes that make you choose
  const ydp = (a) => a.map(([x, y]) => [x * U, y * U]);
  const P = h.src.route(); const out = [];
  const step = Math.max(2, Math.ceil(P.length / 5)); for (let i = 1; i < P.length - 1; i += step) out.push(P[i]); out.push([(h.src.tee[0] + h.src.pin[0]) / 2 + 12, (h.src.tee[1] + h.src.pin[1]) / 2]); return ydp(out);
}
function dashBlSpots(h) { const P = h.src.route(); return P.slice(1, 5).map(([x, y]) => [(x + 6) * U, (y + 4) * U]); }

/* ---------- per-frame ---------- */
const SURF_V = { [T.PATH]: 11.5, [T.LOT]: 10.5, [T.FAIR]: 8.6, [T.TEE]: 8.6, [T.HARD]: 8.2, [T.ROUGH]: 6.1, [T.DESERT]: 5.2, [T.WASH]: 4.6, [T.SAND]: 3.2, [T.ROCK]: 3, [T.WATER]: 1.2 };
const NO_CART = t => t === T.GREEN || t === T.FRINGE;
function dashUpdate(dt) { // returns true when this frame belongs to the race (not the player's shot pipeline)
  if (!DASH.on) return false;
  if (DASH.count > 0) { const c0 = Math.ceil(DASH.count); DASH.count -= dt; const c1 = Math.ceil(DASH.count); if (c1 !== c0) Snd.play(c1 > 0 ? 'dcount' : 'dgo');
    if (DASH.count <= 0) { DASH.count = 0; const me = DASH.racers[G.cur]; if (me && me.human) { G.phase = 'aim'; me.st = 'shot'; syncControls(); } else G.phase = 'dash'; if (settings.reduce) banner('GO!', null, .8, '#7ae06a'); else DASH.goT = performance.now(); }
    else { dashCam(dt); return true; } }
  if (!DASH.done) DASH.t += dt;
  for (const r of DASH.racers) { if (r.finish != null) continue; if (!r.human) dashCpu(r, dt); else dashHuman(r, dt); }
  dashCarts(dt); dashBoxesTick(dt);
  if (!DASH.done && (DASH.racers.every(r => r.finish != null) || DASH.t >= DASH.limit)) dashEndHole();
  const me = DASH.racers[G.cur]; if (me && me.finish != null && !DASH.done) dashSpectate(dt);
  if (G.phase === 'dash' || G.phase === 'dwait' || G.phase === 'ddone') { dashCam(dt); return true; }
  return false;
}
/* the player: walking, driving, entering and exiting run here; shots run through the normal pipeline */
function dashHuman(r, dt) {
  if (G.phase !== 'dash') return; r.t += dt;
  if (r.st === 'walk') { if (dashWalk(r, dt)) { if (r.walk.then === 'cart') { r.st = 'enter'; r.t = 0; Snd.play('door'); } else dashToAim(r); } }
  else if (r.st === 'enter') { if (r.t > .55) { r.st = 'drive'; r.t = 0; dashSyncCtl(); banner('DRIVE TO YOUR BALL', fmtDist(Math.hypot(r.p.x - r.cart.x, r.p.y - r.cart.y)) + ' AWAY', 1.1, r.col); } }
  else if (r.st === 'exit') { if (r.t > .4) { const d = Math.hypot(r.p.x - r.cart.x, r.p.y - r.cart.y); r.pos = { x: r.cart.x + Math.cos(r.cart.yaw) * 1.1, y: r.cart.y - Math.sin(r.cart.yaw) * 1.1 }; dashWalkTo(r, r.p.x, r.p.y, 'ball'); if (d > 60) banner('LONG WALK', 'PARK CLOSER NEXT TIME', 1, '#ff8a5a'); } }
  else if (r.st === 'drive') dashDriveInput(r, dt);
}
function dashToAim(r) { const p = r.p; r.powFx = null; r.st = 'shot'; r.walk = null; G.phase = 'aim'; Object.assign(ball, newBall(p.x, p.y)); p.feet = null; defaultSetup(p); frameFor(p); aimCamTarget(); M.P = 0; M.u = A0; M.launched = false; EST = null; syncControls(); dashSyncCtl();
  if (r.shotItem === 'caddie') banner('CADDIE CHIP', 'LANDING AREA SHOWN WITH WIND', 1, PU.caddie.col); }
function dashWalkTo(r, x, y, then) { r.walk = { x, y, then }; r.st = 'walk'; r.t = 0; dashSyncCtl(); }
function dashWalk(r, dt) { const w = r.walk, dx = w.x - r.pos.x, dy = w.y - r.pos.y, d = Math.hypot(dx, dy), sp = 3.1; // a brisk jog
  r.face = Math.atan2(dx, dy); r.walking = d > .3; if (d < .35) { r.walking = false; return true; } const m = Math.min(d, sp * dt); r.pos.x += dx / d * m; r.pos.y += dy / d * m; r.stepT = (r.stepT || 0) + dt; return false; }
function dashPress() { // swing button / E / A outside the shot: exit the cart when slow, otherwise nothing
  const r = DASH.racers[G.cur]; if (!r || !DASH.on || DASH.count > 0) return;
  if (r.st === 'drive') { if (Math.abs(r.cart.v) < 1.6) { r.cart.v = 0; r.st = 'exit'; r.t = 0; Snd.play('door'); dashSyncCtl(); } else banner('BRAKE FIRST', null, .6, '#ff8a5a'); }
}
function dashAfterShot() { // nextTurn() in a race: the shot is settled (penalties applied by settle())
  const r = DASH.racers[G.cur], p = r.p; if (!r) return; r.shotItem = null; p.dashSteady = false;
  if (p.holed) { dashFinish(r); G.phase = 'ddone'; dashSyncCtl(); return; }
  G.phase = 'dash'; r.pos = { x: r.pos.x, y: r.pos.y }; if (!r.posSet) { r.posSet = true; }
  const golfer = r.lastStand || { x: p.prevX, y: p.prevY }, dBall = Math.hypot(p.x - golfer.x, p.y - golfer.y), dCart = Math.hypot(r.cart.x - golfer.x, r.cart.y - golfer.y);
  r.pos = { x: golfer.x, y: golfer.y };
  const onGreen = p.lie === T.GREEN || p.lie === T.FRINGE;
  if (dBall < 28 || (onGreen && dBall < 60)) dashWalkTo(r, p.x, p.y, 'ball'); else if (dCart < 4) { r.st = 'enter'; r.t = 0; } else dashWalkTo(r, r.cart.x, r.cart.y, 'cart');
  dashSyncCtl();
}
function dashFinish(r) { if (r.finish != null) return; r.finish = DASH.t; r.st = 'done'; r.p.holed = true; const adj = adjT(r);
  banner(r.p.name.toUpperCase() + ' IS IN', fmtT(r.finish) + ' + ' + r.p.strokes + ' × 30s = ' + fmtT(adj), 2.2, r.col); if (!G.auto && DASH.racers.filter(q => q.finish != null).length === 1) revealCard(r.p.name, 'FIRST IN', r.col, { dur: 2.2 }); if (r.human) Snd.play('cheer'); }

/* ---------- driving ---------- */
function dashDriveInput(r, dt) {
  const k = keys, gas = k.ArrowUp || k.w || k.W || dashHold.gas || padDash.gas, brk = k.ArrowDown || k.s || k.S || dashHold.brake || padDash.brake,
    L = k.ArrowLeft || k.a || k.A || dashHold.l || hold.padL, Rt = k.ArrowRight || k.d || k.D || dashHold.r || hold.padR, hb = k[' '] || dashHold.hb || padDash.hb, bo = k.Shift || dashHold.boost || padDash.boost;
  r.ctl = { gas: !!(gas || dashTouch.on), brake: !!brk, steer: clamp((Rt ? 1 : 0) - (L ? 1 : 0) + (padDash.steer || 0) + (dashTouch.on ? dashTouch.steer : 0), -1, 1), hb: !!hb, boost: !!bo };
}
function dashCarts(dt) {
  const C = COURSE, rs = DASH.racers;
  for (const r of rs) { const c = r.cart; c.turbo = Math.max(0, c.turbo - dt); c.sand = Math.max(0, c.sand - dt); c.bump = Math.max(0, c.bump - dt);
    if (r.st !== 'drive') { c.v *= Math.exp(-dt * 6); continue; }
    const ctl = r.ctl || { gas: false, brake: false, steer: 0, hb: false }, t = typeAt(c.x, c.y);
    if (c.boost == null) c.boost = 1; const wantB = ctl.boost && c.boost > .02 && c.v > -.5; if (wantB && !c.boosting) dashBoostFx(r, false); c.boosting = !!wantB;
    if (c.boosting) c.boost = Math.max(0, c.boost - dt * .42); else c.boost = Math.min(1, c.boost + dt * .085);
    const tb = c.turbo > 0 ? 1.62 : c.boosting ? 1.38 : 1;
    let vmax = (SURF_V[t] || 5) * (c.sand > 0 ? Math.max(1, 8.6 / (SURF_V[t] || 5)) : 1) * tb * (c.bump > 0 ? .55 : 1);
    if (ctl.gas || c.boosting) c.v += (c.v < 0 ? 10 : (c.turbo > 0 ? 9 : c.boosting ? 7.5 : 4.6)) * dt; else if (ctl.brake) c.v -= (c.v > .2 ? 11 : 3.2) * dt; else c.v *= Math.exp(-dt * .9);
    if (c.v > vmax) c.v = lerp(c.v, vmax, Math.min(1, dt * 3)); if (c.v < -3.5) c.v = -3.5;
    if (ctl.hb) { c.v *= Math.exp(-dt * 1.6); }
    const turn = clamp(ctl.steer, -1, 1) * 1.65 * clamp(Math.abs(c.v) / 3.5, 0, 1) * (ctl.hb ? 1.9 : 1) * Math.sign(c.v || 1);
    c.yaw += turn * dt; const F = [Math.sin(c.yaw), Math.cos(c.yaw)];
    let nx = c.x + F[0] * c.v * dt, ny = c.y + F[1] * c.v * dt;
    if (ctl.hb && Math.abs(c.v) > 4) { const Rr = [F[1], -F[0]], slide = -clamp(ctl.steer, -1, 1) * Math.abs(c.v) * .22 * dt; nx += Rr[0] * slide; ny += Rr[1] * slide; if (r.human && Math.random() < .3) emit(c.x, c.y, gz(c.x, c.y) + .1, (Math.random() - .5), (Math.random() - .5), .6, .5, .12, '#d8c8a8', 0); }
    const nt = typeAt(nx, ny), [bx0, by0, bx1, by1] = C.hole.bounds;
    if (NO_CART(nt)) { c.v *= -.15; if (r.human && !r.greenWarn) { r.greenWarn = true; banner('NO CARTS ON THE GREEN', 'PARK HERE AND WALK', 1.1, '#ff8a5a'); } nx = c.x; ny = c.y; } else r.greenWarn = false;
    if (C.W ? nt === T.OB : nx < bx0 + 2 || nx > bx1 - 2 || ny < by0 + 2 || ny > by1 - 2) { c.v *= -.2; nx = c.x; ny = c.y; }
    for (const o of dashObstacles()) { const dx = nx - o.x, dy = ny - o.y, d = Math.hypot(dx, dy), rr = o.r + 1.05; if (d < rr && d > 1e-4) { nx = o.x + dx / d * rr; ny = o.y + dy / d * rr; if (Math.abs(c.v) > 2) { c.bump = .5; if (r.human) { shake(1.4); Snd.play('crash'); } } c.v *= .35; } }
    for (const o of wallsNear(C, nx, ny) || []) { const ex = o.bx - o.ax, ey = o.by - o.ay, s = clamp(((nx - o.ax) * ex + (ny - o.ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = nx - o.ax - ex * s, dy = ny - o.ay - ey * s, d = Math.hypot(dx, dy); if (d > .95 || d < 1e-4) continue; const head = Math.abs(F[0] * o.nx + F[1] * o.ny); nx = o.ax + ex * s + dx / d * .95; ny = o.ay + ey * s + dy / d * .95; if (head > .55 && Math.abs(c.v) > 2) { c.bump = .4; if (r.human) { shake(1.4); Snd.play('crash'); } } c.v *= 1 - head * .7; } // scrape along a wall, stop dead head on
    const moved = Math.hypot(nx - c.x, ny - c.y); c.x = nx; c.y = ny;
    if ((ctl.gas || ctl.brake) && moved < .15 * dt) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * 2);
    if (c.stuck > 2.6) dashRecover(r);
    if (typeAt(c.x, c.y) === T.WATER) { try { landFx('splash', { x: c.x, y: c.y }); } catch (e) { } Snd.play('splash'); if (r.human) banner('SPLASH!', 'CART PATH ONLY', 1.2, '#7fd0e8'); const q = reliefSpot(C, c.x, c.y); c.x = q[0]; c.y = q[1]; c.v = 0; c.bump = 1; } else if (Math.abs(c.v) > 1) c.last = [c.x, c.y];
    if (c.v > 2.5 && !settings.reduce && Math.random() < dt * c.v * (ctl.hb || t === T.SAND ? 6 : 3)) dashKick(c, F, typeAt(c.x, c.y)); }
  // cart bumps: both slow briefly; balls and committed swings are untouched
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i].cart, b = rs[j].cart, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 2.3 && d > 1e-4) { const push = (2.3 - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
      if (Math.abs(a.v) + Math.abs(b.v) > 2.5) { a.v *= .45; b.v *= .45; a.bump = b.bump = .7; if (rs[i].human || rs[j].human) { shake(2); Snd.play('bump'); try { const S = SK(), q = skAt((a.x + b.x) / 2, (a.y + b.y) / 2, gz(a.x, a.y) + 1); if (S && q) skWord(S, 'BONK!', q.x, q.y - 30, { size: 40, rot: -.1, life: .6, hollow: true }); } catch (e) { } } } } }
}
function dashKick(c, F, t) { // what the back wheels throw up: sand, clippings, dust or path grit
  const sd = Math.random() < .5 ? -.45 : .45, x = c.x - F[0] * .9 + F[1] * sd, y = c.y - F[1] * .9 - F[0] * sd, z = gz(x, y) + .06, q = Math.random(), grass = t === T.ROUGH || t === T.FAIR || t === T.FRINGE || t === T.TEE, col = t === T.SAND ? (q < .5 ? '#f4e2b0' : '#dcc284') : grass ? (q < .4 ? '#8fd040' : q < .75 ? '#4f8f2c' : '#cbe87a') : t === T.PATH || t === T.LOT ? (q < .5 ? '#d8d2c8' : '#a8a09a') : q < .5 ? '#d8c8a8' : '#b89a6a', up = .8 + c.v * .12;
  emit(x, y, z, -F[0] * c.v * .28 + (Math.random() - .5) * 1.2, -F[1] * c.v * .28 + (Math.random() - .5) * 1.2, up * (.5 + Math.random()), .35 + Math.random() * .35, t === T.SAND ? .13 : grass ? .07 : .12, col, grass || t === T.SAND ? 6 : 1.2); }
let DOBS = null, DOBS_C = null;
function dashObstacles() { if (DOBS_C === COURSE) return DOBS; DOBS_C = COURSE; DOBS = COURSE.objs.filter(o => ['cactus', 'tree', 'mesa', 'truck', 'ledge', 'rock', 'culvert'].includes(o.k)).map(o => ({ x: o.x, y: o.y, r: o.k === 'cactus' ? .45 : o.k === 'tree' ? (o.r || 2) * .8 : o.k === 'mesa' ? o.w * .55 : o.k === 'truck' ? 2.3 : o.k === 'ledge' ? o.w * .45 : o.k === 'rock' ? o.h * .55 : 1.5 })); return DOBS; }
function dashRecover(r) { const c = r.cart, P = dashPath(), q = nearestOnPath(P, c.x, c.y); c.x = q[0]; c.y = q[1]; c.v = 0; c.stuck = 0; const nxt = P[Math.min(P.length - 1, q[2] + 1)]; c.yaw = Math.atan2(nxt[0] - c.x, nxt[1] - c.y);
  if (r.human) banner('CART RECOVERED', 'BACK ON THE PATH', 1, '#c9d6ff'); }
function dashPath() { const h = hole().src, P = h.route(); return P.map(([x, y]) => [x * U, y * U]); }
function nearestOnPath(P, x, y) { let best = null, bd = 1e9; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = [px, py, i, t]; } } return best; }

/* ---------- turbo effects ---------- */
function dashBoostFx(r, sup) { const c = r.cart; c.fxT = 0;
  if (!r.human) return; Snd.play(sup ? 'super' : 'boost'); shake(sup ? 2.6 : 1.6); G.boostKick = sup ? 1 : .7;
  try { const S = SK(), q = skAt(c.x, c.y, gz(c.x, c.y) + 1); if (S && q) { S.lines(q.x, q.y + 20, { n: sup ? 12 : 8, dir: Math.PI / 2, len: sup ? 90 : 60 }); skWord(S, sup ? 'TURBO!' : 'ZOOM!', q.x - 50, q.y - 50, { size: sup ? 60 : 48, rot: -.15, life: .8 }); } } catch (e) { } }
function dashFlames(r, c) { // twin exhaust flames from the back of the cart: orange on boost, blue on the battery's super boost
  const F = [Math.sin(c.yaw), Math.cos(c.yaw)], Rr = [F[1], -F[0]], g = gz(c.x, c.y), t = performance.now() / 60, sup = c.turbo > 0;
  for (const sd of [-.38, .38]) { const a = proj(c.x - F[0] * 1.3 + Rr[0] * sd, c.y - F[1] * 1.3 + Rr[1] * sd, g + .35), b = proj(c.x - F[0] * (2 + (Math.sin(t + sd * 5) + 1) * .35) + Rr[0] * sd, c.y - F[1] * (2 + (Math.sin(t + sd * 5) + 1) * .35) + Rr[1] * sd, g + .38); if (!a || !b) continue;
    const w = Math.max(2, Math.round(a.s * .2)); ctx.strokeStyle = sup ? '#3fa0ff' : '#ff6a1a'; ctx.lineWidth = w + 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = sup ? '#bfe8ff' : '#ffe680'; ctx.lineWidth = Math.max(1, w - 1); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2); ctx.stroke(); ctx.lineCap = 'butt'; }
  if (Math.random() < .6) emit(c.x - F[0] * 1.6, c.y - F[1] * 1.6, g + .3, -F[0] * 2 + (Math.random() - .5), -F[1] * 2 + (Math.random() - .5), .4, .4, .12, sup ? '#7ac8ff' : Math.random() < .5 ? '#ffb04a' : '#ffffff', 0);
  if (Math.random() < .5) emit(c.x - F[0] * 1.2 + (Math.random() - .5), c.y - F[1] * 1.2, g + .05, (Math.random() - .5) * .8, (Math.random() - .5) * .8, .5, .7, .18, '#d8c8a8', 0); }
function dashSpeedLines() { // screen-edge streaks while the player boosts
  const me = DASH.racers[G.cur]; if (!me || me.st !== 'drive' || settings.reduce) return; const c = me.cart; if (!(c.turbo > 0 || c.boosting) || c.v < 6) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const n = c.turbo > 0 ? 22 : 14, cx = W / 2, cy = OY + PH * .55;
  for (let i = 0; i < n; i++) { const a = hash2(i, Math.floor(performance.now() / 70)) * 6.283, r0 = Math.max(W, PH) * (.42 + hash2(i, 3) * .1), r1 = r0 + 18 + hash2(i, 5) * 30;
    ctx.strokeStyle = c.turbo > 0 ? 'rgba(170,220,255,.7)' : 'rgba(255,255,255,.55)'; ctx.lineWidth = 1 + (i % 2); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * .7); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * .7); ctx.stroke(); }
  ctx.restore(); }
/* ---------- item boxes ---------- */
function dashBoxesTick(dt) {
  for (const b of DASH.boxes) { b.t += dt; if (b.gone > 0) { b.gone -= dt; continue; }
    for (const r of DASH.racers) { if (r.st !== 'drive') continue; if (Math.hypot(r.cart.x - b.x, r.cart.y - b.y) > 1.9) continue;
      if (r.item) { if (r.human && !b.fullWarn) { b.fullWarn = true; banner('ITEM SLOT FULL', 'USE ' + dashItemName(r.item).toUpperCase() + ' FIRST', .8, '#c9d6ff'); } continue; }
      r.item = PU_BAG[Math.floor(Math.random() * PU_BAG.length)]; b.gone = 9; b.fullWarn = false; r.popK = r.item; r.popT = performance.now(); if (r.human) { Snd.play('pickup'); banner('GOT ' + PU[r.item].name.toUpperCase(), PU[r.item].desc.toUpperCase(), 1.2, PU[r.item].col); dashSyncCtl(); } break; } }
  if (DASH.blOn && itemsOn()) for (const it of DASH.blItems) { if (it.taken) continue; for (const r of DASH.racers) { const at = r.st === 'drive' ? r.cart : r.pos; if (Math.hypot(at.x - it.x, at.y - it.y) > 1.6 || r.item) continue;
      it.taken = true; r.item = 'bl:' + it.kind; if (r.human) { Snd.play('pickup'); banner('GOT ' + ITEMS[it.kind].name.toUpperCase(), 'BACK LOT ITEM', 1.2, ITEMS[it.kind].col); dashSyncCtl(); } break; } }
}
const dashItemName = k => k.startsWith('bl:') ? ITEMS[k.slice(3)].name : PU[k].name;
function dashItemWhen(k) { return k.startsWith('bl:') ? 'shot' : PU[k].when; }
function dashUseItem(r) { // ITEM button / I / L3
  if (!r || !r.item || DASH.count > 0) return false; const k = r.item, when = dashItemWhen(k);
  const shotReady = r.st === 'shot' && G.phase === 'aim' || !r.human && r.st === 'aim', driving = r.st === 'drive';
  if (when === 'drive' && !driving) { if (r.human) banner(PU[k].name.toUpperCase(), 'USE IT WHILE DRIVING', .9, '#c9d6ff'); return false; }
  if (when === 'shot' && !shotReady) { if (r.human) banner(dashItemName(k).toUpperCase(), 'USE IT WHEN YOU\'RE AT YOUR BALL', .9, '#c9d6ff'); return false; }
  r.item = null; if (PU[k]) { r.popK = k; r.popT = performance.now(); if (when === 'shot') { r.powFx = k; r.powT = r.popT; if (r.human) r.popT = null; } else if (r.human) { DASH.cut = { k, t: r.popT, f: r.p.name.toLowerCase().replace(/ /g, '-') + '-' + k + '-cart' }; r.popT = null; } }
  if (k.startsWith('bl:')) { r.p.item = k.slice(3); if (r.human) activateItem(r.p); else { const q = k.slice(3); if (q === 'joint' || q === 'bud') r.p.hazy = 2; else if (q === 'focus') r.p.focus = 1; r.p.item = null; } }
  else if (k === 'turbo') { r.cart.turbo = 2.8; r.cart.boost = 1; r.cart.v = Math.max(r.cart.v, 8); dashBoostFx(r, true); }
  else if (k === 'sand') { r.cart.sand = 5.5; if (r.human) { Snd.play('kitem'); } }
  else { r.shotItem = k; if (k === 'steady') r.p.dashSteady = true; EST = null; if (r.human) { Snd.play('kitem'); banner(PU[k].name.toUpperCase(), PU[k].desc.toUpperCase(), 1.1, PU[k].col); } }
  if (r.human) dashSyncCtl(); return true;
}
function dashOnLaunch(r, b) { // a committed shot spends the shot item, hit or miss
  if (r.shotItem === 'soft') b.soft = true; r.shotItem = null; r.p.dashSteady = false; }

/* ---------- CPU golfers ---------- */
function withPlayer(p, fn) { const save = { cur: G.cur, aim: G.aim, tgt: G.tgt, pm: G.puttMax, est: EST, cpu: G.cpu }; G.cur = G.players.indexOf(p);
  try { return fn(); } finally { G.cur = save.cur; G.aim = save.aim; G.tgt = save.tgt; G.puttMax = save.pm; EST = save.est; G.cpu = save.cpu; } }
function dashCpu(r, dt) {
  const c = r.cpu, p = r.p; r.t += dt;
  if (r.st === 'tee' || r.st === 'aim') {
    if (!c.plan) { r.powFx = null; c.plan = withPlayer(p, () => { defaultSetup(p); if (r.item && dashItemWhen(r.item) === 'shot' && Math.random() < .85) dashUseItem(Object.assign(r, { st: 'aim' })); const pl = planCPU0(p); pl.puttMax = G.puttMax; return pl; }); r.st = 'aim'; r.face = c.plan.yaw; c.wait = Math.max(c.wait || 0, .9 + Math.random() * .9); }
    c.wait -= dt; if (c.wait <= 0) { r.st = 'swing'; r.t = 0; r.lastStand = { x: r.pos.x, y: r.pos.y }; } return; }
  if (r.st === 'swing') { if (r.t >= .42 && !c.launched) { c.launched = true; const pl = c.plan;
      withPlayer(p, () => { p.club = pl.club; p.low = pl.low; G.puttMax = pl.puttMax || G.puttMax; G.tgt = pl.tgt; const kind = shotKind(p, pl.club, pl.tgt);
        p.prevX = p.x; p.prevY = p.y; p.prevLie = p.lie; const shot = resolveShot(p, kind, pl.execP, pl.execE, pl.yaw, false); r.ball = newBall(p.x, p.y); r.ball.putt = !!shot.putt; r.ball.trail = [];
        launchBall(r.ball, shot, wind()); dashOnLaunch(r, r.ball); p.strokes++; p.teed = true; if (kind === 'full' && p.hazy > 0) p.hazy--; if (kind === 'full') p.focus = 0; });
      r.st = 'flight'; r.t = 0; c.settle = 0; } return; }
  if (r.st === 'flight') { const b = r.ball; let acc = dt; while (acc > 1e-6) { const h = Math.min(acc, 1 / 120); stepBall(b, h, COURSE, null); acc -= h; if (b.soft && b.land && !b.touched) { b.touched = true; if (!DASH.touch) DASH.touch = { x: b.land[0], y: b.land[1], t: performance.now() }; } if (b.mode === 'rest' || b.mode === 'cup' || b.t > 40) break; } if (b.t > 40) b.mode = 'rest';
    if (b.mode === 'rest' || b.mode === 'cup') { c.settle += dt; if (c.settle > .45) dashCpuSettle(r); } return; }
  if (r.st === 'walk') { if (dashWalk(r, dt)) { if (r.walk.then === 'cart') { r.st = 'enter'; r.t = 0; } else { r.st = 'tee'; c.plan = null; c.launched = false; c.wait = .4; } } return; }
  if (r.st === 'enter') { if (r.t > .55) { r.st = 'drive'; r.t = 0; r.cpu.driveT = 0; dashCpuRoute(r); } return; }
  if (r.st === 'exit') { if (r.t > .4) { r.pos = { x: r.cart.x + Math.cos(r.cart.yaw) * 1.1, y: r.cart.y - Math.sin(r.cart.yaw) * 1.1 }; dashWalkTo(r, p.x, p.y, 'ball'); } return; }
  if (r.st === 'drive') dashCpuDrive(r, dt);
}
function dashCpuSettle(r) { const p = r.p, b = r.ball, h = hole(); p.x = b.x; p.y = b.y; r.c = null;
  if (b.mode === 'cup') { p.holed = true; dashFinish(r); return; }
  const t = typeAt(p.x, p.y);
  if (t === T.OB) { p.strokes++; p.x = p.prevX; p.y = p.prevY; }
  else if (PENALTY(t)) { p.strokes++; const q = reliefSpot(COURSE, p.x, p.y); p.x = q[0]; p.y = q[1]; }
  p.lie = typeAt(p.x, p.y); if (p.lie === T.OB || PENALTY(p.lie)) p.lie = T.ROUGH;
  if (Math.hypot(h.pin[0] - p.x, h.pin[1] - p.y) < yd(.34) && p.strokes < PICKUP) { p.strokes++; p.holed = true; dashFinish(r); return; }
  if (p.strokes >= PICKUP) { p.strokes = PICKUP; p.holed = true; r.picked = true; dashFinish(r); return; }
  r.cpu.plan = null; r.cpu.launched = false; const g = r.lastStand || r.pos, dBall = Math.hypot(p.x - g.x, p.y - g.y), onG = p.lie === T.GREEN || p.lie === T.FRINGE; r.pos = { x: g.x, y: g.y };
  if (dBall < 28 || (onG && dBall < 60)) dashWalkTo(r, p.x, p.y, 'ball'); else if (Math.hypot(r.cart.x - g.x, r.cart.y - g.y) < 4) { r.st = 'enter'; r.t = 0; } else dashWalkTo(r, r.cart.x, r.cart.y, 'cart'); }
function dashPark(r) { // where to stop: by the ball, or at the green's edge
  const p = r.p; if (!NO_CART(typeAt(p.x, p.y))) { const F = norm(p.x - r.cart.x, p.y - r.cart.y), pin = hole().pin, side = (pin[0] - p.x) * F[1] - (pin[1] - p.y) * F[0] > 0 ? -1 : 1; return [p.x - F[0] * 2.2 + F[1] * 3.2 * side, p.y - F[1] * 2.2 - F[0] * 3.2 * side]; } // stop beside the ball, not behind it
  let best = null, bd = 1e9; for (let a = 0; a < 24; a++) for (let d = 4; d < 30; d += 1.5) { const x = p.x + Math.sin(a / 24 * 6.283) * d, y = p.y + Math.cos(a / 24 * 6.283) * d; if (NO_CART(typeAt(x, y))) continue; const sc = d + Math.hypot(x - r.cart.x, y - r.cart.y) * .15; if (sc < bd) { bd = sc; best = [x, y]; } break; } return best || [p.x, p.y - 8]; }
function routeTime(pts) { let s = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 6));
    for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * (k + .5) / n, y = a[1] + (b[1] - a[1]) * (k + .5) / n, t = typeAt(x, y); s += d / n / (NO_CART(t) ? .8 : SURF_V[t] || 5); } } return s; }
function dashCpuRoute(r) { // direct vs path; stronger golfers weigh a detour to an item box against where their ball sits
  const c = r.cart, tgt = dashPark(r), P = dashPath(), a = nearestOnPath(P, c.x, c.y), b = nearestOnPath(P, tgt[0], tgt[1]);
  const direct = [[c.x, c.y], tgt]; let via = [[c.x, c.y], [a[0], a[1]]]; if (b[2] >= a[2]) { for (let i = a[2] + 1; i <= b[2]; i++) via.push(P[i]); } else { for (let i = a[2]; i > b[2]; i--) via.push(P[i]); } via.push([b[0], b[1]], tgt);
  let route = routeTime(direct) <= routeTime(via) ? direct : via, rt = routeTime(route);
  if (!r.item) { const lead = Math.min(...DASH.racers.map(q => pinDistP(q.p))), behind = pinDistP(r.p) - lead, willing = (r.cpu.skill - 5) * .9 + (behind > 15 ? 2.5 : 0);
    let best = null; for (const bx of DASH.boxes) { if (bx.gone > 0) continue; const alt = [[c.x, c.y], [bx.x, bx.y], tgt], extra = routeTime(alt) - rt; if (extra < willing && (!best || extra < best.e)) best = { e: extra, alt }; }
    if (best) { route = best.alt; } }
  r.cpu.route = route.slice(1); r.cpu.tgt = tgt; r.cpu.stuckT = 0; }
function dashCpuDrive(r, dt) { const c = r.cart, cp = r.cpu; if (!cp.route || !cp.route.length) dashCpuRoute(r);
  let w = cp.route[0]; const dw = Math.hypot(w[0] - c.x, w[1] - c.y); if (dw < (cp.route.length > 1 ? 4 : 1.5) && cp.route.length > 1) { cp.route.shift(); w = cp.route[0]; }
  const last = cp.route.length === 1, want = Math.atan2(w[0] - c.x, w[1] - c.y); let da = angDiff(want - c.yaw);
  for (const o of dashObstacles()) { const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy); if (d > 9) continue; const ang = angDiff(Math.atan2(dx, dy) - c.yaw); if (Math.abs(ang) < .5 && d < 7 + o.r) da += (ang > 0 ? -1 : 1) * .9 * (1 - d / (9 + o.r)); }
  const dist = Math.hypot(w[0] - c.x, w[1] - c.y), slow = last && dist < 9;
  if (c.boost == null) c.boost = 1; cp.boostOn = cp.boostOn ? c.boost > .15 && Math.abs(da) < .35 && dist > 25 : c.boost > .7 && Math.abs(da) < .12 && dist > 45 && Math.random() < dt * (1 + (cp.skill - 5) * .4);
  r.ctl = { gas: !slow || Math.abs(c.v) < 1.2 && dist > 1.6, brake: slow && c.v > 2.2, steer: clamp(da * 2.2, -1, 1), hb: Math.abs(da) > 1.1 && c.v > 6, boost: !!cp.boostOn && !slow };
  if (last && dist < 1.8 && Math.abs(c.v) < 1.6) { c.v = 0; r.st = 'exit'; r.t = 0; r.ctl = null; }
  if (r.item && dashItemWhen(r.item) === 'drive' && !last && dist > 45) { if (r.item === 'turbo' && Math.abs(da) < .2) dashUseItem(r); else if (r.item === 'sand' && [T.WASH, T.SAND, T.ROUGH, T.DESERT].includes(typeAt(c.x + Math.sin(c.yaw) * 8, c.y + Math.cos(c.yaw) * 8))) dashUseItem(r); }
  cp.driveT = (cp.driveT || 0) + dt; const dBall = Math.hypot(r.p.x - c.x, r.p.y - c.y);
  if ((c.stuck > .8 || cp.driveT > 30) && dBall < 45 || cp.driveT > 55) { c.v = 0; r.st = 'exit'; r.t = 0; r.ctl = null; cp.driveT = 0; return; } // can't get the cart there: park and walk
  if (c.stuck > 1.6) { dashRecover(r); dashCpuRoute(r); } }

/* ---------- camera ---------- */
function dashCam(dt) { const me = DASH.racers[G.cur], who = DASH.spect != null ? DASH.racers[DASH.spect] : me; if (!who) return;
  if (DASH.count > 0 && me.human) { /* the tee view */ }
  else if (who.st === 'drive' || who.st === 'enter' || who.st === 'exit') { const c = who.cart, F = [Math.sin(c.yaw), Math.cos(c.yaw)], g = gz(c.x, c.y), back = 7.4 + Math.max(0, c.v) * .18;
    const bst = (c.turbo > 0 ? 1 : c.boosting ? .6 : 0); Object.assign(camT, { x: c.x - F[0] * (back + bst * 1.6), y: c.y - F[1] * (back + bst * 1.6), z: g + 3.3, yaw: c.yaw, pitch: 12.5 * DEG, f: FOCAL * (1 - bst * .16) }); }
  else if (who.st === 'walk' && who.walk) { const yaw = Math.atan2(who.walk.x - who.pos.x, who.walk.y - who.pos.y), F = [Math.sin(yaw), Math.cos(yaw)], g = gz(who.pos.x, who.pos.y);
    Object.assign(camT, { x: who.pos.x - F[0] * 6.2, y: who.pos.y - F[1] * 6.2, z: g + 2.6, yaw, pitch: 10 * DEG, f: FOCAL }); }
  else if ((DASH.spect != null || !who.human) && (who.st === 'flight' || who.st === 'aim' || who.st === 'swing' || who.st === 'tee')) { const b = who.st === 'flight' ? who.ball : { x: who.p.x, y: who.p.y }, h = hole(), yaw = Math.atan2(h.pin[0] - b.x, h.pin[1] - b.y), F = [Math.sin(yaw), Math.cos(yaw)], g = gz(b.x, b.y);
    Object.assign(camT, { x: b.x - F[0] * 16, y: b.y - F[1] * 16, z: g + 6.5 + Math.max(0, (b.z || g) - g) * .5, yaw, pitch: 15 * DEG, f: FOCAL }); }
  const k = 1 - Math.exp(-dt * 5); cam.x = lerp(cam.x, camT.x, k); cam.y = lerp(cam.y, camT.y, k); cam.z = lerp(cam.z, camT.z, k); cam.pitch = lerp(cam.pitch, camT.pitch, k); cam.f = lerp(cam.f || FOCAL, camT.f || FOCAL, k); cam.yaw += angDiff(camT.yaw - cam.yaw) * Math.min(1, k * 1.2); }
function dashSpectate(dt) { // after you hole out: watch whoever is closest to finishing, fast-forwarded
  const left = DASH.racers.filter(r => r.finish == null); if (!left.length) return; if (DASH.spect == null || DASH.racers[DASH.spect].finish != null) { left.sort((a, b) => pinDistP(a.p) - pinDistP(b.p)); DASH.spect = left[0].i; }
  G.phase = 'ddone'; G.speed = G.ff ? 6 : 3; }

/* ---------- end of hole / results ---------- */
function dashRank(rs) { return rs.slice().sort((a, b) => { const fa = a.finish != null && !a.picked, fb = b.finish != null && !b.picked; if (fa !== fb) return fa ? -1 : 1;
  if (fa) return adjT(a) - adjT(b); return (a.p.strokes - b.p.strokes) || (pinDistP(a.p) - pinDistP(b.p)); }); }
function dashEndHole() { DASH.done = true; G.speed = 1; G.phase = 'ddone'; const rank = dashRank(DASH.racers);
  rank.forEach(r => { const k = r.p.name, rec = DASH.totals[k] || (DASH.totals[k] = { name: k, col: r.col, human: r.human, el: 0, st: 0, adj: 0, dnf: 0, holes: [] }); const fin = r.finish != null && !r.picked;
    const el = fin ? r.finish : DASH.limit; rec.el += el; rec.st += r.p.strokes; rec.adj += el + STROKE_S * r.p.strokes + (fin ? 0 : 60); rec.dnf += fin ? 0 : 1; rec.holes.push({ fin, el, st: r.p.strokes, adj: el + STROKE_S * r.p.strokes }); });
  setTimeout(() => dashResults(rank), 1300); }
function dashResults(rank) {
  const last = DASH.hi >= DASH.holes.length - 1, cup = DASH.mode === 'cup', h = hole(), first = rank[0], firstIn = DASH.racers.filter(r => r.finish != null && !r.picked).sort((a, b) => a.finish - b.finish)[0];
  const rows = rank.map((r, i) => { const fin = r.finish != null && !r.picked; return `<tr class="${r.human ? 'me' : ''}"><td>${fin && i < 3 ? `<img class="pmed" src="ui/medals/shaded_medal${[1, 3, 2][i]}.png" alt="${['Gold', 'Silver', 'Bronze'][i]}">` : `<b>${fin ? i + 1 : '—'}</b>`}</td><td><i class="dot" style="background:${r.col}"></i>${esc(r.p.name)}</td><td>${fin ? fmtT(r.finish) : 'DNF'}</td><td>${r.p.strokes}</td><td><b>${fin ? fmtT(adjT(r)) : '—'}</b></td></tr>`; }).join('');
  const note = firstIn && firstIn !== first ? `<p class="dnote">${esc(firstIn.p.name)} was first in the cup at ${fmtT(firstIn.finish)}, but ${firstIn.p.strokes} strokes made it ${fmtT(adjT(firstIn))}. ${esc(first.p.name)} wins on adjusted time.</p>` : '';
  let tot = ''; if (cup) { const T2 = Object.values(DASH.totals).sort((a, b) => (a.dnf - b.dnf) || a.adj - b.adj);
    tot = `<h3>Cup after ${DASH.hi + 1} of ${DASH.holes.length}</h3><table class="dtab"><tr><th></th><th>Golfer</th><th>Time</th><th>Strokes</th><th>Adjusted</th></tr>${T2.map((t, i) => `<tr class="${t.human ? 'me' : ''}"><td><b>${i + 1}</b></td><td><i class="dot" style="background:${t.col}"></i>${esc(t.name)}</td><td>${fmtT(t.el)}</td><td>${t.st}</td><td><b>${fmtT(t.adj)}</b>${t.dnf ? ' <small>+DNF</small>' : ''}</td></tr>`).join('')}</table>`; }
  $('#dashRes').innerHTML = `<div class="plate box"><div class="advBanner"><span>${esc(h.name)} · ${cup ? 'Hole ' + (DASH.hi + 1) : 'Quick Race'}</span></div><p class="dsub">Adjusted time = elapsed + 30s per stroke. Lowest wins.</p>
    <table class="dtab"><tr><th></th><th>Golfer</th><th>Elapsed</th><th>Strokes</th><th>Adjusted</th></tr>${rows}</table>${note}${tot}
    <div class="row">${cup && !last ? '<button class="btn" id="dNext">Next hole ▶</button>' : '<button class="btn" id="dAgain">Race again</button>'}<button class="btn alt" id="dQuit">Done</button></div></div>`;
  $('#ovDash').classList.add('on'); Snd.play(first.human ? 'winner' : 'par'); setTimeout(() => Snd.play('medal'), 450);
  const nx = $('#dNext'), ag = $('#dAgain'); if (nx) nx.onclick = () => { $('#ovDash').classList.remove('on'); DASH.hi++; dashStartHole(); };
  if (ag) ag.onclick = () => { $('#ovDash').classList.remove('on'); const me = DASH.racers.find(r => r.human); startDash([{ name: (me || DASH.racers[0]).p.name, human: true, num: 1 }], DASH.mode, DASH.blOn); };
  $('#dQuit').onclick = () => { $('#ovDash').classList.remove('on'); dashExit(); openModes(); };
  DASH.lastRank = rank.map(r => ({ name: r.p.name, finish: r.finish, strokes: r.p.strokes, adj: adjT(r), picked: r.picked })); DASH.lastFirstIn = firstIn ? firstIn.p.name : null;
}
function dashExit() { DASH.on = false; G.mode = null; G.speed = 1; document.body.classList.remove('dash'); $('#dashHud').hidden = true; $('#dashCtl').hidden = true; }

/* ---------- drawing (inside drawWorld's depth-sorted list) ---------- */
function dashVis(add) {
  const cur = G.cur;
  for (const r of DASH.racers) { const c = r.cart, inCart = r.st === 'drive' || r.st === 'enter' && r.t > .3 || r.st === 'exit' && r.t < .2;
    add({ k: 'dash', x: c.x, y: c.y, draw: p => dashDrawCart(r, p, inCart) }) && drawShadow(c.x, c.y, CART.h, .7, 'cart');
    const shotMe = r.i === cur && r.human && ['aim', 'power', 'return', 'swing', 'flight', 'result'].includes(G.phase);
    if (!inCart && !shotMe && r.finish == null) { const at = r.st === 'walk' || r.st === 'exit' || r.st === 'enter' ? r.pos : r.st === 'tee' || r.st === 'aim' || r.st === 'swing' || r.st === 'flight' ? { x: r.p.x - Math.sin(r.face || 0) * .55 + Math.cos(r.face || 0) * .5, y: r.p.y - Math.cos(r.face || 0) * .55 - Math.sin(r.face || 0) * .5 } : r.pos;
      add({ k: 'dash', x: at.x, y: at.y, n: r.p.name, draw: p => dashDrawGolfer(r, p) }) && drawShadow(at.x, at.y, (SPR[r.p.name] || {}).Hm || ADULT_M, .22, 'crew'); }
    // balls: each golfer's own colour; the player's ball in flight is drawn by the normal pipeline
    if (r.finish == null) { if (r.human && r.i === cur && (G.phase === 'flight' || G.phase === 'result')) continue;
      const b = r.st === 'flight' ? r.ball : { x: r.p.x, y: r.p.y, z: null }; add({ k: 'dash', x: b.x, y: b.y, draw: p => dashDrawBall(r, b, p) }); } }
  for (const b of DASH.boxes) if (b.gone <= 0) add({ k: 'dash', x: b.x, y: b.y, draw: p => dashDrawBox(b, p) });
  if (DASH.blOn && itemsOn()) for (const it of DASH.blItems) if (!it.taken) add({ k: 'dash', x: it.x, y: it.y, draw: p => { const im = IIMG[ITEMS[it.kind].img]; if (!im || !im.complete) return; const s = Math.max(6, Math.round(.7 * p.s)), bob = Math.round(Math.sin(performance.now() / 300 + it.x) * s * .08); ctx.drawImage(im, Math.round(p.x - s / 2), Math.round(p.y - s - bob), s, s); } });
}
function dashDrawCart(r, p, inCart) { const c = r.cart; if (p.z < 5.5 && G.phase !== 'dash') return; const fade = G.phase !== 'dash' && G.phase !== 'ddone' && p.z < 11; if (fade) ctx.globalAlpha = .4;
  const SD = inCart && SEATED && SEATED.golfers[r.p.name]; if (SD && SD.img) { const F = [Math.sin(c.yaw), Math.cos(c.yaw)], Rr = [F[1], -F[0]], fx = F[0] * B.r[0] + F[1] * B.r[1], fz = F[0] * B.d[0] + F[1] * B.d[1];
    const v = Math.abs(fz) > Math.abs(fx) * 1.15 ? (fz > 0 ? 2 : 0) : (fx > 0 ? 1 : 3), a = proj(c.x - Rr[0] * .3 - F[0] * .1, c.y - Rr[1] * .3 - F[1] * .1, gz(c.x, c.y) + .3);
    if (a) { const k = a.s * SEATED.heightM / SD.ch, w = Math.round(SD.cw * k), h = Math.round(SD.ch * k); if (h >= 3) figDraw(SD.img, v * SD.cw, 0, SD.cw, SD.ch, Math.round(a.x - w / 2), Math.round(a.y - h), w, h); } }
  drawCart3D({ x: c.x, y: c.y, yaw: c.yaw, v: 0 }, p); ctx.globalAlpha = 1; if (c.turbo > 0 || c.boosting) dashFlames(r, c);
  const roof = proj(c.x, c.y, gz(c.x, c.y) + CART.h + .25); if (!roof) return; const s = Math.max(3, Math.round(roof.s * .32));
  flagOn(Math.round(roof.x), Math.round(roof.y + s * .6), Math.round(s * 2.6), Math.max(6, Math.round(s * 2.1)), r.col, true, (Math.sin(c.yaw) * B.r[0] + Math.cos(c.yaw) * B.r[1]) > .1, Math.max(1, Math.round(s * .16)), r.i); // team flag: the racer's colour with a checkered edge, streaming behind the cart
  if (inCart && !(SEATED && SEATED.golfers[r.p.name])) { const W_ = LOTSPR && LOTSPR.walk[r.p.name]; if (W_ && W_.img) { const seat = proj(c.x, c.y, gz(c.x, c.y) + CART.seat - .2); if (!seat) return; const k = seat.s / 26.1, cw = W_.cw, ch = W_.ch, f = 3;
      const sh = Math.round(ch * .58); figDraw(W_.img, f * cw, 3 * ch, cw, sh, Math.round(seat.x - W_.pivot[0] * k), Math.round(seat.y - W_.sit[f].pelvis[1] * k), Math.round(cw * k), Math.round(sh * k)); } }
  if (c.turbo > 0 && Math.random() < .7) emit(c.x - Math.sin(c.yaw) * 1.3, c.y - Math.cos(c.yaw) * 1.3, gz(c.x, c.y) + .3, (Math.random() - .5), (Math.random() - .5), .3, .35, .1, Math.random() < .5 ? '#7ae06a' : '#ffffff', 0);
}
function dashDrawGolfer(r, p) { const W_ = LOTSPR && LOTSPR.walk[r.p.name];
  if (r.powFx && !r.human && ['swing', 'aim', 'tee', 'flight'].includes(r.st)) { const ca = r.powFx === 'caddie', i = ca ? powAt(POW_MS.caddie, performance.now() - r.powT) : r.st === 'swing' ? Math.max(0, powAt(POW_MS.shot, r.t * 1000)) : r.st === 'flight' ? 5 : 0, im = i >= 0 && !(ca && r.st === 'flight') && powImg(r.p.name.toLowerCase().replace(/ /g, '-') + '-' + r.powFx + '-front'); if (im) { const k = p.s * MPF; if (256 * k < 3) return; figDraw(im, i * 288, 0, 288, 256, Math.round(p.x - 144 * k), Math.round(p.y - 218 * k), Math.round(288 * k), Math.round(256 * k)); return; } }
  if ((r.st === 'swing' || r.st === 'aim' || r.st === 'tee' || r.st === 'flight') && FRONT_SWING) { const fg = FRONT_SWING.golfers.find(g => g.name === r.p.name), im = FS_IMG[r.p.name];
    if (fg && !im && !FS_IMG['_' + r.p.name]) { FS_IMG['_' + r.p.name] = 1; const i2 = new Image(); i2.onload = () => { FS_IMG[r.p.name] = i2; }; i2.src = 'sprites/' + fg.sheet; }
    if (fg && im) { const ms = r.st === 'swing' ? r.t * 1000 : r.st === 'flight' ? 2000 : 0; let i = 0, acc = 0; if (ms > 0) { for (i = 0; i < fg.frames.length - 1; i++) { acc += fg.frames[i].durationMs; if (ms < acc) break; } }
      const f = fg.frames[i], pv = FRONT_SWING.pivot, k = p.s * MPF * 1.0; if (f.height * k < 3) return; figDraw(im, f.x, f.y, f.width, f.height, Math.round(p.x - pv.x * k), Math.round(p.y - pv.y * k), Math.round(f.width * k), Math.round(f.height * k)); return; } }
  if (W_ && W_.img) { const rel = angDiff((r.face || 0) - cam.yaw), row = Math.abs(rel) < .7 ? 2 : Math.abs(rel) > 2.4 ? 0 : 1, flip = row === 1 && rel < 0, fr = r.walking ? Math.floor((r.stepT || 0) / .135) % 4 : 0, k = p.s / 26.1, cw = W_.cw, ch = W_.ch;
    if (ch * k < 3) return; ctx.save(); if (flip) { ctx.translate(Math.round(p.x) * 2, 0); ctx.scale(-1, 1); } figDraw(W_.img, fr * cw, row * ch, cw, ch, Math.round(p.x - W_.pivot[0] * k), Math.round(p.y - W_.pivot[1] * k), Math.round(cw * k), Math.round(ch * k)); ctx.restore(); return; }
  billGolfer(SPR[r.p.name], p); }
function dashDrawBall(r, b, p) { const air = b.z != null && b.z - gz(b.x, b.y) > .05, q = air ? proj(b.x, b.y, b.z) : p; if (!q) return; const d = Math.max(2, Math.round(BALL_D * q.s)), x = Math.round(q.x - d / 2), y = Math.round(q.y - d);
  if (!air) { ctx.fillStyle = 'rgba(40,10,30,.5)'; ctx.fillRect(x, Math.round(p.y) - 1, d, 1); } ctx.fillStyle = r.col; ctx.fillRect(x, y, d, d); ctx.fillStyle = '#fff'; if (d >= 3) ctx.fillRect(x, y, 1, 1);
  if (!air && p.z > 12) { const by = Math.round(p.y) - 9 - (Math.floor(performance.now() / 300) % 2); ctx.fillStyle = '#17121f'; ctx.fillRect(Math.round(p.x) - 3, by - 1, 7, 5); ctx.fillStyle = r.col; ctx.fillRect(Math.round(p.x) - 2, by, 5, 2); ctx.fillRect(Math.round(p.x) - 1, by + 2, 3, 1); ctx.fillRect(Math.round(p.x), by + 3, 1, 1); } }
/* Power-up crates in the menu style: blue panel, light double border, gold question mark. Each size is drawn once, then the two faces you can see turn like a real cube. */
const BOXF = new Map(), BOXQ = ['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..'];
function boxFace(s, dark) { const key = s * 2 + (dark ? 1 : 0); let c = BOXF.get(key); if (c) return c; if (BOXF.size > 160) BOXF.clear(); let x; [c, x] = cv(s, s); const u = Math.max(1, Math.round(s / 18)), k = dark ? .66 : 1, col = h => { x.fillStyle = `rgb(${hex(h).map(v => Math.round(v * k)).join()})`; }, box = (m, h) => { col(h); x.fillRect(m, m, s - m * 2, s - m * 2); };
  box(0, '#17121f'); box(u, '#4fb0ff'); if (s >= 14) { box(u * 2, '#d8f1ff'); box(u * 3, '#0a1a3a'); } const m = s >= 14 ? u * 3 : u * 2, n = s - m * 2; for (let y = 0; y < n; y++) { const t = y / n; col(t < .5 ? '#2f7ad8' : t < .8 ? '#1f5cb4' : '#164488'); x.fillRect(m, m + y, n, 1); } if (s >= 14) { col('#6cc0ff'); x.fillRect(m, m, n, u); }
  if (s >= 24) { for (const [a, b] of [[m + u, m + u * 2], [s - m - u * 2, m + u * 2], [m + u, s - m - u * 2], [s - m - u * 2, s - m - u * 2]]) { col('#ffce3a'); x.fillRect(a, b, u, u); } }
  const q = Math.max(1, Math.floor(n * .74 / 7)), qx = Math.round((s - q * 6) / 2), qy = Math.round((s - q * 7) / 2), put = (dx, dy, f) => { for (let b = 0; b < 7; b++) for (let a = 0; a < 6; a++) if (BOXQ[b][a] === '#') { col(typeof f === 'string' ? f : f(b)); x.fillRect(qx + a * q + dx, qy + b * q + dy, q, q); } };
  if (n >= 7) { if (s >= 14) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) put(a * Math.max(1, q >> 1), b * Math.max(1, q >> 1), '#17121f'); put(0, 0, b => b < 2 ? '#fff0a0' : b < 5 ? '#ffce3a' : '#f0930f'); } else { col('#ffce3a'); x.fillRect(s >> 1, m, 1, Math.max(1, n)); }
  x.clearRect(0, 0, u, u); x.clearRect(s - u, 0, u, u); x.clearRect(0, s - u, u, u); x.clearRect(s - u, s - u, u, u); BOXF.set(key, c); return c; }
function dashDrawBox(b, p) { const s = Math.max(5, Math.round(1.05 * p.s)), bob = Math.round(Math.sin(b.t * 3 + b.ph) * s * .12), y = Math.round(p.y - s * 1.3 - bob), a = settings.reduce ? .32 : Math.floor(((b.t * .9 + b.ph) % 1.5708) * 14) / 14, w1 = Math.round(s * Math.cos(a)), w2 = Math.round(s * Math.sin(a)), x = Math.round(p.x - (w1 + w2) / 2);
  ctx.fillStyle = 'rgba(20,10,40,.32)'; ctx.fillRect(Math.round(p.x - s * .55), Math.round(p.y) - 1, Math.round(s * 1.1), Math.max(2, Math.round(s * .1)));
  if (w1 > 1) ctx.drawImage(boxFace(s, a > .8), x, y, w1, s); if (w2 > 1) ctx.drawImage(boxFace(s, a <= .8), x + w1, y, w2, s); }

/* ---------- HUD + controls ---------- */
const dashHold = { gas: false, brake: false, l: false, r: false, hb: false, boost: false }, padDash = { gas: false, brake: false, hb: false, steer: 0, boost: false }, dashTouch = { on: false, id: null, steer: 0, x: 0, y: 0 };
function dashHud() { if (!DASH.on) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); try { drawPow(); } catch (e) { console.warn(e); } ctx.restore(); const me = DASH.racers[G.cur]; if (!me) return; const el = $('#dashHud');
  if (DASH.count > 0) { const n = Math.ceil(DASH.count); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (n > 3 || (!settings.reduce && window.LIFE.count(ctx, DASH.count, W / 2, OY + PH * .6))) ctx.restore(); else { const s = 1 + (DASH.count % 1) * .6; ctx.translate(W / 2, OY + PH * .6); ctx.scale(s, s); chunk(String(n), 0, -20, 44, '#ffd23f'); ctx.restore(); } }
  else if (DASH.goT && performance.now() - DASH.goT < 1200) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); window.LIFE.count(ctx, -(performance.now() - DASH.goT) / 1000, W / 2, OY + PH * .6); ctx.restore(); }
  // minimap with every golfer, ball and item box
  try { const C = COURSE, pt = isPort(), M_ = pt ? { mm: C.mm, mw: C.mmW, mh: C.mmH } : C.mmBig, mw = M_.mw, mh = M_.mh, mx = W - 6 - mw, my = pt ? (() => { const st = $('#stage').getBoundingClientRect(), ur = $('#hud .ur').getBoundingClientRect(), u = st.width / W; return Math.round((Math.max(ur.bottom, st.top + 110) - st.top) / u) + 6; })() : OY + 56, sc = mw / C.mb.w; if (G.phase !== 'aim' || pinFar()) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); plate(mx - 2, my - 2, mw + 4, mh + 4); ctx.drawImage(M_.mm, mx, my); const P2 = (x, y) => [Math.round(mx + (x - C.mb.x0) * sc), Math.round(my + mh - (y - C.mb.y0) * sc)];
      for (const b of DASH.boxes) if (b.gone <= 0) { const [a, c] = P2(b.x, b.y); ctx.fillStyle = '#17121f'; ctx.fillRect(a - 2, c - 2, 4, 4); ctx.fillStyle = '#ffce3a'; ctx.fillRect(a - 1, c - 1, 2, 2); }
      const pin = hole().pin, [px, py] = P2(pin[0], pin[1]); ctx.fillStyle = '#ff3a1a'; ctx.fillRect(px, py - 4, 1, 4); ctx.fillRect(px + 1, py - 4, 2, 2);
      for (const r of DASH.racers) { const [bx, by] = P2(r.p.x, r.p.y); ctx.fillStyle = r.col; if (r.finish == null) ctx.fillRect(bx - 1, by - 1, 2, 2);
        const at = r.st === 'drive' || r.st === 'enter' ? r.cart : r.st === 'walk' || r.st === 'exit' ? r.pos : null; if (at) { const [cx, cy] = P2(at.x, at.y); ctx.fillStyle = '#17121f'; ctx.fillRect(cx - 2, cy - 2, 5, 5); ctx.fillStyle = r.col; ctx.fillRect(cx - 1, cy - 1, 3, 3); } } } } catch (e) { }
  // standings (page element, updated a few times a second)
  DASH.radarT = (DASH.radarT || 0) + 1; if (DASH.radarT % 6) { if (DASH.radarT % 2 === 0) dashSyncCtl(); return; }
  const rk = dashRank(DASH.racers), stName = r => r.finish != null ? (r.picked ? 'PICKED UP' : 'IN · ' + fmtT(r.finish)) : r.st === 'drive' ? 'DRIVING' : r.st === 'walk' || r.st === 'exit' || r.st === 'enter' ? 'ON FOOT' : r.st === 'flight' || (r.human && G.phase === 'flight') ? 'BALL IN AIR' : (r.p.lie === T.GREEN ? 'ON GREEN' : 'LINING UP');
  const rows = rk.map((r, i) => `<div class="dr${r.human ? ' me' : ''}"><i style="background:${r.col}"></i><b>${i + 1}</b><span>${esc(r.p.name)}</span><em>${stName(r)}</em><u>${fmtT0(adjT(r))}</u></div>`).join('');
  const pl = rk.indexOf(me) + 1, mine = `<div class="dme"><div class="dpl${DASH.list ? ' on' : ''}"><small>PLACE</small><b>${['1st', '2nd', '3rd'][pl - 1] || pl + 'th'}</b></div><div><small>TIME</small><b>${fmtT(me.finish != null ? me.finish : DASH.t)}</b></div><div><small>STROKES</small><b>${me.p.strokes}</b></div><div><small>TOTAL</small><b>${fmtT(adjT(me))}</b></div></div>`;
  const left = Math.max(0, DASH.limit - DASH.t), lim = left < 60 ? `<div class="dlim">TIME LIMIT ${fmtT0(left)}</div>` : '';
  const html = mine + lim + (DASH.list ? `<div class="dstand">${rows}</div>` : ''); if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  dashSyncCtl(); }
function dashSyncCtl() { const me = DASH.on && DASH.racers[G.cur]; const ctl = $('#dashCtl'); if (!ctl) return; const driving = !!(me && me.human && me.st === 'drive' && G.phase === 'dash');
  ctl.hidden = !driving; document.body.classList.toggle('dashDrive', driving);
  const b = $('#bItem'); if (me && me.human && DASH.on) { if (me.item) { const k = me.item, bl = k.startsWith('bl:'), src = bl ? 'sprites/items/' + ITEMS[k.slice(3)].img + '.png' : puIcon(k); b.hidden = false; if (b.dataset.k !== k) { b.dataset.k = k; b.querySelector('img').src = src; b.title = dashItemName(k); }
      const ok = dashItemWhen(k) === 'drive' ? driving : G.phase === 'aim'; b.disabled = !ok; b.querySelector('b').textContent = ok ? 'USE' : dashItemWhen(k) === 'drive' ? 'DRIVE' : 'AT BALL'; }
    else { b.hidden = true; b.dataset.k = ''; }
    const ib = $('#dItem'); if (ib) { ib.hidden = !me.item; if (me.item) { const k = me.item; ib.querySelector('img').src = k.startsWith('bl:') ? 'sprites/items/' + ITEMS[k.slice(3)].img + '.png' : puIcon(k); ib.disabled = dashItemWhen(k) !== 'drive'; } }
    const ex = $('#dExit'); if (ex) ex.disabled = !(driving && Math.abs(me.cart.v) < 1.6);
    const tb = $('#dTurbo'); if (tb) { const c = me.cart, b = c.turbo > 0 ? 1 : c.boost == null ? 1 : c.boost; tb.style.setProperty('--b', (b * 100).toFixed(0) + '%'); tb.classList.toggle('hot', c.turbo > 0 || !!c.boosting); tb.classList.toggle('low', b < .05); } }
}
function dashKey(e, down) { // keyboard while driving / walking
  if (!DASH.on || G.phase !== 'dash') return false; keys[e.key] = down; if (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Shift') e.preventDefault();
  if (down) { const me = DASH.racers[G.cur]; if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') dashPress(); else if (e.key === 'i' || e.key === 'I') dashUseItem(me); else if ((e.key === 'r' || e.key === 'R') && me.st === 'drive') dashRecover(me); else if (e.key === 'Escape') { if (paused) closeOv(); else openMenu(); } }
  return true; }
function dashBind() {
  const bindHold = (id, k) => { const el = $(id); if (!el) return; const on = e => { e.preventDefault(); dashHold[k] = true; el.classList.add('on'); }, off = () => { dashHold[k] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, off)); };
  bindHold('#dGas', 'gas'); bindHold('#dBrake', 'brake'); bindHold('#dLeft', 'l'); bindHold('#dRight', 'r'); bindHold('#dHb', 'hb'); bindHold('#dTurbo', 'boost');
  // touch steering: hold anywhere on the course and the cart drives toward your thumb; let go to coast
  const st = $('#stage'), dot = $('#steerDot'), upd = e => { const b = st.getBoundingClientRect(); dashTouch.x = e.clientX - b.left; dashTouch.y = e.clientY - b.top; dashTouch.steer = clamp((e.clientX - (b.left + b.width / 2)) / (b.width * .28), -1, 1); dot.style.transform = `translate(${dashTouch.x}px,${dashTouch.y}px) rotate(${dashTouch.steer * 60}deg)`; };
  st.addEventListener('pointerdown', e => { if (!(DASH.on && G.phase === 'dash' && DASH.racers[G.cur] && DASH.racers[G.cur].st === 'drive')) return; if (e.target.closest('button,#dashCtl,#topbtns,.ov')) return; dashTouch.on = true; dashTouch.id = e.pointerId; try { st.setPointerCapture(e.pointerId); } catch (x) { } upd(e); dot.hidden = false; e.preventDefault(); });
  st.addEventListener('pointermove', e => { if (dashTouch.on && e.pointerId === dashTouch.id) upd(e); });
  const end = e => { if (e.pointerId !== dashTouch.id) return; dashTouch.on = false; dashTouch.id = null; dashTouch.steer = 0; dot.hidden = true; }; ['pointerup', 'pointercancel'].forEach(ev => st.addEventListener(ev, end));
  $('#dashHud').addEventListener('pointerdown', e => { if (!e.target.closest('.dpl,.dstand')) return; e.stopPropagation(); e.preventDefault(); DASH.list = !DASH.list; Snd.play('tick'); });
  $('#dExit').onclick = () => dashPress(); $('#dItem').onclick = () => dashUseItem(DASH.racers[G.cur]); $('#dReset').onclick = () => { const me = DASH.racers[G.cur]; if (me && me.st === 'drive') dashRecover(me); };
  $('#dashBtn').onclick = () => { Snd.play('hapSel'); modeMap('dash'); };
  $('#playBtn').addEventListener('click', () => { dashSelect = false; pracSelect = false; if (setupC === 0) setupC = 3; }, true);
  $('#dsQuick').onclick = () => dashPick('quick'); $('#dsCup').onclick = () => dashPick('cup'); $('#dsBack').onclick = () => { Snd.play('back'); $('#ovDashSetup').classList.remove('on'); };
}
function dashSetup() { { const q = HOLES[dashCourseList('quick')[0]]; $('#dsQuick small').textContent = '1 hole · ' + titleCase(q.name) + ', par ' + q.par; $('#dsCup').hidden = courseNow().holes.length < 3; } $('#ovDashSetup').classList.add('on'); }
function dashPick(mode) { Snd.play('ui'); $('#ovDashSetup').classList.remove('on'); const bl = !!$('#dsBL').checked; DASH.pendingMode = mode; DASH.pendingBL = bl; dashSelect = true; setupH = 1; setupC = 0; openSelect(); }
let dashSelect = false, pracSelect = false;
document.addEventListener('DOMContentLoaded', () => { try { dashBind(); } catch (e) { console.warn(e); } });
if (document.readyState !== 'loading') { try { dashBind(); } catch (e) { } }

}
