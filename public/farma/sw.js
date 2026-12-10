// Gerado por scripts/make-offline.ts. Guarda o app e a lista de medicamentos; nunca dados do banco.
const PREFIX = "arua-farma:" + new URL(self.registration.scope).pathname + ":";
const CACHE = PREFIX + "927500618270";
const FILES = ["./","_next/static/SDNlt8kheOvgeDvxpAvOF/_buildManifest.js","_next/static/SDNlt8kheOvgeDvxpAvOF/_clientMiddlewareManifest.js","_next/static/SDNlt8kheOvgeDvxpAvOF/_ssgManifest.js","_next/static/chunks/0cz1d0mv5g_q7.js","_next/static/chunks/0ewxx73u2zi-z.js","_next/static/chunks/0uyl-6artxdov.js","_next/static/chunks/0xr5amrc41vwq.js","_next/static/chunks/16xc-_ls19cyl.css","_next/static/chunks/19ae2cskf6qhj.js","_next/static/chunks/1s3s1m8hltwjb.js","_next/static/chunks/1upmfdl5prjqk.js","_next/static/chunks/26707-wvjxoj2.js","_next/static/chunks/2xearbf2o_dcs.js","_next/static/chunks/3kd0gwfm-w7nu.js","_next/static/chunks/3td5t1xo20aiu.js","_next/static/chunks/turbopack-1is2mjkapzlwt.js","_next/static/media/icon.2e3pqw06f3xnq.svg","_next/static/media/montserrat-cyrillic-ext-wght-normal.31kzpg2b0a5rp.woff2","_next/static/media/montserrat-cyrillic-wght-normal.34sqywawp5ooo.woff2","_next/static/media/montserrat-latin-ext-wght-normal.0qrnuj2_50brc.woff2","_next/static/media/montserrat-latin-wght-normal.0s216eisv2o7-.woff2","_next/static/media/montserrat-vietnamese-wght-normal.3-nce-jb_9bxk.woff2","_next/static/media/source-sans-3-cyrillic-ext-wght-normal.33w7g65vd3xz5.woff2","_next/static/media/source-sans-3-cyrillic-wght-normal.2rcjvmmvk3bh-.woff2","_next/static/media/source-sans-3-greek-ext-wght-normal.40-hzj_rqvbfk.woff2","_next/static/media/source-sans-3-greek-wght-normal.0vfp1ugcsto3b.woff2","_next/static/media/source-sans-3-latin-ext-wght-normal.1zvx38bd_81k2.woff2","_next/static/media/source-sans-3-latin-wght-normal.319-552wy8l00.woff2","_next/static/media/source-sans-3-vietnamese-wght-normal.0bv79zydc9idm.woff2","data/medicamentos.json","icon.svg","images/bot-avatar.png","images/icon-192.png","images/icon-512.png","manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Outras origens (banco, Anvisa) passam direto.
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("./", { cacheName: CACHE })));
    return;
  }
  event.respondWith(caches.match(request, { cacheName: CACHE, ignoreSearch: true }).then((hit) => hit || fetch(request)));
});
