// Ritfer: o núcleo em WebAssembly para o PWA (navegador e iPhone).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Carrega ritfer_wasm.js (o rslib + ritfer-core compilados para emscripten, ver
// experimentos/wasm), monta o IndexedDB em /dados e conversa pela fila do núcleo
// (ritfer_enviar / ritfer_receber). Depois de cada pedido que muda dados, grava
// o IndexedDB, sem a resposta esperar por isso (no iPhone o IndexedDB às vezes leva
// segundos); ao esconder o app, grava de novo. A coleção fica em /dados/colecao/collection.anki2.
//
// Três cuidados com os dados (auditoria r11, docs/auditoria-r11/01-nucleo-e-dados.md):
// - a foto gravada é de um momento só: a lista dos arquivos e a leitura deles acontecem na
//   mesma tarefa, depois da lista do IndexedDB (senão o banco SQLite e o WAL podiam sair de
//   momentos diferentes, e revisões sumiam);
// - gravação que falha não passa calada: tenta de novo com uma conexão nova e, se falhar outra
//   vez, avisa a interface (faixa "não está salvando");
// - se a leitura inicial falhar ou a coleção não abrir, o app não vira "app novo" (as
//   boas-vindas poderiam criar uma coleção vazia por cima) e nunca grava por cima do que há.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const RitferNucleo: (opcoes: object) => Promise<any>;

export const COLECAO = "/dados/colecao/collection.anki2";
const MIDIA = "/dados/colecao/collection.media";
const LEITURA_ANKI = /^(get|graphs|cardStats|i18n|compute|simulate|evaluate)/;
const SO_LEITURA = new Set([
  "estado", "baralhos", "fila", "historico", "resumo", "config_ler", "saude",
  "backups", "historico_sync", "estado_sync", "estado_midia", "notas_estudo", "marcas_ler", "fila_escuta", "relatorios",
]);

let M: any = null;
let proximoId = 1;
/** Com a leitura inicial falhando ou a coleção sem abrir, nada é gravado por cima do IndexedDB. */
let somenteLeitura = false;

export interface FalhaArmazenamento {
  tipo: "leitura" | "abrir" | "gravacao";
  /** sem espaço no aparelho (QuotaExceededError) */
  cota: boolean;
  detalhe: string;
}
let falha: FalhaArmazenamento | null = null;
const ouvintes = new Set<(f: FalhaArmazenamento | null) => void>();
function mudarFalha(f: FalhaArmazenamento | null) {
  falha = f;
  for (const o of ouvintes) o(f);
}
/** A interface acompanha aqui as falhas de leitura e de gravação do aparelho. */
export function acompanharArmazenamento(o: (f: FalhaArmazenamento | null) => void): () => void {
  ouvintes.add(o);
  o(falha);
  return () => { ouvintes.delete(o); };
}
const textoDoErro = (e: unknown) => (e instanceof Error || e instanceof DOMException ? `${e.name}: ${e.message}` : String(e));
const ehCota = (e: unknown) => /quota/i.test(textoDoErro(e));

/** O syncfs do IDBFS com a ordem trocada: primeiro a lista do IndexedDB (assíncrona), depois a
 *  lista dos arquivos e a cópia deles na mesma tarefa. Enquanto essa tarefa roda, o núcleo não
 *  mexe em arquivo nenhum (as chamadas de arquivo da pthread passam por esta thread), então a
 *  foto é de um instante só, como depois de uma queda de energia, que o SQLite aguenta. */
