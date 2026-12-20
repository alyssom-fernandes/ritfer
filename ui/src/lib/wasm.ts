// Ritfer: o núcleo em WebAssembly para o PWA (navegador e iPhone).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Carrega o núcleo (o rslib + ritfer-core compilados para emscripten, ver experimentos/wasm), monta
// o IndexedDB em /dados e conversa pela fila do núcleo (ritfer_enviar / ritfer_receber). Depois de
// cada pedido que muda dados, grava o IndexedDB, sem a resposta esperar por isso (no iPhone o
// IndexedDB às vezes leva segundos); ao esconder o app ou fechá-lo, grava de novo. A coleção fica
// em /dados/colecao/collection.anki2.
//
// Os arquivos do núcleo têm o resumo do conteúdo no nome (ritfer_wasm.<resumo>.js/.wasm, gravados
// por tools/publicar-pwa.mjs, que escreve o nome no index.html). Assim a interface de uma versão
// nunca roda com o núcleo de outra, e o service worker pode servi-los do cache sem perguntar à rede.
//
// Três cuidados com os dados (auditoria r11, docs/auditoria-r11/01-nucleo-e-dados.md):
// - a foto gravada é de um momento só: a lista dos arquivos e a leitura deles acontecem na
//   mesma tarefa, depois da lista do IndexedDB (senão o banco SQLite e o WAL podiam sair de
//   momentos diferentes, e revisões sumiam);
// - gravação que falha não passa calada: tenta de novo com uma conexão nova e, se falhar outra
//   vez, avisa a interface (faixa "não está salvando");
// - se a leitura inicial falhar ou a coleção não abrir, o app não vira "app novo" (as
//   boas-vindas poderiam criar uma coleção vazia por cima) e nunca grava por cima do que há.
//   Com a coleção sem abrir, o núcleo continua atendendo: a tela de falha lista os backups e
//   restaura um; só depois de uma restauração que dá certo o app volta a gravar.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const RitferNucleo: (opcoes: object) => Promise<any>;

export const COLECAO = "/dados/colecao/collection.anki2";
const MIDIA = "/dados/colecao/collection.media";
const LEITURA_ANKI = /^(get|graphs|cardStats|i18n|compute|simulate|evaluate)/;
// Pedidos que não mudam a coleção: depois deles não há o que gravar (cada gravação percorre todos
// os arquivos e todas as chaves do IndexedDB). O `buscar` regrava as colunas da busca na
// configuração, sempre com o mesmo valor: se isso ficar só na memória, nada se perde.
const SO_LEITURA = new Set([
  "estado", "baralhos", "fila", "historico", "resumo", "config_ler", "saude",
  "backups", "historico_sync", "estado_sync", "estado_midia", "notas_estudo", "marcas_ler", "fila_escuta", "relatorios",
  "buscar", "comparar", "nota_ler", "calibracao", "tts_tipos", "tts_candidatos",
]);

let M: any = null;
let proximoId = 1;
/** Com a leitura inicial falhando, a coleção sem abrir ou o núcleo parado, nada é gravado por cima do IndexedDB. */
let somenteLeitura = false;
/** O núcleo abortou (pânico no Rust ou memória esgotada): nenhum pedido volta mais. */
let parado = false;

