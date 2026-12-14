// Ritfer: service worker do experimento 0.5.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Guarda a página e o núcleo wasm em cache, para o PWA abrir sem internet
// depois de fechado. As respostas guardadas mantêm os cabeçalhos COOP/COEP do
// Caddy, então a página continua com isolamento de origem (threads) offline.
// A coleção não passa por aqui: ela fica no IndexedDB.

const VERSAO = "ritfer-05-v1";
const ARQUIVOS = ["./", "index.html", "app.js", "ritfer_wasm.js", "ritfer_wasm.wasm",
                  "manifest.webmanifest", "icone-192.png", "icone-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // coleção de teste, retransmissor e qualquer outra origem: sempre pela rede
  if (url.origin !== location.origin || url.pathname.startsWith("/teste/") ||
      url.pathname.startsWith("/__relay/")) return;
  // rede primeiro (pega versões novas), cache se estiver sem internet
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok && e.request.method === "GET") {
          const copia = r.clone();
          caches.open(VERSAO).then((c) => c.put(e.request, copia));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
