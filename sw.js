/* GOLFFELLAS · World Tour: keeps a copy of the game on the phone so it opens fast and plays with no signal.
   Game code: always the newest from the site, the saved copy only if the site can't be reached. Art and sound: saved copy first, refreshed quietly behind it. */
const C = 'gwt-app-1', FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, CODE = /(\/|\.html|\.js|\.json|\.webmanifest)$/;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'manifest.webmanifest']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(L => Promise.all(L.filter(k => k.startsWith('gwt-app-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const keep = async (q, r) => { if (r && r.status === 200) { try { await (await caches.open(C)).put(q, r.clone()); } catch (e) { } } return r; }, had = q => caches.open(C).then(c => c.match(q, { ignoreVary: true }));
async function fresh(q, page) { const key = page ? './' : q, net = fetch(q).then(r => keep(key, r)), old = had(key); net.catch(() => { });
  const slow = new Promise(r => setTimeout(async () => { const o = await old; if (o) r(o); }, 5000)); // a weak signal shouldn't hold the game up
  try { const r = await Promise.race([net, slow]); if (r.ok || r.status < 500) return r; return (await old) || r; } catch (e) { const o = await old; if (o) return o; throw e; } }
async function quick(e) { const o = await had(e.request), net = fetch(e.request).then(r => keep(e.request, r)); if (!o) return net; e.waitUntil(net.catch(() => { })); return o; }
self.addEventListener('fetch', e => { const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || q.headers.has('range')) return; const mine = u.origin === location.origin;
  if (!mine && !FONT.test(q.url)) return; if (q.mode === 'navigate') { if (mine && /\/(index\.html)?$/.test(u.pathname)) e.respondWith(fresh(q, true)); return; }
  if (mine && CODE.test(u.pathname) && !u.pathname.includes('/data/courses/')) e.respondWith(fresh(q)); else if (!/\/music\//.test(u.pathname)) e.respondWith(quick(e)); });
/* the page tells us what it loaded before we were running, so the very next open already works offline */
self.addEventListener('message', e => { if (!e.data || !Array.isArray(e.data.keep)) return; e.waitUntil((async () => { const c = await caches.open(C); for (const u of e.data.keep) { if (!u.startsWith(location.origin + '/') && !FONT.test(u)) continue; try { if (!await c.match(u, { ignoreVary: true })) { const r = await fetch(u); if (r.status === 200) await c.put(u, r); } } catch (x) { } } if (e.source) e.source.postMessage({ kept: true }); })()); });