export interface FalhaArmazenamento {
  /** "parado": o núcleo abortou e o app precisa recarregar */
  tipo: "leitura" | "abrir" | "gravacao" | "parado";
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
const pendentes = new Map<number, { ok: (texto: string) => void; erro: (e: Error) => void }>();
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

/** O núcleo parou (abort do emscripten): as promessas pendentes nunca voltariam e a interface
 *  ficaria em "Preparando…" para sempre. Rejeita todas e não grava mais nada (o estado dos
 *  arquivos pode ser o do meio de uma escrita; o que já foi gravado fica como está). */
function pararNucleo(motivo: unknown) {
  if (parado) return;
  parado = true;
  somenteLeitura = true;
  clearInterval(busca);
  busca = undefined;
  const erro = new Error("O núcleo do app parou. Recarregue o app.");
  for (const p of pendentes.values()) p.erro(erro);
  pendentes.clear();
  mudarFalha({ tipo: "parado", cota: false, detalhe: textoDoErro(motivo) });
}

/** Apaga os temporários que uma importação ou exportação interrompida (o app morto no meio)
 *  deixou em /dados: não terminam em .colpkg, então nem aparecem na lista nem entram na poda, e
 *  iam para a memória a cada abertura. A pasta de mídia fica de fora (nela, só arquivos do usuário). */
function limparTemporarios(): number {
  const FS = M.FS;
  let apagados = 0;
  const andar = (pasta: string) => {
    let nomes: string[];
    try { nomes = FS.readdir(pasta); } catch { return; }
    for (const n of nomes) {
      if (n === "." || n === "..") continue;
      const caminho = `${pasta}/${n}`;
      let st: any;
      try { st = FS.stat(caminho); } catch { continue; }
      if (FS.isDir(st.mode)) { if (caminho !== MIDIA) andar(caminho); continue; }
      if (n.startsWith(".tmp") || caminho === "/dados/importar.colpkg") {
        try { FS.unlink(caminho); apagados++; } catch { /* fica para a próxima */ }
      }
    }
  };
  andar("/dados");
  return apagados;
}

/** O nome dos arquivos do núcleo desta versão, que tools/publicar-pwa.mjs grava no index.html.
 *  Sem ele (o servidor local de casca/pwa), vale o nome fixo. */
function baseDoNucleo(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="ritfer-nucleo"]')?.content;
  return meta && /^\/ritfer_wasm\.[\w-]+$/.test(meta) ? meta : "/ritfer_wasm";
}

export function iniciarWasm(): Promise<void> {
  pronto ??= (async () => {
    let erroLeitura: unknown = null;
    const base = baseDoNucleo();
    const script = new URL(`${base}.js`, location.href).href;
    await carregarScript(script);
    const ws = location.protocol === "https:" ? "wss:" : "ws:";
    M = await RitferNucleo({
      // todo socket do emscripten (a sincronização) vai ao retransmissor da mesma origem
      // publicado: o retransmissor no Cloudflare Worker (só para o AnkiWeb); no PC, o da mesma origem
      websocket: { url: import.meta.env.VITE_RITFER_RELAY || `${ws}//${location.host}/__relay/`, subprotocol: "binary" },
      // o .js do emscripten procura "ritfer_wasm.wasm", e as pthreads carregam o próprio .js:
      // os dois pelo nome desta versão
      locateFile: (arquivo: string) => (arquivo.endsWith(".wasm") ? `${base}.wasm` : `/${arquivo}`),
      mainScriptUrlOrBlob: script,
      // pânico no Rust (panic=abort) ou memória esgotada, em qualquer thread
      onAbort: (motivo: unknown) => pararNucleo(motivo),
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
        // o núcleo segue no ar (a tela de falha usa os backups), mas nada se grava até uma
        // restauração dar certo
        somenteLeitura = true;
        mudarFalha({ tipo: "abrir", cota: false, detalhe: r.erro });
        return;
      }
    }
    if (limparTemporarios() > 0) void persistir();
    navigator.storage?.persist?.();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void persistir();
    });
    // o iPhone pode matar o app sem passar pelo "hidden" (arrastar para cima no seletor de apps)
    addEventListener("pagehide", () => void persistir());
  })();
  return pronto;
}

// A resposta de um pedido é buscada a cada 4 ms só enquanto há pedido esperando: com a fila
// vazia, o app parado não acorda a thread principal (bateria do iPhone).
let busca: ReturnType<typeof setInterval> | undefined;

function buscar() {
  try {
    for (const [id, p] of pendentes) {
      const ptr = M._ritfer_receber(id);
      if (ptr) {
        const texto = M.UTF8ToString(ptr);
        M._ritfer_liberar(ptr);
        pendentes.delete(id);
        p.ok(texto);
      }
    }
  } catch (e) {
    // depois de um abort, chamar o wasm lança
    pararNucleo(e);
    return;
  }
  if (!pendentes.size) { clearInterval(busca); busca = undefined; }
}

