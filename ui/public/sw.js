// Ritfer: service worker do PWA. Rede primeiro (pega versões novas); sem internet,
// o que já veio fica em cache, então o app abre offline. As respostas guardadas
// mantêm os cabeçalhos COOP/COEP, e a página continua com threads.
// A coleção não passa por aqui: ela fica no IndexedDB.
const VERSAO = "ritfer-pwa-v1";
const BASE = ["/", "/index.html", "/ritfer_wasm.js", "/ritfer_wasm.wasm", "/manifest.webmanifest", "/icone-256.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/__relay/")) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(VERSAO).then((k) => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("/index.html"))));
});
