// Ritfer: página do experimento 0.5.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Carrega o núcleo wasm, guarda a coleção no IndexedDB (IDBFS em /dados) e
// conversa com o núcleo por pedidos JSON. Mede o tempo de abertura e a memória.

"use strict";

const t0 = performance.now();
const COLECAO = "/dados/collection.anki2";
const logEl = document.getElementById("log");
function log(...partes) {
  const linha = `[${((performance.now() - t0) / 1000).toFixed(2)} s] ${partes.join(" ")}`;
  logEl.textContent += linha + "\n";
  logEl.scrollTop = logEl.scrollHeight;
  console.log(linha);
}

const medidas = { pagina_ms: 0, nucleo_pronto_ms: null, abrir_ms: null };
let M = null;          // módulo emscripten
let proximoId = 1;
const pendentes = new Map();
let atual = null;      // cartão na tela

// ------------------------------------------------------------ persistência

function persistir() {
  return new Promise((ok, falha) =>
    M.FS.syncfs(false, (erro) => (erro ? falha(erro) : ok())));
}

// ------------------------------------------------------------ pedidos

function pedido(obj) {
  return new Promise((ok) => {
    const id = proximoId++;
    pendentes.set(id, ok);
    const ptr = M.stringToNewUTF8(JSON.stringify(obj));
    M._ritfer_enviar(id, ptr);
    M._free(ptr);
  });
}

function buscarRespostas() {
  for (const [id, ok] of pendentes) {
    const ptr = M._ritfer_receber(id);
    if (ptr) {
      const texto = M.UTF8ToString(ptr);
      M._ritfer_liberar(ptr);
      pendentes.delete(id);
      ok(JSON.parse(texto));
    }
  }
}

// ------------------------------------------------------------ início

const wsScheme = location.protocol === "https:" ? "wss:" : "ws:";
const pronto = RitferNucleo({
  // todo socket do emscripten vai para o retransmissor na mesma origem
  websocket: { url: `${wsScheme}//${location.host}/__relay/`, subprotocol: "binary" },
  print: (t) => {
    log("núcleo:", t);
    if (t.includes("núcleo pronto")) medidas.nucleo_pronto_ms = Math.round(performance.now() - t0);
  },
  printErr: (t) => log("núcleo (erro):", t),
  preRun: [
    (mod) => {
      mod.FS.mkdir("/dados");
      mod.FS.mount(mod.IDBFS, {}, "/dados");
      mod.addRunDependency("ritfer-idb");
      mod.FS.syncfs(true, (erro) => {
        if (erro) log("erro ao ler o IndexedDB:", erro);
        mod.removeRunDependency("ritfer-idb");
      });
    },
  ],
}).then((mod) => {
  M = mod;
  setInterval(buscarRespostas, 5);
  medidas.pagina_ms = Math.round(performance.now() - t0);
  const tem = M.FS.analyzePath(COLECAO).exists;
  log(`módulo carregado em ${medidas.pagina_ms} ms; coleção no IndexedDB: ${tem ? "sim" : "não"}`);
  return M;
});

// service worker: o PWA abre sem internet depois de fechado
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(
    () => log("service worker registrado"),
    (e) => log("service worker falhou:", e));
}

// modo do app: na Tela de Início do iPhone, "standalone"
log("modo:", matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "PWA instalado" : "aba do navegador",
    "· isolamento de origem:", self.crossOriginIsolated ? "sim" : "NÃO");

// pede armazenamento persistente (o navegador pode recusar)
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then((sim) => log("armazenamento persistente:", sim ? "concedido" : "não concedido"));
}

// ------------------------------------------------------------ ações

async function importar() {
  await pronto;
  const r = await fetch("/teste/collection.anki2");
  if (!r.ok) return log("sem coleção de teste no servidor:", r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  for (const sufixo of ["", "-wal", "-shm"]) {
    if (M.FS.analyzePath(COLECAO + sufixo).exists) M.FS.unlink(COLECAO + sufixo);
  }
  M.FS.writeFile(COLECAO, bytes);
  await persistir();
  log(`coleção importada: ${(bytes.length / 2 ** 20).toFixed(1)} MB`);
}

async function abrir() {
  await pronto;
  const t = performance.now();
  const r = await pedido({ m: "abrir", caminho: COLECAO });
  medidas.abrir_ms = Math.round(performance.now() - t);
  log("abrir:", JSON.stringify(r));
  await mostrarProximo();
}

async function mostrarProximo() {
  const r = await pedido({ m: "fila" });
  if (r.erro) return log("fila:", r.erro);
  const c = r.contagens;
  document.getElementById("contagens").textContent =
    `novos ${c.novos} · aprendizado ${c.aprendizado} · revisão ${c.revisao}`;
  atual = r.card_id ? r : null;
  mostrarLado("frente");
}

function mostrarLado(lado) {
  const html = atual ? atual[lado] : "<p>Nada para estudar agora.</p>";
  const css = atual ? atual.css : "";
  document.getElementById("cartao").srcdoc =
    `<!DOCTYPE html><meta charset="utf-8"><style>${css}</style><div class="card">${html}</div>`;
}

async function responder(nota) {
  if (!atual) return;
  const r = await pedido({ m: "responder", card_id: atual.card_id, nota, agora_ms: Date.now(), tempo_ms: 5000 });
  if (r.erro) return log("responder:", r.erro);
  await persistir();
  respondidos++;
  log(`respondido ${atual.card_id} com ${nota} em ${r.ms} ms; total ${respondidos}`);
  await mostrarProximo();
}
let respondidos = 0;

async function sincronizar() {
  await pronto;
  let r = await pedido({ m: "entrar", usuario: "ritfer", senha: "teste-local",
                         endpoint: "http://127.0.0.1:27701/" });
  if (r.erro) return log("entrar:", r.erro);
  r = await pedido({ m: "sincronizar" });
  log("sincronizar:", JSON.stringify(r));
  await persistir();
}

function memoria() {
  return {
    heap_wasm_mb: M && M.HEAPU8 ? +(M.HEAPU8.length / 2 ** 20).toFixed(1) : null,
    js_heap_mb: performance.memory ? +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(1) : null,
  };
}

document.getElementById("importar").onclick = importar;
document.getElementById("abrir").onclick = abrir;
document.getElementById("sincronizar").onclick = sincronizar;
document.getElementById("verso").onclick = () => mostrarLado("verso");
for (const b of document.querySelectorAll("[data-nota]")) b.onclick = () => responder(+b.dataset.nota);
document.addEventListener("keydown", (e) => {
  if (e.key === " ") { e.preventDefault(); mostrarLado("verso"); }
  if ("1234".includes(e.key) && e.key.length === 1) responder(+e.key);
});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && M) persistir(); });

// para os testes automatizados e para as medidas
window.ritfer = { pronto, pedido, importar, abrir, responder, sincronizar, persistir, memoria, medidas,
                  get atual() { return atual; }, get respondidos() { return respondidos; } };