function enviar(json: string): Promise<string> {
  if (parado) return Promise.reject(new Error("O núcleo do app parou. Recarregue o app."));
  return new Promise<string>((ok, erro) => {
    const id = proximoId++;
    pendentes.set(id, { ok, erro });
    try {
      const ptr = M.stringToNewUTF8(json);
      M._ritfer_enviar(id, ptr);
      M._free(ptr);
    } catch (e) {
      pararNucleo(e);
      return;
    }
    busca ??= setInterval(buscar, 4);
  });
}

export async function pedirWasm(json: string): Promise<string> {
  await iniciarWasm();
  const texto = await enviar(json);
  const p = JSON.parse(json) as { m: string; metodo?: string };
  // das telas do Anki, só as consultas não gravam; o resto (opções do baralho, preferências
  // dos gráficos e o que vier) grava, e o que não for conhecido grava por garantia
  let leitura = SO_LEITURA.has(p.m) || (p.m === "tela_anki" && LEITURA_ANKI.test(p.metodo ?? ""));
  if (p.m === "liberar_irmaos" || p.m === "backup_restaurar") {
    const r = JSON.parse(texto) as { erro?: string; liberados?: number; completas?: number; aberta?: boolean };
    // roda a cada abertura do Hoje e quase sempre não muda nada
    if (p.m === "liberar_irmaos" && !r.erro && !r.liberados && !r.completas) leitura = true;
    // a tela de falha restaurou um backup e o núcleo abriu a coleção restaurada (a que não abria
    // ficou guardada de lado): daqui em diante o app volta a gravar
    if (p.m === "backup_restaurar" && !r.erro && r.aberta !== false && falha?.tipo === "abrir") {
      somenteLeitura = false;
      mudarFalha(null);
    }
  }
  if (!leitura) {
    escritas++;
    avisarGravacao();
    void persistir();
  }
  return texto;
}

// Uma gravação por vez: o emscripten não aceita duas syncfs ao mesmo tempo. Quem pede
// durante uma gravação ganha outra logo depois, que leva o que mudou nesse meio-tempo.
let gravando: Promise<boolean> | null = null;
let deNovo: Promise<boolean> | null = null;

// O que já mudou na memória e ainda não está no IndexedDB: cada resposta de um pedido que muda
// dados conta uma escrita; uma gravação cobre as escritas que já tinham voltado quando ela começou.
let escritas = 0;
let gravadasAte = 0;
let avisouPendente = false;
const ouvintesGravacao = new Set<(pendente: boolean) => void>();
function avisarGravacao() {
  const pendente = gravadasAte < escritas;
  if (pendente === avisouPendente) return;
  avisouPendente = pendente;
  for (const o of ouvintesGravacao) o(pendente);
}
/** Acompanha se há resposta ainda não gravada no aparelho ("Salvando…" → "Salvo"). Para esperar
 *  a gravação (por exemplo, antes de liberar o "Voltar" no fim da sessão), use `persistir()`. */
export function acompanharGravacao(o: (pendente: boolean) => void): () => void {
  ouvintesGravacao.add(o);
  o(avisouPendente);
  return () => { ouvintesGravacao.delete(o); };
}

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
    const ate = escritas;
    gravando = gravarDeVerdade()
      .then(() => {
        gravadasAte = Math.max(gravadasAte, ate);
        avisarGravacao();
        if (falha?.tipo === "gravacao") mudarFalha(null);
        return true;
      })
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

/** Importa um .colpkg escolhido pelo usuário (um File do navegador). O arquivo vai para /tmp,
 *  fora do IndexedDB: uma gravação no meio da importação não leva para o aparelho 400 MB de
 *  temporário, que ficariam lá se o app morresse antes do fim. */
