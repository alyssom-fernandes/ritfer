// Ritfer: o núcleo em WebAssembly para o PWA (navegador e iPhone).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Carrega ritfer_wasm.js (o rslib + ritfer-core compilados para emscripten, ver
// experimentos/wasm), monta o IndexedDB em /dados e conversa pela fila do núcleo
// (ritfer_enviar / ritfer_receber). Depois de cada pedido que muda dados, grava
// o IndexedDB, sem a resposta esperar por isso (no iPhone o IndexedDB às vezes leva
// segundos); ao esconder o app, grava de novo. A coleção fica em /dados/colecao/collection.anki2.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const RitferNucleo: (opcoes: object) => Promise<any>;

export const COLECAO = "/dados/colecao/collection.anki2";
const MIDIA = "/dados/colecao/collection.media";
const SO_LEITURA = new Set([
  "estado", "baralhos", "fila", "historico", "resumo", "config_ler", "saude",
  "backups", "historico_sync", "estado_sync", "estado_midia", "notas_estudo", "marcas_ler", "fila_escuta", "relatorios",
]);

let M: any = null;
let proximoId = 1;
const pendentes = new Map<number, (texto: string) => void>();
let pronto: Promise<void> | null = null;

function carregarScript(src: string): Promise<void> {
  return new Promise((ok, falha) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => ok();
    s.onerror = () => falha(new Error(`não carregou ${src}`));
    document.head.append(s);
  });
}

// As telas do próprio Anki (os gráficos) chamam POST /_anki/<método>. No PWA não há servidor:
// o service worker (public/sw.js) manda o pedido para esta página, que tem o núcleo, e
// devolve a resposta pela porta da mensagem. Os bytes protobuf vão em base64.
if (import.meta.env.VITE_RITFER_MODO === "pwa" && typeof navigator !== "undefined") {
  navigator.serviceWorker?.addEventListener("message", async (e: MessageEvent) => {
    const d = e.data as { tipo?: string; metodo?: string; dados?: string } | null;
    const porta = e.ports[0];
    if (!d || d.tipo !== "tela_anki" || !porta) return;
    try {
      const r = JSON.parse(await pedirWasm(JSON.stringify({ m: "tela_anki", metodo: d.metodo, dados: d.dados })));
      porta.postMessage(r.erro ? { erro: String(r.erro) } : { dados: r.dados });
    } catch (erro) {
      porta.postMessage({ erro: String(erro) });
    }
  });
}

export function iniciarWasm(): Promise<void> {
  pronto ??= (async () => {
    await carregarScript("/ritfer_wasm.js");
    const ws = location.protocol === "https:" ? "wss:" : "ws:";
    M = await RitferNucleo({
      // todo socket do emscripten (a sincronização) vai ao retransmissor da mesma origem
      // publicado: o retransmissor no Cloudflare Worker (só para o AnkiWeb); no PC, o da mesma origem
      websocket: { url: import.meta.env.VITE_RITFER_RELAY || `${ws}//${location.host}/__relay/`, subprotocol: "binary" },
      print: (t: string) => console.log("ritfer:", t),
      printErr: (t: string) => console.warn("ritfer:", t),
      preRun: [
        (mod: any) => {
          mod.FS.mkdir("/dados");
          mod.FS.mount(mod.IDBFS, {}, "/dados");
          mod.addRunDependency("ritfer-idb");
          mod.FS.syncfs(true, () => mod.removeRunDependency("ritfer-idb"));
        },
      ],
    });
    setInterval(buscar, 4);
    if (!M.FS.analyzePath("/dados/colecao").exists) M.FS.mkdir("/dados/colecao");
    if (M.FS.analyzePath(COLECAO).exists) {
      // direto na fila: pedirWasm esperaria por esta mesma inicialização (deadlock)
      await enviar(JSON.stringify({ m: "abrir", caminho: COLECAO }));
    }
    navigator.storage?.persist?.();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") persistir();
    });
  })();
  return pronto;
}

function buscar() {
  for (const [id, ok] of pendentes) {
    const ptr = M._ritfer_receber(id);
    if (ptr) {
      const texto = M.UTF8ToString(ptr);
      M._ritfer_liberar(ptr);
      pendentes.delete(id);
      ok(texto);
    }
  }
}

function enviar(json: string): Promise<string> {
  return new Promise<string>((ok) => {
    const id = proximoId++;
    pendentes.set(id, ok);
    const ptr = M.stringToNewUTF8(json);
    M._ritfer_enviar(id, ptr);
    M._free(ptr);
  });
}

export async function pedirWasm(json: string): Promise<string> {
  await iniciarWasm();
  const texto = await enviar(json);
  const p = JSON.parse(json) as { m: string; metodo?: string };
  // das telas do Anki, só as preferências dos gráficos gravam na coleção
  const leitura = SO_LEITURA.has(p.m) || (p.m === "tela_anki" && p.metodo !== "setGraphPreferences");
  if (!leitura) void persistir();
  return texto;
}

// Uma gravação por vez: o emscripten não aceita duas syncfs ao mesmo tempo. Quem pede
// durante uma gravação ganha outra logo depois, que leva o que mudou nesse meio-tempo.
let gravando: Promise<void> | null = null;
let deNovo: Promise<void> | null = null;

/** Grava o sistema de arquivos da página no IndexedDB. Resolve quando o que mudou até agora está gravado. */
export function persistir(): Promise<void> {
  if (!M) return Promise.resolve();
  if (!gravando) {
    gravando = new Promise<void>((ok) => M.FS.syncfs(false, () => ok())).finally(() => { gravando = null; });
    return gravando;
  }
  deNovo ??= gravando.then(() => { deNovo = null; return persistir(); });
  return deNovo;
}

/** Importa um .colpkg escolhido pelo usuário (um File do navegador). */
export async function importarArquivo(arquivo: File): Promise<string> {
  await iniciarWasm();
  const temp = "/dados/importar.colpkg";
  M.FS.writeFile(temp, new Uint8Array(await arquivo.arrayBuffer()));
  try {
    return await pedirWasm(JSON.stringify({ m: "importar", origem: temp, destino: COLECAO }));
  } finally {
    M.FS.unlink(temp);
    await persistir();
  }
}

/** Os bytes de um backup da pasta de dados do PWA (o núcleo grava em /dados/app/backups). */
export function lerBackupWasm(nome: string): Uint8Array {
  if (!M || !/^[\w.-]+\.colpkg$/.test(nome)) throw new Error("backup inválido");
  return M.FS.readFile(`/dados/app/backups/${nome}`);
}

const urls = new Map<string, string>();

/** Endereço blob: de um arquivo de mídia guardado no sistema de arquivos da página. */
export function urlMidiaWasm(nome: string): string {
  const pronto = urls.get(nome);
  if (pronto) return pronto;
  try {
    const dados: Uint8Array = M.FS.readFile(`${MIDIA}/${nome}`);
    const url = URL.createObjectURL(new Blob([dados.slice()]));
    urls.set(nome, url);
    return url;
  } catch {
    return "";
  }
}
