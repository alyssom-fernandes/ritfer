// Ritfer: service worker do PWA. O app é um pacote de versão: a casca (index.html), os assets, o
// núcleo e as telas do Anki saem do cache da versão instalada, sem esperar a rede (com sinal
// fraco, "rede primeiro" segurava a abertura por segundos mesmo com tudo guardado). Assim a
// interface e o núcleo são sempre da mesma publicação, e o app abre offline.
// A versão nova chega pelo próprio service worker: o navegador confere o sw.js a cada abertura, e
// a página confere de novo ao voltar ao app (lib/wasm.ts). Um sw.js novo baixa a versão inteira em
// segundo plano (o que não mudou é copiado da versão guardada) e espera: entra quando a interface
// pede ("Atualizar") ou quando o app é fechado.
// As respostas guardadas mantêm os cabeçalhos COOP/COEP, e a página continua com threads.
// A coleção não passa por aqui: ela fica no IndexedDB.
//
// As telas do próprio Anki (os gráficos, em /graphs) chamam POST /_anki/<método> com o corpo
// em protobuf. Não há servidor: o pedido vai à janela do Ritfer, que tem o núcleo em
// WebAssembly (ui/src/lib/wasm.ts), e a resposta volta pela porta da mensagem.
// tools/publicar-pwa.mjs troca este nome por um com o resumo dos arquivos publicados
const VERSAO = "ritfer-pwa-v7";
const PREFIXO = "ritfer-pwa-";
// os pacotes das línguas (textos, exercícios, dicionário e áudio) ficam num cache à parte, que a troca
// de versão não apaga e que a página enche e lê sozinha (ui/src/lib/lingua/pacotes.ts). A coleção nunca está aqui: ela fica no IndexedDB.
const AUDIO = "ritfer-audio-v1";
// o texto do lembrete da noite, que a página atualiza (ui/src/lib/lembrete.ts); também fica
const LEMBRETE = "ritfer-lembrete-v1";

/** Responde a um pedido de áudio a partir do arquivo inteiro guardado; com Range, devolve
 *  206 Partial Content (sem isso, o player não deixa avançar no áudio offline). */