export async function importarArquivo(arquivo: File): Promise<string> {
  await iniciarWasm();
  const temp = "/tmp/importar.colpkg";
  // os bytes do navegador são copiados para o sistema de arquivos e soltos logo
  M.FS.writeFile(temp, new Uint8Array(await arquivo.arrayBuffer()));
  try {
    return await pedirWasm(JSON.stringify({ m: "importar", origem: temp, destino: COLECAO }));
  } finally {
    try { M.FS.unlink(temp); } catch { /* o núcleo já apagou */ }
    await persistir();
  }
}

/** Os bytes de um backup da pasta de dados do PWA (o núcleo grava em /dados/app/backups). */
export function lerBackupWasm(nome: string): Uint8Array {
  if (!M || !/^[\w.-]+\.colpkg$/.test(nome)) throw new Error("backup inválido");
  return M.FS.readFile(`/dados/app/backups/${nome}`);
}

/** Lê e apaga um arquivo que o núcleo deixou em /tmp (as exportações para o Anki), para
 *  entregar ao usuário. /tmp fica fora do IndexedDB: nada disso ocupa espaço nem memória depois. */
export function tirarTemporarioWasm(caminho: string): Uint8Array {
  if (!M || !/^\/tmp\/[\w.-]+$/.test(caminho)) throw new Error("arquivo temporário inválido");
  const dados: Uint8Array = M.FS.readFile(caminho);
  try { M.FS.unlink(caminho); } catch { /* já não existe */ }
  return dados;
}

// As URLs blob: da mídia ficam num cache com limite: cada uma é uma segunda cópia do arquivo na
// memória (a primeira está no sistema de arquivos). As mais antigas são liberadas, e um arquivo
// trocado com o mesmo nome (sincronização, importação) ganha uma URL nova.
interface Midia { url: string; mtime: number; bytes: number; usada: number }
const midias = new Map<string, Midia>();
let bytesMidia = 0;
const TETO_MIDIA = 64 * 1024 * 1024;
const MAX_MIDIAS = 200;

/** Um nome de arquivo só, sem pasta: o cartão vem de baralhos de terceiros, e "../app/…" leria
 *  os arquivos do app (a chave da sincronização) ou copiaria a coleção inteira para a memória. */
const nomeDeMidiaValido = (nome: string) => !!nome && nome !== "." && nome !== ".." && !/[/\\\0]/.test(nome);

/** O tipo pela extensão: um blob sem tipo não vale como folha de estilo (o @import do modelo) e
 *  pode não valer como fonte; imagem e som o navegador reconhece pelo conteúdo. */
const TIPOS: Record<string, string> = {
  css: "text/css", ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  svg: "image/svg+xml", avif: "image/avif", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg",
  oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", mp4: "video/mp4",
  webm: "video/webm", mov: "video/quicktime",
};
const tipoDe = (nome: string) => TIPOS[nome.slice(nome.lastIndexOf(".") + 1).toLowerCase()] ?? "";

/** Endereço blob: de um arquivo de mídia guardado no sistema de arquivos da página. */
export function urlMidiaWasm(nome: string): string {
  if (!M || !nomeDeMidiaValido(nome)) return "";
  const caminho = `${MIDIA}/${nome}`;
  let st: any;
  try { st = M.FS.stat(caminho); } catch { return ""; }
  const mtime = Number(st.mtime);
  const agora = Date.now();
  const velha = midias.get(nome);
  if (velha) {
    midias.delete(nome);
    if (velha.mtime === mtime && velha.bytes === st.size) {
      velha.usada = agora;
      midias.set(nome, velha); // vai para o fim: a mais recente
      return velha.url;
    }
    URL.revokeObjectURL(velha.url);
    bytesMidia -= velha.bytes;
  }
  let url: string;
  try {
    const dados: Uint8Array = M.FS.readFile(caminho);
    url = URL.createObjectURL(new Blob([dados.slice()], { type: tipoDe(nome) }));
  } catch {
    return "";
  }
  midias.set(nome, { url, mtime, bytes: st.size, usada: agora });
  bytesMidia += st.size;
  // libera as mais antigas; as usadas nos últimos segundos ficam (o cartão na tela ainda carrega)
  for (const [n, m] of midias) {
    if (bytesMidia <= TETO_MIDIA && midias.size <= MAX_MIDIAS) break;
    if (agora - m.usada < 5000) continue;
    URL.revokeObjectURL(m.url);
    midias.delete(n);
    bytesMidia -= m.bytes;
  }
  return url;
}

