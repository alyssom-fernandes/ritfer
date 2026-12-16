// Ritfer: service worker do PWA. Rede primeiro (pega versões novas); sem internet,
// o que já veio fica em cache, então o app abre offline. As respostas guardadas
// mantêm os cabeçalhos COOP/COEP, e a página continua com threads.
// A coleção não passa por aqui: ela fica no IndexedDB.
//
// As telas do próprio Anki (os gráficos, em /graphs) chamam POST /_anki/<método> com o corpo
// em protobuf. Não há servidor: o pedido vai à janela do Ritfer, que tem o núcleo em
// WebAssembly (ui/src/lib/wasm.ts), e a resposta volta pela porta da mensagem.
// tools/publicar-pwa.mjs troca este nome por um com o resumo dos arquivos publicados
const VERSAO = "ritfer-pwa-v6";
// o áudio baixado para usar sem internet fica num cache à parte, que a troca de versão não apaga
// (Ajustes > Áudio sem internet). A coleção nunca está aqui: ela fica no IndexedDB.
const AUDIO = "ritfer-audio-v1";

/** Responde a um pedido de áudio a partir do arquivo inteiro guardado; com Range, devolve
 *  206 Partial Content (sem isso, o player não deixa avançar no áudio offline). */
async function comFaixa(pedido, inteira) {
  const faixa = pedido.headers.get("range");
  if (!faixa) return inteira;
  const corpo = await inteira.blob();
  const m = /bytes=(\d*)-(\d*)/.exec(faixa);
  const total = corpo.size;
  let ini = m && m[1] ? Number(m[1]) : 0;
  let fim = m && m[2] ? Number(m[2]) : total - 1;
  if (m && !m[1] && m[2]) { ini = Math.max(0, total - Number(m[2])); fim = total - 1; }
  if (ini >= total || fim < ini) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  fim = Math.min(fim, total - 1);
  return new Response(corpo.slice(ini, fim + 1), {
    status: 206,
    headers: {
      "Content-Type": inteira.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${ini}-${fim}/${total}`,
      "Content-Length": String(fim - ini + 1),
      "Accept-Ranges": "bytes",
    },
  });
}
async function audio(pedido) {
  const guardado = await caches.open(AUDIO).then((c) => c.match(pedido.url));
  if (guardado) return comFaixa(pedido, guardado);
  try { return await fetch(pedido); }
  catch { return new Response("sem internet e sem este áudio baixado", { status: 504 }); }
}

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
  const app = janelas.find((c) => c.frameType === "top-level" && !/^\/(graphs|deck-options\/)/.test(new URL(c.url).pathname));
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
  // tudo o que o app usa (telas, pacotes de texto, telas do Anki), para abrir sem internet desde
  // a primeira vez; a lista sai do build (precache.json). O áudio fica para Ajustes.
  e.waitUntil(caches.open(VERSAO).then(async (c) => {
    await c.addAll(BASE);
    try {
      const lista = await (await fetch("/precache.json", { cache: "no-store" })).json();
      for (let i = 0; i < lista.length; i += 8) await Promise.all(lista.slice(i, i + 8).map((u) => c.add(u).catch(() => {})));
    } catch { /* sem a lista, o cache se forma pelo uso */ }
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== AUDIO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/** A página das telas do Anki (/graphs, /deck-options/<id>). No Cloudflare, a regra de reescrita
 *  do _redirects vira um redirecionamento para /anki-web/, e o roteador do Anki, vendo esse
 *  caminho, mostra "404"; /deck-options/<id> nem tem regra e cairia no index.html do Ritfer.
 *  Aqui a página do Anki é servida no próprio endereço pedido, e o roteador acha a tela. */
async function paginaAnki() {
  let r;
  try { r = await fetch("/anki-web/", { cache: "no-cache" }); if (!r.ok) r = undefined; } catch { /* sem internet */ }
  if (!r) r = (await caches.match("/anki-web/")) || (await caches.match("/anki-web/index.html"));
  if (!r) return new Response("tela do Anki indisponível sem internet", { status: 504 });
  if (r.status === 200 && !r.redirected) caches.open(VERSAO).then((k) => k.put("/anki-web/", r.clone())).catch(() => {});
  // uma resposta nova: a de um redirecionamento não serve para uma navegação
  return new Response(await r.blob(), { status: 200, headers: r.headers });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.startsWith("/_anki/")) {
    e.respondWith(telaAnki(e.request, url.pathname.slice("/_anki/".length)));
    return;
  }
  if (e.request.method === "GET" && e.request.mode === "navigate" && url.origin === location.origin
      && (url.pathname === "/graphs" || url.pathname.startsWith("/deck-options/"))) {
    e.respondWith(paginaAnki());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/__relay/")) return;
  if (url.pathname.startsWith("/pacotes/") && url.pathname.endsWith(".mp3")) { e.respondWith(audio(e.request)); return; }
  // o núcleo (26 MB) vem do cache: com "rede primeiro" ele baixava de novo a cada abertura, e era isso
  // que deixava o app lento ao recarregar. Uma versão nova do núcleo vem com uma VERSAO nova
  // (tools/publicar-pwa.mjs põe nela o resumo dos arquivos), e a troca de versão refaz o cache.
  if (url.pathname === "/ritfer_wasm.wasm" || url.pathname === "/ritfer_wasm.js") {
    e.respondWith(caches.open(VERSAO).then(async (c) => {
      const guardado = await c.match(url.pathname);
      if (guardado) return guardado;
      const r = await fetch(e.request);
      if (r.status === 200) await c.put(url.pathname, r.clone()).catch(() => {});
      return r;
    }));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => {
    // só respostas inteiras: o áudio chega em partes (206), e o cache não guarda resposta parcial
    if (r.status === 200) { const c = r.clone(); caches.open(VERSAO).then((k) => k.put(e.request, c)).catch(() => {}); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("/index.html"))));
});