async function comFaixa(pedido, inteira) {
  const faixa = pedido.headers.get("range");
  const m = faixa && /^bytes=(\d*)-(\d*)$/.exec(faixa.trim());
  // sem trecho, ou com um formato que não se atende (vários trechos): o arquivo inteiro
  if (!m || (!m[1] && !m[2])) return inteira;
  const corpo = await inteira.blob();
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
/** Um áudio de verdade: inteiro e não a página do app (no Cloudflare, um arquivo que não existe
 *  volta como o index.html, com 200). */
const ehAudio = (r) => r.status === 200 && !/^text\//i.test(r.headers.get("Content-Type") || "");
async function audio(pedido) {
  const c = await caches.open(AUDIO);
  const guardado = await c.match(pedido.url);
  if (guardado) {
    if (ehAudio(guardado)) return comFaixa(pedido, guardado);
    // uma versão antiga guardou a página no lugar do áudio: sai, e vale o da internet
    await c.delete(pedido.url).catch(() => {});
  }
  try {
    // sem o Range: o Cloudflare não atende trecho de arquivo e manda o arquivo inteiro, com 200, e
    // o player (o do iPhone sempre) espera o trecho que pediu. Quem corta é o app.
    const r = await fetch(pedido.url, { credentials: "same-origin", signal: pedido.signal });
    if (r.status !== 200) return r;
    if (!ehAudio(r)) return new Response("este áudio não está mais no ar", { status: 404 });
    return await comFaixa(pedido, r);
  } catch { return new Response("sem internet e sem este áudio baixado", { status: 504 }); }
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
  const apps = janelas.filter((c) => c.frameType === "top-level" && !/^\/(graphs|deck-options\/)/.test(new URL(c.url).pathname));
  if (!apps.length) return new Response("o Ritfer não está aberto", { status: 503 });
  const dados = paraBase64(new Uint8Array(await pedido.arrayBuffer()));
  // com duas janelas, só uma tem o núcleo; a que espera a vez responde { outra: true }
  const r = await new Promise((ok) => {
    let faltam = apps.length;
    for (const app of apps) {
      const canal = new MessageChannel();
      canal.port1.onmessage = (e) => { if (!e.data.outra) ok(e.data); else if (!--faltam) ok({ erro: "o Ritfer está esperando a vez" }); };
      app.postMessage({ tipo: "tela_anki", metodo, dados }, [canal.port2]);
    }
    setTimeout(() => ok({ erro: "o núcleo não respondeu" }), 60000);
  });
  if (r.erro) return new Response(r.erro, { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(deBase64(r.dados), { headers: { "Content-Type": "application/binary" } });
}
/** Arquivos com o resumo do conteúdo no nome: nunca mudam, e servem de qualquer versão guardada. */
const imutavel = (p) => p.startsWith("/assets/") || p.startsWith("/anki-web/_app/immutable/") || /^\/ritfer_wasm\.[\w-]+\.(js|wasm)$/.test(p);

/** Nunca guardar HTML no lugar de outro arquivo: no Cloudflare, um arquivo que não existe mais
 *  (o Praticar-<resumo>.js de uma publicação anterior) volta como o index.html, com 200. */
function guardavel(caminho, r) {
  if (!r || r.status !== 200) return false;
  const html = (r.headers.get("Content-Type") || "").includes("text/html");
  const ext = /\.[a-z0-9]+$/i.exec(caminho)?.[0].toLowerCase();
  return !html || !ext || ext === ".html";
}

/** As versões guardadas e a lista (arquivo → resumo) de cada uma, para copiar o que não mudou. */
async function versoesGuardadas() {
  const r = [];
  for (const nome of (await caches.keys()).filter((k) => k.startsWith(PREFIXO) && k !== VERSAO)) {
    const c = await caches.open(nome);
    let lista = {};
    try { const j = await (await c.match("/precache.json"))?.json(); if (j && !Array.isArray(j)) lista = j; } catch { /* versão sem resumos */ }
    r.push({ c, lista });
  }
  return r;
}

/** Guarda cada endereço no cache novo: copia da versão guardada quando é o mesmo arquivo (nome
 *  imutável ou o mesmo resumo), senão baixa. Uma publicação que só muda a interface deixa de
 *  baixar de novo o núcleo. */
async function guardarTodos(c, urls, lista, guardadas, obrigatorio) {
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(async (u) => {
      try {
        for (const g of guardadas) {
          if (!imutavel(u) && !(lista[u] && g.lista[u] === lista[u])) continue;
          const r = await g.c.match(u);
          if (r) { await c.put(u, r); return; }
        }
        const r = await fetch(u, { cache: imutavel(u) ? "default" : "no-cache" });
        if (!guardavel(u, r)) throw new Error(`${u}: ${r.status}`);
        await c.put(u, r);
      } catch (e) {
        if (obrigatorio) throw e;
      }
    }));
  }
}

self.addEventListener("install", (e) => {
  // tudo o que o app usa (telas, núcleo, telas do Anki), para abrir sem internet desde a primeira
  // vez; a lista sai do build (precache.json). As línguas vêm quando a pessoa escolhe (lib/lingua/pacotes.ts).
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    // a casca desta versão e o que ela carrega: o núcleo (o nome vem no index.html) e os assets.
    // Sem eles a instalação falha, e a versão anterior continua.
    const casca = await fetch("/", { cache: "no-cache" });
    if (!guardavel("/", casca) || casca.redirected) throw new Error(`casca: ${casca.status}`);
    const html = await casca.clone().text();
    const nucleo = /<meta name="ritfer-nucleo" content="([^"]+)"/.exec(html)?.[1];
    const essenciais = nucleo ? [`${nucleo}.js`, `${nucleo}.wasm`] : ["/ritfer_wasm.js", "/ritfer_wasm.wasm"];
    for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) essenciais.push(m[1]);
    let lista = {};
    try {
      const j = await (await fetch("/precache.json", { cache: "no-store" })).json();
      lista = Array.isArray(j) ? Object.fromEntries(j.map((u) => [u, ""])) : j;
    } catch { /* sem a lista, o cache se forma pelo uso */ }
    // todos os pedaços da interface (Praticar, Trilha…), não só os da abertura: um pedaço que
    // faltasse no cache viria da rede, de outra publicação, e a aba ficaria em branco
    for (const u of Object.keys(lista)) if (u.startsWith("/assets/") && !essenciais.includes(u)) essenciais.push(u);
    const guardadas = await versoesGuardadas();
    await guardarTodos(c, essenciais, lista, guardadas, true);
    await c.put("/", casca);
    await guardarTodos(c, Object.keys(lista).filter((u) => u !== "/" && !essenciais.includes(u)), lista, guardadas, false);
    await c.put("/precache.json", new Response(JSON.stringify(lista), { headers: { "Content-Type": "application/json" } }));
    // a primeira instalação assume já (a página ainda não tem service worker); uma atualização
    // espera a interface pedir, para nunca trocar a versão debaixo de uma página aberta
    if (!self.registration.active) await self.skipWaiting();
  })());
});
self.addEventListener("message", (e) => {
  if (e.data && e.data.tipo === "ativar") self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== AUDIO && k !== LEMBRETE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** A página das telas do Anki (/graphs, /deck-options/<id>). No Cloudflare, a regra de reescrita
 *  do _redirects vira um redirecionamento para /anki-web/, e o roteador do Anki, vendo esse
 *  caminho, mostra "404"; /deck-options/<id> nem tem regra e cairia no index.html do Ritfer.
 *  Aqui a página do Anki é servida no próprio endereço pedido, e o roteador acha a tela. */
async function paginaAnki() {
  const c = await caches.open(VERSAO);
  let r = (await c.match("/anki-web/")) || (await c.match("/anki-web/index.html"));
  if (!r) {
    try {
      r = await fetch("/anki-web/", { cache: "no-cache" });
      if (guardavel("/anki-web/", r)) await c.put("/anki-web/", r.clone()).catch(() => {});
      else r = undefined;
    } catch { /* sem internet */ }
  }
  if (!r) return new Response("tela do Anki indisponível sem internet", { status: 504 });
  // uma resposta nova: a de um redirecionamento não serve para uma navegação
  return new Response(await r.blob(), { status: 200, headers: r.headers });
}

/** A casca (index.html) da versão instalada, para qualquer caminho do app: interface e núcleo
 *  saem sempre da mesma publicação, e a abertura não espera a rede. */
async function casca(pedido) {
  const guardada = await caches.open(VERSAO).then((c) => c.match("/"));
  if (guardada) return guardada;
  try { return await fetch(pedido); }
  catch { return (await caches.match("/")) || new Response("sem internet", { status: 504 }); }
}

/** Cache primeiro: o que está guardado é desta versão (ou tem nome imutável). O que falta vem da
 *  rede e fica guardado, se for mesmo o arquivo pedido. */
async function doCache(pedido, url) {
  // as telas do Anki pedem /_app/…, que o _redirects leva a /anki-web/_app/…: no precache, o nome é esse
  const outro = url.pathname.startsWith("/_app/") ? "/anki-web" + url.pathname : null;
  const c = await caches.open(VERSAO);
  const guardado = (await c.match(pedido, { ignoreSearch: true })) || (outro && (await c.match(outro)))
    || (await caches.match(pedido, { ignoreSearch: true }));
  if (guardado) return guardado;
  const r = await fetch(pedido);
  if (!guardavel(url.pathname, r)) {
    // HTML no lugar de um .js: o arquivo saiu do ar numa publicação. A importação falha logo, e a
    // página recarrega na versão nova (main.ts, vite:preloadError)
    return r.status === 200 ? new Response("arquivo de outra versão", { status: 404 }) : r;
  }
  // só respostas inteiras: o cache não guarda resposta parcial (206)
  const copia = r.clone();
  c.put(pedido, copia).catch(() => {});
  return r;
}

// O lembrete da noite (casca/cloudflare/lembrete): o push chega sem conteúdo, só nos dias que ainda
// não tiveram estudo, e o aviso leva o texto que a página guardou. O iPhone exige que todo push
// mostre um aviso.
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let titulo = "Ritfer";
    let corpo = "Hoje ainda não teve estudo. Uns cartões ou um exercício já fazem o dia contar.";
    try {
      const r = await (await caches.open(LEMBRETE)).match("/__lembrete/texto");
      if (r) { const j = await r.json(); titulo = j.titulo || titulo; corpo = j.corpo || corpo; }
    } catch { /* fica o texto padrão */ }
    await self.registration.showNotification(titulo, { body: corpo, icon: "/icone-256.png", tag: "ritfer-lembrete", data: { url: "/" } });
  })());
});
// o toque no aviso abre o app (ou traz para frente o que já está aberto)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abertas) if ("focus" in c) return c.focus();
    return self.clients.openWindow("/");
  })());
});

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
  // os MP3 soltos são da versão anterior aos pacotes; ficam no ar enquanto houver página aberta nela
  if (url.pathname.startsWith("/pacotes/") && url.pathname.endsWith(".mp3")) { e.respondWith(audio(e.request)); return; }
  // o resto do pacote quem guarda é a página: aqui ficaria em dobro
  if (url.pathname.startsWith("/pacotes/")) return;
  // as matérias prontas entram na coleção uma vez só: guardar o arquivo aqui seria à toa
  if (url.pathname.startsWith("/baralhos/")) return;
  if (e.request.mode === "navigate" && !/\.[a-z0-9]+$/i.test(url.pathname) && !url.pathname.startsWith("/anki-web/")) {
    e.respondWith(casca(e.request));
    return;
  }
  e.respondWith(doCache(e.request, url));
});
