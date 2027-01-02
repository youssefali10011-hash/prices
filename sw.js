/* استعلام الأسعار — service worker
   بيحفظ الصفحة وقائمة الأسعار على الموبايل، وبيجيب الأسعار من النت الأول لو النت موجود. */
const V = 'prices-v7';
const CORE = ['./', './index.html', './manifest.json', './shop.json', './notice.json', './data.json', './icons/icon-512.png', './icons/logo.png', './icons/icon-192.png', './icons/maskable-512.png', './icons/favicon.png', './fonts/cairo-arabic.woff2', './fonts/cairo-latin.woff2', './fonts/cairo-latin-ext.woff2'];
const EXT = [
  'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all([...CORE, ...EXT].map(u => c.add(u).catch(() => { })));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== V).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const keyOf = u => { const k = new URL(u.href); k.search = ''; return k.href; };

async function netFirst(req, u) {
  const c = await caches.open(V), k = keyOf(u);
  try {
    const r = await fetch(req, { cache: 'no-store' });
    if (r && r.ok) c.put(k, r.clone()).catch(() => { });
    return r;
  } catch (e) {
    const hit = (await c.match(k)) || (await c.match(req));
    if (hit) return hit;
    return new Response('{"updated":null,"items":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
}

async function navFirst(req) {
  const c = await caches.open(V);
  const hit = (await c.match('./index.html')) || (await c.match(req));
  if (hit) {
    fetch(req).then(r => { if (r && r.ok) c.put('./index.html', r.clone()).catch(() => { }); }).catch(() => { });
    return hit;
  }
  try {
    const r = await fetch(req);
    if (r && r.ok) c.put('./index.html', r.clone()).catch(() => { });
    return r;
  } catch (e) {
    return new Response('<!doctype html><meta charset="utf-8"><h2 style="font-family:sans-serif;text-align:center;margin-top:40vh">محتاج تفتح الموقع مرة واحدة والنت شغال</h2>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function staleWhile(req) {
  const c = await caches.open(V);
  const hit = await c.match(req);
  const net = fetch(req).then(r => {
    if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => { });
    return r;
  }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}

/* مفتاح الموقع: بيتجاب من النت كل مرة. لو النت مقطوع، بنرد بخطأ
   عشان الموقع يفضل مقفول بدل ما يشتغل بنسخة قديمة مفتوحة. */
async function switchOnly(req) {
  try {
    const r = await fetch(req, { cache: 'no-store' });
    return r;
  } catch (e) {
    return new Response('{"open":false}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  const same = u.origin === location.origin;
  if (same && /\/switch\.json$/.test(u.pathname)) { e.respondWith(switchOnly(req)); return; }
  if (same && /\/(data|notice|shop)\.json$/.test(u.pathname)) { e.respondWith(netFirst(req, u)); return; }
  if (req.mode === 'navigate') { e.respondWith(navFirst(req)); return; }
  e.respondWith(staleWhile(req));
});
