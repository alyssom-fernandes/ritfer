// Ritfer: service worker do PWA. Rede primeiro (pega versões novas); sem internet,
// o que já veio fica em cache, então o app abre offline. As respostas guardadas
// mantêm os cabeçalhos COOP/COEP, e a página continua com threads.
// A coleção não passa por aqui: ela fica no IndexedDB.
//
// As telas do próprio Anki (os gráficos, em /graphs) chamam POST /_anki/<método> com o corpo
// em protobuf. Não há servidor: o pedido vai à janela do Ritfer, que tem o núcleo em
// WebAssembly (ui/src/lib/wasm.ts), e a resposta volta pela porta da mensagem.
const VERSAO = "ritfer-pwa-v3";

function paraBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(texto) {
  const s = atob(texto);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}
async function telaAnki(pedido, metodo) {
  // a janela de cima (a interface), nunca a própria tela do Anki, que está num iframe
  const janelas = await self.clients.matchAll({ type: "window" });
  const app = janelas.find((c) => c.frameType === "top-level" && !new URL(c.url).pathname.startsWith("/graphs"));
  if (!app) return new Response("o Ritfer não está aberto", { status: 503 });
  const dados = paraBase64(new Uint8Array(await pedido.arrayBuffer()));
  const r = await new Promise((ok) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = (e) => ok(e.data);
    app.postMessage({ tipo: "tela_anki", metodo, dados }, [canal.port2]);
    setTimeout(() => ok({ erro: "o núcleo não respondeu" }), 60000);
  });
  if (r.erro) return new Response(r.erro, { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(deBase64(r.dados), { headers: { "Content-Type": "application/binary" } });
}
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
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.startsWith("/_anki/")) {
    e.respondWith(telaAnki(e.request, url.pathname.slice("/_anki/".length)));
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/__relay/")) return;
  e.respondWith(fetch(e.request).then((r) => {
    // só respostas inteiras: o áudio chega em partes (206), e o cache não guarda resposta parcial
    if (r.status === 200) { const c = r.clone(); caches.open(VERSAO).then((k) => k.put(e.request, c)).catch(() => {}); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("/index.html"))));
});