function syncfsDeUmMomento(mod: any) {
  const I = mod.IDBFS;
  I.syncfs = (mount: any, populate: boolean, cb: (e: unknown) => void) => {
    I.getRemoteSet(mount, (e: unknown, remoto: any) => {
      if (e) return cb(e);
      I.getLocalSet(mount, (e2: unknown, local: any) => {
        if (e2) return cb(e2);
        I.reconcile(populate ? remoto : local, populate ? local : remoto, cb);
      });
    });
  };
}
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
    let erroLeitura: unknown = null;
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
          syncfsDeUmMomento(mod);
          mod.FS.mkdir("/dados");
          mod.FS.mount(mod.IDBFS, {}, "/dados");
          mod.addRunDependency("ritfer-idb");
          mod.FS.syncfs(true, (e: unknown) => {
            if (e) erroLeitura = e;
            mod.removeRunDependency("ritfer-idb");
          });
        },
      ],
    });
    setInterval(buscar, 4);
    if (erroLeitura) {
      // o sistema de arquivos pode ter subido vazio ou pela metade: gravar agora apagaria o que
      // está no IndexedDB, e as boas-vindas criariam uma coleção vazia por cima
      somenteLeitura = true;
      mudarFalha({ tipo: "leitura", cota: false, detalhe: textoDoErro(erroLeitura) });
      throw new Error(`Não deu para ler os dados deste aparelho (${textoDoErro(erroLeitura)}).`);
    }
    if (!M.FS.analyzePath("/dados/colecao").exists) M.FS.mkdir("/dados/colecao");
    if (M.FS.analyzePath(COLECAO).exists) {
      // direto na fila: pedirWasm esperaria por esta mesma inicialização (deadlock)
      const r = JSON.parse(await enviar(JSON.stringify({ m: "abrir", caminho: COLECAO }))) as { erro?: string };
      if (r.erro) {
        somenteLeitura = true;
        mudarFalha({ tipo: "abrir", cota: false, detalhe: r.erro });
        throw new Error(`A coleção deste aparelho não abriu (${r.erro}).`);
      }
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
  // das telas do Anki, só as consultas não gravam; o resto (opções do baralho, preferências
  // dos gráficos e o que vier) grava, e o que não for conhecido grava por garantia
  const leitura = SO_LEITURA.has(p.m) || (p.m === "tela_anki" && LEITURA_ANKI.test(p.metodo ?? ""));
  if (!leitura) void persistir();
  return texto;
}

// Uma gravação por vez: o emscripten não aceita duas syncfs ao mesmo tempo. Quem pede
// durante uma gravação ganha outra logo depois, que leva o que mudou nesse meio-tempo.
let gravando: Promise<boolean> | null = null;
let deNovo: Promise<boolean> | null = null;

function syncfsUmaVez(): Promise<void> {
  return new Promise<void>((ok, erro) => {
    // uma transação que nunca termina não pode prender as gravações seguintes para sempre
    const t = setTimeout(() => erro(new Error("a gravação passou de 20 s")), 20_000);
    M.FS.syncfs(false, (e: unknown) => { clearTimeout(t); if (e) erro(e); else ok(); });
  });
}

async function gravarDeVerdade(): Promise<void> {
  try {
    await syncfsUmaVez();
  } catch (e) {
    if (ehCota(e)) throw e;
    // o Safari às vezes derruba a conexão do IndexedDB quando o app volta do segundo plano, e o
    // IDBFS guarda a conexão morta para sempre: fecha, esquece e tenta uma vez com uma nova
    try { M.IDBFS.dbs["/dados"]?.close(); } catch { /* já estava fechada */ }
    delete M.IDBFS.dbs["/dados"];
    await syncfsUmaVez();
  }
}

/** Grava o sistema de arquivos da página no IndexedDB. Resolve com true quando o que mudou até
 *  agora está gravado, e com false quando não deu (a falha fica em acompanharArmazenamento). */
export function persistir(): Promise<boolean> {
  if (!M || somenteLeitura) return Promise.resolve(false);
  if (!gravando) {
    gravando = gravarDeVerdade()
      .then(() => { if (falha?.tipo === "gravacao") mudarFalha(null); return true; })
      .catch((e) => {
        console.warn("ritfer: a gravação no aparelho falhou", e);
        mudarFalha({ tipo: "gravacao", cota: ehCota(e), detalhe: textoDoErro(e) });
        return false;
      })
      .finally(() => { gravando = null; });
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