// ---------------------------------------------------------------- tela de falha: os dados brutos

interface ArquivoBruto { caminho: string; dados: Uint8Array }

/** Lê os arquivos direto do IndexedDB "/dados", sem o IDBFS (que é justamente o que pode ter
 *  falhado). Cada chave é o caminho; o valor do IDBFS é { timestamp, mode, contents }. */
function lerIndexedDB(): Promise<ArquivoBruto[]> {
  return new Promise((ok, erro) => {
    const q = indexedDB.open("/dados");
    // não havia banco: nada a baixar (e não fica um banco vazio criado por esta leitura)
    q.onupgradeneeded = () => q.transaction?.abort();
    q.onerror = () => erro(q.error ?? new Error("o IndexedDB não abriu"));
    q.onsuccess = () => {
      const db = q.result;
      if (!db.objectStoreNames.contains("FILE_DATA")) { db.close(); ok([]); return; }
      const lista: ArquivoBruto[] = [];
      const t = db.transaction("FILE_DATA", "readonly");
      const cursor = t.objectStore("FILE_DATA").openCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c) return;
        const v = c.value as { contents?: ArrayLike<number> } | undefined;
        if (v?.contents) lista.push({ caminho: String(c.key), dados: v.contents instanceof Uint8Array ? v.contents : new Uint8Array(v.contents) });
        c.continue();
      };
      t.oncomplete = () => { db.close(); ok(lista); };
      t.onerror = () => { db.close(); erro(t.error ?? new Error("a leitura do IndexedDB falhou")); };
    };
  });
}

/** Os arquivos como estão na memória da página (quando o IndexedDB não deixa ler). */
function lerMemoria(): ArquivoBruto[] {
  const FS = M.FS;
  const lista: ArquivoBruto[] = [];
  const andar = (pasta: string) => {
    for (const n of FS.readdir(pasta) as string[]) {
      if (n === "." || n === "..") continue;
      const caminho = `${pasta}/${n}`;
      if (FS.isDir(FS.stat(caminho).mode)) andar(caminho);
      else lista.push({ caminho, dados: FS.readFile(caminho) });
    }
  };
  andar("/dados");
  return lista;
}

