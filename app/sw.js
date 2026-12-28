// Keeps the whole app on the phone, so it opens without a connection.
// `node tools/stamp.mjs` rewrites the next two lines whenever a file changes.
const VERSION = '8a4249c5c6';
const FILES = ["./","css/app.css","fonts/heebo-bold.ttf","fonts/heebo-regular.ttf","fonts/heebo.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","js/backup.js","js/bidi.js","js/dropbar.js","js/export.js","js/files.js","js/fish.js","js/history.js","js/home.js","js/hours.js","js/install.js","js/main.js","js/pdf.js","js/platform.js","js/pour.js","js/report.js","js/settings.js","js/store.js","js/tank.js","js/tankview.js","js/timefield.js","js/ui.js","js/welcome.js","js/xlsx.js","manifest.webmanifest"];

const PREFIX = 'shaa-tova-', CACHE = PREFIX + VERSION;

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  // The version in the address keeps an older copy on the hosting network from slipping into a new version.
  await Promise.all(FILES.map(async f => {
    const res = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    await cache.put(f, res);
  }));
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // Other sites can live on the same address, so only this app's own old copies are removed.
  const old = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  // The window that asked for the update starts over by itself. Any other one still runs the version before, which
  // may not understand what this version saves, so it starts over too.
  if (old.length) for (const w of await self.clients.matchAll({ type: 'window' })) if (w.id !== asked) w.navigate?.(w.url).catch(() => {});
})()));

let asked = '';
self.addEventListener('message', e => { if (e.data === 'activate') { asked = e.source?.id ?? ''; self.skipWaiting(); } });

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true })) ?? fetch(request);
  })());
});