let tabelaCrc: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  if (!tabelaCrc) {
    tabelaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabelaCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tabelaCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Um .zip sem compressão (o SQLite e a mídia já são densos), que abre no iPhone, no Windows e
 *  em qualquer lugar. Sem zip64: até 65.535 arquivos e 4 GB, muito acima de uma coleção. */
function montarZip(arquivos: ArquivoBruto[]): Blob {
  const cod = new TextEncoder();
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const partes: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const a of arquivos) {
    const nome = cod.encode(a.caminho.replace(/^\/+/, ""));
    const crc = crc32(a.dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // sem compressão
    local.setUint16(10, hora, true);
    local.setUint16(12, dia, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, a.dados.length, true);
    local.setUint32(22, a.dados.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(local.buffer, nome as BlobPart, a.dados as BlobPart);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, dia, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, a.dados.length, true);
    c.setUint32(24, a.dados.length, true);
    c.setUint16(28, nome.length, true);
    c.setUint32(42, pos, true);
    const entrada = new Uint8Array(46 + nome.length);
    entrada.set(new Uint8Array(c.buffer));
    entrada.set(nome, 46);
    central.push(entrada);
    pos += 30 + nome.length + a.dados.length;
  }
  const tamCentral = central.reduce((s, e) => s + e.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, central.length, true);
  fim.setUint16(10, central.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, pos, true);
  return new Blob([...partes, ...(central as BlobPart[]), fim.buffer], { type: "application/zip" });
}

/** Todos os arquivos deste aparelho (coleção, WAL, mídia, backups, ajustes) num .zip, para a tela
 *  de falha: lê direto do IndexedDB, mesmo quando a leitura do app falhou; se nem isso der, usa o
 *  que estiver na memória da página. */
export async function prepararDadosBrutos(): Promise<File> {
  let arquivos: ArquivoBruto[];
  try {
    arquivos = await lerIndexedDB();
  } catch (e) {
    if (!M) throw e;
    arquivos = lerMemoria();
  }
  if (!arquivos.length) throw new Error("Não há dados guardados neste aparelho.");
  const data = new Date().toISOString().slice(0, 10);
  return new File([montarZip(arquivos)], `ritfer-dados-${data}.zip`, { type: "application/zip" });
}

// ---------------------------------------------------------------- versão nova do app

let registro: ServiceWorkerRegistration | null = null;
let versaoNova = false;
let aplicando = false;
const ouvintesVersao = new Set<(nova: boolean) => void>();
function marcarVersaoNova() {
  if (versaoNova) return;
  versaoNova = true;
  for (const o of ouvintesVersao) o(true);
}
/** Avisa quando uma versão nova do app já está baixada e pronta para entrar. */
export function acompanharVersaoNova(o: (nova: boolean) => void): () => void {
  ouvintesVersao.add(o);
  o(versaoNova);
  return () => { ouvintesVersao.delete(o); };
}

/** Registra o service worker e procura versão nova ao voltar ao app: no iPhone, tocar no ícone
 *  quase sempre retoma a página suspensa, sem navegação, e a versão nova só apareceria quando o
 *  sistema matasse o app. A versão nova baixa em segundo plano e espera; a interface oferece
 *  "Atualizar" (interface e núcleo trocam juntos, nunca um sem o outro). */
export async function registrarServiceWorker(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  try { registro = await sw.register("/sw.js"); } catch { return; }
  const reg = registro;
  // uma versão instalada enquanto outra controla a página é uma atualização (na primeira
  // instalação não há controlador, e nada a avisar)
  const vigiar = (w: ServiceWorker | null) => {
    if (!w) return;
    const ver = () => { if (w.state === "installed" && sw.controller) marcarVersaoNova(); };
    w.addEventListener("statechange", ver);
    ver();
  };
  if (reg.waiting && sw.controller) marcarVersaoNova();
  vigiar(reg.installing);
  reg.addEventListener("updatefound", () => vigiar(reg.installing));
  let procurouEm = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - procurouEm < 60_000) return;
    procurouEm = Date.now();
    reg.update().catch(() => { /* sem rede: na próxima volta */ });
  });
  sw.addEventListener("controllerchange", () => { if (aplicando) location.reload(); });
}

/** Põe a versão nova no lugar: grava o que falta, ativa o service worker novo e recarrega. */
export async function aplicarVersaoNova(): Promise<void> {
  if (aplicando) return;
  const w = registro?.waiting;
  await persistir();
  if (!w) { location.reload(); return; }
  aplicando = true;
  w.postMessage({ tipo: "ativar" });
}

let recarregando = false;
/** Um pedaço da interface (Praticar, Trilha) não carregou: a versão dele saiu do ar numa
 *  publicação. Recarrega uma vez para pegar a versão nova; devolve false se já recarregou há
 *  pouco por isso (aí o problema é outro, e a tela mostra o erro). */
export function recarregarParaAtualizar(): boolean {
  if (recarregando) return true;
  const CHAVE = "ritfer:recarregou-para-atualizar";
  try {
    if (Date.now() - Number(sessionStorage.getItem(CHAVE) || 0) < 20_000) return false;
    sessionStorage.setItem(CHAVE, String(Date.now()));
  } catch { /* sem sessionStorage: recarrega mesmo assim */ }
  recarregando = true;
  // com uma versão nova já baixada, é ela que entra; senão, a mesma versão, pela rede de novo
  if (registro?.waiting) void aplicarVersaoNova();
  else void persistir().finally(() => location.reload());
  return true;
}
