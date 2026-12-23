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
//
// Os backups não ficam em /dados (que vai inteiro para a memória a cada abertura): ver o bloco
// "backups fora da memória", mais abaixo.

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
  "buscar", "comparar", "nota_ler", "calibracao", "tts_tipos", "tts_candidatos", "guardadas",
  // partes de importação vão para /tmp, fora do IndexedDB; metadados e opções só leem
  "importar_parte", "importar_descartar", "csv_metadados", "novo_cartao_opcoes", "opcoes_ler",
  // onda 2, C1: consultas, e exportações, que vão para /tmp
  "desfazer_estado", "linhas", "cartao_info", "nota_repetida", "csv_preparar", "exportar", "exportado_ler", "exportado_apagar",
  "verificar_midia", "cartoes_vazios", "tipo_ler", "tipo_previa", "tipo_troca_ler", "backup_pratica_ler",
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
  /** o que não está sendo salvo: a coleção (sem o campo) ou a prática de língua */
  origem?: "pratica";
}
let falha: FalhaArmazenamento | null = null;
const ouvintes = new Set<(f: FalhaArmazenamento | null) => void>();
function mudarFalha(f: FalhaArmazenamento | null) {
  falha = f;
  for (const o of ouvintes) o(falha ?? falhaPratica);
}
/** A interface acompanha aqui as falhas de leitura e de gravação do aparelho. */
export function acompanharArmazenamento(o: (f: FalhaArmazenamento | null) => void): () => void {
  ouvintes.add(o);
  o(falha ?? falhaPratica);
  return () => { ouvintes.delete(o); };
}
// A prática de língua tem banco próprio (pratica/armazem.ts), nos três jeitos de rodar. Quando ela
// não grava, a faixa é a mesma, "Tentar salvar" (`persistir`) tenta as duas, e o app não recarrega
// com ela só na memória.
let falhaPratica: FalhaArmazenamento | null = null;
let salvarPratica: (() => Promise<boolean>) | null = null;
export function ligarPratica(salvar: () => Promise<boolean>) { salvarPratica = salvar; }
export function avisarFalhaDaPratica(f: { cota: boolean; detalhe: string } | null) {
  if (!f && !falhaPratica) return;
  falhaPratica = f && { tipo: "gravacao", origem: "pratica", ...f };
  mudarFalha(falha);
}
const textoDoErro = (e: unknown) => (e instanceof Error || e instanceof DOMException ? `${e.name}: ${e.message}` : String(e));
const ehCota = (e: unknown) => /quota/i.test(textoDoErro(e));

/** O syncfs do IDBFS com a ordem trocada: primeiro a lista do IndexedDB (assíncrona), depois a
 *  lista dos arquivos e a cópia deles na mesma tarefa. Enquanto essa tarefa roda, o núcleo não
 *  mexe em arquivo nenhum (as chamadas de arquivo da pthread passam por esta thread), então a
 *  foto é de um instante só, como depois de uma queda de energia, que o SQLite aguenta. */
function syncfsDeUmMomento(mod: any) {
  const I = mod.IDBFS;
  // o que cada gravação já fez, para a vigia de syncfsUmaVez: a transação, para poder cancelar, e
  // quantos arquivos entraram. Se um arquivo falhar, a transação inteira é desfeita: o IDBFS
  // deixaria os outros entrarem, e o banco ficaria com metade de cada momento.
  for (const nome of ["storeRemoteEntry", "removeRemoteEntry"]) {
    const original = I[nome];
    I[nome] = (loja: IDBObjectStore, ...resto: any[]) => {
      const g = emCurso;
      const cb = resto.pop() as (e?: unknown) => void;
      if (g && !g.transacao) {
        g.transacao = loja.transaction;
        g.transacao.addEventListener("abort", () => g.abortada?.(loja.transaction.error));
      }
      original(loja, ...resto, (e?: unknown) => {
        if (e) { try { loja.transaction.abort(); } catch { /* já terminou */ } } else if (g) g.feitos++;
        cb(e);
      });
    };
  }
  I.syncfs = (mount: any, populate: boolean, cb: (e: unknown) => void) => {
    const g = populate ? null : emCurso;
    I.getRemoteSet(mount, (e: unknown, remoto: any) => {
      if (e) return cb(e);
      if (g?.cancelada) return cb(new Error("gravação cancelada"));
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
    // esta janela só espera a vez: quem tem o núcleo é a outra (o service worker pergunta às duas)
    if (vez !== "minha") { porta.postMessage({ outra: true }); return; }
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
    // uma janela por vez, antes de qualquer leitura (bloco "uma janela por vez")
    await minhaVez();
    let erroLeitura: unknown = null;
    // os backups das versões antigas saem do IDBFS antes de ele ir para a memória
    const migrados = await migrarBackupsAntigos().catch(() => 0);
    if (migrados) console.info(`ritfer: ${migrados} backup(s) mudaram para o banco próprio`);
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
    // um backup antigo que não mudou antes (cota) tenta de novo agora
    if (haParaRecolher()) void recolherBackups();
    navigator.storage?.persist?.();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void persistir();
    });
    // o iPhone pode matar o app sem passar pelo "hidden" (arrastar para cima no seletor de apps)
    addEventListener("pagehide", () => void persistir());
  })();
  // enquanto não termina, quem pede a vez espera: não há o que gravar pela metade
  pronto.then(() => { iniciado = true; }, () => { iniciado = true; });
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
  const p = JSON.parse(json) as { m: string; metodo?: string; nome?: unknown };
  // os backups ficam no banco próprio (bloco "backups fora da memória"): a lista e o apagar não
  // passam pelo núcleo; para restaurar, o backup volta antes para /backups, onde o núcleo lê
  try {
    if (p.m === "backups") return JSON.stringify(await infoBackups());
    if (p.m === "backup_pratica_ler") return JSON.stringify({ dados: await praticaDoBackup(String(p.nome ?? "")) });
    if (p.m === "backup_apagar") return JSON.stringify(await apagarBackupWasm(String(p.nome ?? "")));
    if (p.m === "backup_restaurar") await prepararRestauracao(String(p.nome ?? ""));
  } catch (e) {
    return JSON.stringify({ erro: e instanceof Error ? e.message : String(e) });
  }
  let texto = await enviar(json);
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
  }
  // um backup novo (manual, antes da completa, de restaurar ou de importar) sai da memória já
  if (haParaRecolher()) {
    // o banco dos backups não abrir não desfaz o que o núcleo já fez: o backup fica na memória
    const falhas = await recolherBackups().catch((erro) => [{ nome: "*", erro }]);
    await podarBackups(p.m === "backup_restaurar" ? [String(p.nome)] : []).catch((e) => console.warn("ritfer: a poda dos backups falhou", e));
    if (p.m === "backup_criar") {
      const r = JSON.parse(texto) as { nome?: string };
      const f = falhas.find((x) => x.nome === r.nome || x.nome === "*");
      if (f) {
        texto = JSON.stringify({
          erro: ehCota(f.erro)
            ? "O backup foi feito, mas não coube no espaço do aparelho. Ele fica disponível até fechar o app; baixe-o ou libere espaço."
            : `O backup foi feito, mas não foi guardado no aparelho (${textoDoErro(f.erro)}). Ele fica disponível até fechar o app.`,
        });
      }
    }
  }
  // a coleção só é gravada depois que o backup novo foi para o banco dos backups: assim o
  // backup "antes da completa" nunca fica só na memória com a coleção nova já gravada
  if (!leitura) void persistir();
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

/** A gravação em curso, para a vigia. */
interface EmCurso { transacao: IDBTransaction | null; feitos: number; cancelada: boolean; abortada?: (e: unknown) => void }
let emCurso: EmCurso | null = null;
/** Segundos sem andar para desistir de uma gravação. */
const SEM_ANDAR = 20;

/** Uma transação que nunca termina não pode prender as gravações seguintes para sempre. O prazo
 *  conta só o tempo parado: uma primeira gravação grande num iPhone lento passa de 20 s andando, e
 *  desistir dela faria todas falharem. Quem desiste cancela a transação: a tentativa seguinte nunca
 *  corre junto com ela. Conta por batidas, porque o relógio pula quando o app fica suspenso. */
function syncfsUmaVez(): Promise<void> {
  return new Promise<void>((ok, erro) => {
    const g: EmCurso = { transacao: null, feitos: 0, cancelada: false };
    emCurso = g;
    const fim = (e?: unknown) => {
      clearInterval(vigia);
      if (emCurso === g) emCurso = null;
      if (e) erro(e); else ok();
    };
    let vistos = 0, parada = 0, desistiu = false;
    const vigia = setInterval(() => {
      if (g.feitos !== vistos) { vistos = g.feitos; parada = 0; return; }
      if (++parada < SEM_ANDAR) return;
      if (g.transacao && !desistiu) {
        // o evento "abort" termina a promessa. Se não dá mais para cancelar, os arquivos já
        // entraram e o navegador está terminando: isso pode levar mais, e espera até 2 min
        try { g.transacao.abort(); desistiu = true; return; } catch { if (parada < 120) return; }
      }
      g.cancelada = true;
      fim(new Error(`a gravação ficou ${parada} s sem andar`));
    }, 1000);
    g.abortada = (e) => fim(e ?? new Error(desistiu ? `a gravação ficou ${SEM_ANDAR} s sem andar` : "a gravação foi interrompida"));
    M.FS.syncfs(false, (e: unknown) => fim(e ?? undefined));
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
  if (falhaPratica) void salvarPratica?.();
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
function partesDoZip(arquivos: ArquivoBruto[]): Uint8Array[] {
  const cod = new TextEncoder();
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const partes: Uint8Array[] = [];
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
    partes.push(new Uint8Array(local.buffer), nome, a.dados);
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
  return [...partes, ...central, new Uint8Array(fim.buffer)];
}
function montarZip(arquivos: ArquivoBruto[]): Blob {
  return new Blob(partesDoZip(arquivos) as BlobPart[], { type: "application/zip" });
}

/** A coleção guardada de lado (`nucleo.guardadas()`) num .zip, montado na hora e sem esperar
 *  nada: o iPhone só abre a folha de compartilhar dentro do toque. */
export function zipDaGuardadaWasm(arquivos: string[]): Uint8Array {
  if (!M) throw new Error("o núcleo não carregou");
  const lista: ArquivoBruto[] = [];
  for (const nome of arquivos) {
    if (!/^collection\.anki2(-wal|-shm|-journal)?\.nao-abriu-[\d-]+$/.test(nome)) throw new Error("arquivo inválido");
    lista.push({ caminho: nome, dados: M.FS.readFile(`/dados/colecao/${nome}`) });
  }
  const partes = partesDoZip(lista);
  const tudo = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.length; }
  return tudo;
}

/** Todos os arquivos deste aparelho no IDBFS (coleção, WAL, mídia, ajustes; os backups ficam no
 *  banco próprio e não entram) num .zip, para a tela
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
  if (!registro) return;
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
  // entre ativar e trocar ainda pode ter entrado uma resposta: grava de novo antes de recarregar
  sw.addEventListener("controllerchange", () => { if (aplicando) void recarregarGravado(); });
}

const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Verdadeiro quando recarregar agora não perde nada: tudo o que mudou está gravado, na coleção e
 *  na prática (ou não há o que gravar: o núcleo não abriu ou parou). */
async function tudoGravado(): Promise<boolean> {
  if (salvarPratica && !(await salvarPratica())) return false;
  if (!M || somenteLeitura) return true;
  do { if (!(await persistir())) return false; } while (gravadasAte < escritas);
  return true;
}
/** Recarrega assim que tudo estiver gravado. Enquanto não dá, a faixa "não está salvando" fica na
 *  tela, e a tentativa se repete. */
async function recarregarGravado(): Promise<void> {
  while (!(await tudoGravado())) await espera(4000);
  location.reload();
}

/** Põe a versão nova no lugar: grava o que falta, ativa o service worker novo e recarrega. Se não
 *  der para gravar (tenta três vezes), fica na versão de agora, com a faixa na tela, e devolve
 *  falso: recarregar jogaria fora o que só está na memória (onda 2, D2). */
export async function aplicarVersaoNova(): Promise<boolean> {
  if (aplicando) return true;
  aplicando = true;
  for (let n = 0; !(await tudoGravado()); n++) {
    if (n === 2) { aplicando = false; return false; }
    await espera(1500);
  }
  const w = registro?.waiting;
  if (w) w.postMessage({ tipo: "ativar" });
  else location.reload();
  return true;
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
  // só depois de tudo gravado: com o aparelho sem espaço, espera (a faixa explica)
  if (registro?.waiting) void aplicarVersaoNova().then((foi) => { if (!foi) void recarregarGravado(); });
  else void recarregarGravado();
  return true;
}

// ---------------------------------------------------------------- uma janela por vez (onda 2, D1)
//
// Cada janela carrega a coleção inteira na memória e grava a cópia dela por cima do IndexedDB. Com
// duas abertas, a mais velha apagava as respostas da outra só por ser escondida. Por isso, só a
// janela que tem a trava monta o sistema de arquivos; a outra mostra "O Ritfer está aberto em outra
// janela" (lib/OutraJanela.svelte) com "Usar aqui": a primeira grava, solta a trava e recarrega, e
// passa a ser ela quem espera. Se a primeira fechar, a que espera abre sozinha.
//
// `navigator.locks` solta a trava sozinho quando a janela morre. Sem ele (iPhone anterior ao 15.4),
// as janelas perguntam umas às outras antes de abrir; a de nome menor ganha se abrirem juntas.

export type Vez = "vendo" | "espera" | "passando" | "nao-gravou" | "sem-resposta" | "minha";
let vez: Vez = "vendo";
let iniciado = false;
const ouvintesVez = new Set<(v: Vez) => void>();
function mudarVez(v: Vez) {
  if (vez === v) return;
  vez = v;
  for (const o of ouvintesVez) o(v);
}
export function acompanharVez(o: (v: Vez) => void): () => void {
  ouvintesVez.add(o);
  o(vez);
  return () => { ouvintesVez.delete(o); };
}

const TRAVA = "ritfer-colecao";
const RECADO = "ritfer:recado-entre-janelas";
const EU = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
type Recado = { de: string; tipo: "tem-alguem" | "estou-aqui" | "quero-a-vez" | "gravando" | "nao-gravou" | "soltei" };
let canal: BroadcastChannel | null = null;
const ouvintesRecado = new Set<(r: Recado) => void>();
function ligarCanal() {
  const chegou = (r: Recado | null) => { if (r && r.de !== EU) for (const o of [...ouvintesRecado]) o(r); };
  if (typeof BroadcastChannel !== "undefined") {
    canal = new BroadcastChannel(RECADO);
    canal.onmessage = (e) => chegou(e.data as Recado);
  } else {
    addEventListener("storage", (e) => { if (e.key === RECADO && e.newValue) chegou(JSON.parse(e.newValue) as Recado); });
  }
}
function falar(tipo: Recado["tipo"]) {
  const r = { de: EU, tipo } as Recado;
  if (canal) canal.postMessage(r);
  // o evento "storage" só dispara se o valor mudar: a hora vai junto
  else try { localStorage.setItem(RECADO, JSON.stringify({ ...r, em: Date.now() + Math.random() })); } catch { /* sem localStorage: não há como falar */ }
}

let soltar: (() => void) | null = null;
/** Guarda a trava até `soltar`. `roubar`: tira de uma janela que não responde. */
function pegarTrava(roubar = false): Promise<void> {
  return new Promise((ok, erro) => {
    navigator.locks.request(TRAVA, roubar ? { steal: true } : {}, () => new Promise<void>((solta) => { soltar = solta; ok(); }))
      // depois de concedida, só rejeita se outra janela tirou a trava desta
      .catch((e) => { erro(e); if (vez === "minha") perdiAVez(); });
  });
}
/** Outra janela tomou a vez sem esperar (esta não respondia): nada daqui pode ser gravado mais. */
function perdiAVez() {
  somenteLeitura = true;
  location.reload();
}

let concedida: (() => void) | null = null;
/** Resolve quando esta janela é a única com a coleção. */
async function minhaVez(): Promise<void> {
  ligarCanal();
  ouvintesRecado.add(ouvirRecado);
  if (navigator.locks) {
    const minha = new Promise<void>((ok) => {
      concedida = ok;
      // o navegador recusou a trava (contexto sem permissão): vale a pergunta entre as janelas
      pegarTrava().then(ok, async () => { if (await temOutra()) mudarVez("espera"); else ok(); });
    });
    // ao recarregar, a página velha ainda pode estar soltando a trava: um instante antes de avisar
    await Promise.race([minha, espera(1200).then(() => { if (vez === "vendo") mudarVez("espera"); })]);
    await minha;
  } else {
    while (await temOutra()) {
      mudarVez("espera");
      await new Promise<void>((ok) => { concedida = ok; });
    }
  }
  mudarVez("minha");
}
/** Sem `navigator.locks`: alguém responde em 700 ms? */
function temOutra(): Promise<boolean> {
  return new Promise((ok) => {
    const o = (r: Recado) => {
      // duas perguntando ao mesmo tempo: a de nome menor fica com a vez
      if (r.tipo === "estou-aqui" || (r.tipo === "tem-alguem" && r.de < EU)) fim(true);
      // a que chegou depois precisa ouvir isto: a pergunta desta saiu antes de ela existir
      else if (r.tipo === "tem-alguem") falar("estou-aqui");
    };
    const t = setTimeout(() => fim(false), 700);
    const fim = (sim: boolean) => { clearTimeout(t); ouvintesRecado.delete(o); ok(sim); };
    ouvintesRecado.add(o);
    falar("tem-alguem");
  });
}

let semResposta: ReturnType<typeof setTimeout> | undefined;
function esperarResposta(ms: number) {
  clearTimeout(semResposta);
  semResposta = setTimeout(() => { if (vez === "passando") mudarVez("sem-resposta"); }, ms);
}
function ouvirRecado(r: Recado) {
  if (vez === "minha") {
    // já passou a vez e está recarregando: responder faria a outra esperar por quem não tem mais nada
    if (passou) return;
    if (r.tipo === "tem-alguem") falar("estou-aqui");
    if (r.tipo === "quero-a-vez") void passarAVez();
    return;
  }
  if (r.tipo === "gravando") esperarResposta(6000);
  if (r.tipo === "nao-gravou" && vez === "passando") { clearTimeout(semResposta); mudarVez("nao-gravou"); }
  // com a trava do navegador, é ela que concede; sem, é este recado
  if (r.tipo === "soltei" && !navigator.locks) concedida?.();
}

let passando = false;
let passou = false;
/** Outra janela pediu a vez: termina o que está em curso, grava tudo, solta e recarrega. */
async function passarAVez(): Promise<void> {
  if (passando) return;
  passando = true;
  falar("gravando");
  const vivo = setInterval(() => falar("gravando"), 2000);
  try {
    while (!iniciado || (pendentes.size && !parado)) await espera(100);
    if (!(await tudoGravado())) { falar("nao-gravou"); return; }
    // daqui até recarregar, nada desta janela vai para o aparelho
    somenteLeitura = passou = true;
    falar("soltei");
    soltar?.();
    location.reload();
  } finally { clearInterval(vivo); passando = false; }
}

/** O botão "Usar aqui" da janela que espera. */
export function usarAqui() {
  if (vez === "minha") return;
  mudarVez("passando");
  esperarResposta(4000);
  falar("quero-a-vez");
}
/** A outra janela não respondeu (o navegador a congelou): toma a vez. O que ela não gravou se perde. */
export function abrirMesmoAssim() {
  if (vez !== "sem-resposta") return;
  mudarVez("passando");
  if (navigator.locks) void pegarTrava(true).then(() => concedida?.(), () => mudarVez("sem-resposta"));
  else concedida?.();
}

// ---------------------------------------------------------------- backups fora da memória (01-C4)
//
// Tudo o que fica em /dados (o IDBFS) vai inteiro para a memória da página a cada abertura. Por
// isso os backups com mídia não ficam lá: o núcleo grava em /backups (só na memória, fora do
// IDBFS), e daqui cada backup vai, logo depois do pedido que o criou, para um banco próprio do
// IndexedDB ("ritfer-backups"), como Blob. Esse banco só é lido ao baixar, restaurar ou apagar um
// backup; a lista vem de um store separado, só com nome, data e tamanho.
//
// A prática de língua que o núcleo deixou ao lado (<nome>.pratica.json, D7) vai no mesmo store dos
// arquivos, com o nome dela por chave: o banco continua na versão 1, e um app antigo o abre.
//
// Os backups das versões antigas (em /dados/app/backups, dentro do IDBFS) mudam para o banco
// próprio antes de o núcleo carregar, um por vez: grava no banco novo, e só depois de gravado
// apaga do antigo. Se algum não couber (cota), ele continua onde estava, aparece na lista e
// muda numa próxima vez: nenhum se perde.

const PASTA_BACKUPS = "/backups";
const PASTA_ANTIGA = "/dados/app/backups";
const BANCO_BACKUPS = "ritfer-backups";
/** No PWA, os 5 mais novos e no máximo 256 MB somados (o mais novo fica sempre). */
const LIMITE_BACKUPS = 5;
const TETO_BACKUPS = 256 * 1024 * 1024;
const nomeDeBackupValido = (nome: string) => /^[\w.-]+\.colpkg$/.test(nome) && !nome.includes("..");

interface MetaBackup { nome: string; quando_ms: number; bytes: number; pratica?: boolean }
const daPratica = (nome: string) => `${nome}.pratica.json`;
const existe = (caminho: string): boolean => M.FS.analyzePath(caminho).exists;

function pedidoIdb<T>(q: IDBRequest<T>): Promise<T> {
  return new Promise((ok, erro) => { q.onsuccess = () => ok(q.result); q.onerror = () => erro(q.error); });
}
function fimDaTransacao(t: IDBTransaction): Promise<void> {
  return new Promise((ok, erro) => {
    t.oncomplete = () => ok();
    t.onerror = () => erro(t.error ?? new Error("a transação do IndexedDB falhou"));
    t.onabort = () => erro(t.error ?? new Error("a transação do IndexedDB foi abortada"));
  });
}

/** Uma conexão por operação: o Safari às vezes derruba a conexão quando o app volta do segundo
 *  plano, e uma conexão guardada ficaria morta. */
function abrirBancoBackups(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const q = indexedDB.open(BANCO_BACKUPS, 1);
    q.onupgradeneeded = () => {
      const db = q.result;
      if (!db.objectStoreNames.contains("lista")) db.createObjectStore("lista", { keyPath: "nome" });
      if (!db.objectStoreNames.contains("arquivos")) db.createObjectStore("arquivos");
    };
    q.onsuccess = () => ok(q.result);
    q.onerror = () => erro(q.error ?? new Error("o banco dos backups não abriu"));
  });
}
async function comBanco<T>(f: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await abrirBancoBackups();
  try { return await f(db); } finally { db.close(); }
}

/** As operações no banco dos backups, uma por vez (recolher, podar, apagar, migrar). */
let filaBackups: Promise<unknown> = Promise.resolve();
function naFila<T>(f: () => Promise<T>): Promise<T> {
  const r = filaBackups.then(f, f);
  filaBackups = r.catch(() => {});
  return r;
}

const listaGuardada = () =>
  comBanco((db) => pedidoIdb(db.transaction("lista").objectStore("lista").getAll() as IDBRequest<MetaBackup[]>));

/** Grava um backup no banco próprio (a lista e o arquivo na mesma transação). */
function guardarNoBanco(meta: MetaBackup, dados: Uint8Array, pratica?: Uint8Array): Promise<void> {
  return comBanco(async (db) => {
    const t = db.transaction(["lista", "arquivos"], "readwrite");
    t.objectStore("arquivos").put(new Blob([dados as BlobPart]), meta.nome);
    if (pratica) t.objectStore("arquivos").put(new Blob([pratica as BlobPart]), daPratica(meta.nome));
    t.objectStore("lista").put(meta);
    await fimDaTransacao(t);
  });
}

function apagarDoBanco(nome: string): Promise<void> {
  return comBanco(async (db) => {
    const t = db.transaction(["lista", "arquivos"], "readwrite");
    t.objectStore("arquivos").delete(nome);
    t.objectStore("arquivos").delete(daPratica(nome));
    t.objectStore("lista").delete(nome);
    await fimDaTransacao(t);
  });
}

/** Os arquivos .colpkg de uma pasta do sistema de arquivos da página (os que ainda não foram
 *  para o banco). */
function backupsNaPasta(pasta: string): MetaBackup[] {
  if (!M) return [];
  let nomes: string[];
  try { nomes = M.FS.readdir(pasta); } catch { return []; }
  const lista: MetaBackup[] = [];
  for (const nome of nomes) {
    if (!nomeDeBackupValido(nome)) continue;
    try {
      const st = M.FS.stat(`${pasta}/${nome}`);
      if (!M.FS.isDir(st.mode)) lista.push({ nome, quando_ms: Number(st.mtime), bytes: st.size, pratica: nomes.includes(daPratica(nome)) });
    } catch { /* sumiu no meio */ }
  }
  return lista;
}

/** Os bytes de um arquivo da memória sem mais uma cópia (o Blob já copia): um backup com mídia
 *  pode ter centenas de MB, e no iPhone cada cópia conta. */
function bytesDaMemoria(caminho: string): Uint8Array {
  try {
    const no = M.FS.lookupPath(caminho).node;
    if (no.contents instanceof Uint8Array) return no.contents.subarray(0, no.usedBytes);
  } catch { /* lê do jeito comum */ }
  return M.FS.readFile(caminho);
}

/** Chave de ordem pelo nome, como no núcleo (dados.rs): o carimbo e o contador do mesmo segundo. */
function ordemDoNome(nome: string): [string, number] {
  const p = nome.split("-");
  return [p.slice(1, 3).join("-"), Number(p[3]) || 1];
}
function doMaisNovo(a: MetaBackup, b: MetaBackup): number {
  if (a.quando_ms !== b.quando_ms) return b.quando_ms - a.quando_ms;
  const [ca, na] = ordemDoNome(a.nome), [cb, nb] = ordemDoNome(b.nome);
  return ca !== cb ? (cb > ca ? 1 : -1) : nb - na;
}

/** Os que não couberam no banco nesta sessão: não tentam de novo a cada pedido (cada tentativa
 *  copia o arquivo inteiro); ficam na memória, na lista, e tentam de novo na próxima abertura. */
const naoCouberam = new Set<string>();
const haParaRecolher = () =>
  [PASTA_BACKUPS, PASTA_ANTIGA].some((pasta) => backupsNaPasta(pasta).some((b) => !naoCouberam.has(`${pasta}/${b.nome}`)));

/** Leva para o banco os backups que o núcleo acabou de gravar em /backups (e os antigos que
 *  ainda estiverem em /dados/app/backups) e os tira da memória. Devolve os que não deu para
 *  guardar, com o erro: esses ficam onde estão e aparecem na lista. */
function recolherBackups(): Promise<{ nome: string; erro: unknown }[]> {
  return naFila(async () => {
    const falhas: { nome: string; erro: unknown }[] = [];
    let tirouDoIdbfs = false;
    let guardados: Map<string, MetaBackup>;
    try {
      guardados = new Map((await listaGuardada()).map((b) => [b.nome, b]));
    } catch (erro) {
      // o banco não abriu: nada sai da memória agora
      const todos = [PASTA_BACKUPS, PASTA_ANTIGA].flatMap((pasta) => backupsNaPasta(pasta).map((b) => ({ pasta, b })));
      for (const { pasta, b } of todos) naoCouberam.add(`${pasta}/${b.nome}`);
      return todos.map(({ b }) => ({ nome: b.nome, erro }));
    }
    for (const pasta of [PASTA_BACKUPS, PASTA_ANTIGA]) {
      for (const b of backupsNaPasta(pasta)) {
        const caminho = `${pasta}/${b.nome}`;
        if (naoCouberam.has(caminho)) continue;
        try {
          const ja = guardados.get(b.nome);
          // o arquivo posto em /backups para uma restauração já está no banco: só sai da memória
          if (!ja || ja.bytes !== b.bytes) {
            await guardarNoBanco(b, bytesDaMemoria(caminho), b.pratica ? M.FS.readFile(daPratica(caminho)) : undefined);
            guardados.set(b.nome, b);
          }
          M.FS.unlink(caminho);
          if (b.pratica) M.FS.unlink(daPratica(caminho));
          if (pasta === PASTA_ANTIGA) tirouDoIdbfs = true;
        } catch (erro) {
          console.warn("ritfer: o backup não foi para o banco próprio", b.nome, erro);
          naoCouberam.add(caminho);
          falhas.push({ nome: b.nome, erro });
        }
      }
    }
    if (tirouDoIdbfs) void persistir();
    return falhas;
  });
}

/** Apaga os backups do banco além do limite, do mais antigo para o mais novo. O mais novo e os
 *  protegidos (a origem de uma restauração) ficam sempre. */
function podarBackups(protegidos: string[] = []): Promise<void> {
  return naFila(async () => {
    const lista = (await listaGuardada()).sort(doMaisNovo);
    let guardados = 0, soma = 0;
    for (const [i, b] of lista.entries()) {
      const cabe = guardados < LIMITE_BACKUPS && soma + b.bytes <= TETO_BACKUPS;
      if (i === 0 || protegidos.includes(b.nome) || cabe) { guardados++; soma += b.bytes; }
      else await apagarDoBanco(b.nome).catch((e) => console.warn("ritfer: a poda de um backup falhou", b.nome, e));
    }
  });
}

/** A lista que a interface vê (`nucleo.backupsTudo()`): os do banco e os que ainda estão na memória. */
async function infoBackups(): Promise<{ itens: MetaBackup[]; total_bytes: number; limite: number; teto_bytes: number }> {
  // sem o banco, ao menos os que estão na memória aparecem (e podem ser baixados e restaurados)
  const doBanco = await naFila(listaGuardada).catch((e) => { console.warn("ritfer: o banco dos backups não abriu", e); return [] as MetaBackup[]; });
  const porNome = new Map(doBanco.map((b) => [b.nome, b]));
  for (const pasta of [PASTA_ANTIGA, PASTA_BACKUPS]) for (const b of backupsNaPasta(pasta)) if (!porNome.has(b.nome)) porNome.set(b.nome, b);
  const itens = [...porNome.values()].sort(doMaisNovo);
  return { itens, total_bytes: itens.reduce((s, b) => s + b.bytes, 0), limite: LIMITE_BACKUPS, teto_bytes: TETO_BACKUPS };
}

/** Os bytes de um backup: da memória, se ainda estiver lá, ou do banco próprio. */
export async function lerBackupWasm(nome: string): Promise<Uint8Array> {
  if (!M || !nomeDeBackupValido(nome)) throw new Error("backup inválido");
  for (const pasta of [PASTA_BACKUPS, PASTA_ANTIGA]) {
    if (M.FS.analyzePath(`${pasta}/${nome}`).exists) return M.FS.readFile(`${pasta}/${nome}`);
  }
  const blob = await naFila(() => comBanco((db) => pedidoIdb(db.transaction("arquivos").objectStore("arquivos").get(nome) as IDBRequest<Blob | undefined>)));
  if (!blob) throw new Error("Este backup não está mais no aparelho.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** A prática guardada com um backup (o JSON), ou nulo. */
async function praticaDoBackup(nome: string): Promise<string | null> {
  if (!nomeDeBackupValido(nome)) throw new Error("nome de backup inválido");
  const chave = daPratica(nome);
  if (existe(`${PASTA_BACKUPS}/${chave}`)) return M.FS.readFile(`${PASTA_BACKUPS}/${chave}`, { encoding: "utf8" });
  const blob = await naFila(() => comBanco((db) => pedidoIdb(db.transaction("arquivos").objectStore("arquivos").get(chave) as IDBRequest<Blob | undefined>)));
  return blob ? blob.text() : null;
}

/** Apaga um backup do banco e da memória. */
async function apagarBackupWasm(nome: string): Promise<{ ok: boolean; apagado: string }> {
  if (!nomeDeBackupValido(nome)) throw new Error("nome de backup inválido");
  let doIdbfs = false;
  for (const pasta of [PASTA_BACKUPS, PASTA_ANTIGA]) {
    const c = `${pasta}/${nome}`;
    if (existe(c)) { M.FS.unlink(c); doIdbfs ||= pasta === PASTA_ANTIGA; }
    if (existe(daPratica(c))) M.FS.unlink(daPratica(c));
  }
  await naFila(() => apagarDoBanco(nome));
  if (doIdbfs) void persistir();
  return { ok: true, apagado: nome };
}

/** Restaurar: o núcleo lê o backup de /backups, então ele volta para lá (só durante a
 *  restauração; depois, `recolherBackups` o tira da memória de novo). */
async function prepararRestauracao(nome: string): Promise<void> {
  if (!nomeDeBackupValido(nome)) return; // o núcleo responde com o erro
  const destino = `${PASTA_BACKUPS}/${nome}`;
  if (M.FS.analyzePath(destino).exists) return;
  const dados = await lerBackupWasm(nome);
  if (!M.FS.analyzePath(PASTA_BACKUPS).exists) M.FS.mkdir(PASTA_BACKUPS);
  M.FS.writeFile(destino, dados);
}

/** Antes de o núcleo carregar: os backups das versões antigas saem do IDBFS ("/dados") para o
 *  banco próprio, sem passar pela memória do núcleo. Um por vez; cada um só sai do lugar antigo
 *  depois de gravado no novo. Devolve quantos mudaram. */
async function migrarBackupsAntigos(): Promise<number> {
  // depois de uma migração completa, as aberturas seguintes não abrem o IndexedDB "/dados" à toa
  // (se um backup voltar a aparecer lá, recolherBackups o leva depois da leitura)
  const MARCA = "ritfer:backups-fora-do-idbfs";
  const marcar = () => { try { localStorage.setItem(MARCA, "1"); } catch { /* sem localStorage: migra de novo */ } };
  try { if (localStorage.getItem(MARCA) === "1") return 0; } catch { /* segue */ }
  const prefixo = `${PASTA_ANTIGA}/`;
  let db: IDBDatabase;
  try {
    db = await new Promise<IDBDatabase>((ok, erro) => {
      const q = indexedDB.open("/dados");
      // não havia banco: nada a migrar (e não fica um banco vazio criado por esta leitura)
      q.onupgradeneeded = () => q.transaction?.abort();
      q.onsuccess = () => ok(q.result);
      q.onerror = () => erro(q.error);
    });
  } catch (e) {
    // sem o banco "/dados" (primeiro uso), não há o que migrar
    if (e instanceof DOMException && e.name === "AbortError") marcar();
    return 0;
  }
  let movidos = 0;
  let ficaram = 0;
  try {
    if (!db.objectStoreNames.contains("FILE_DATA")) { marcar(); return 0; }
    const faixa = IDBKeyRange.bound(prefixo, `${prefixo}\uffff`);
    const chaves = await pedidoIdb(db.transaction("FILE_DATA").objectStore("FILE_DATA").getAllKeys(faixa));
    for (const chave of chaves) {
      const nome = String(chave).slice(prefixo.length);
      if (!nomeDeBackupValido(nome)) continue;
      try {
        const v = await pedidoIdb(db.transaction("FILE_DATA").objectStore("FILE_DATA").get(chave)) as
          { timestamp?: Date | number; contents?: ArrayLike<number> } | undefined;
        if (!v?.contents) continue;
        const dados = v.contents instanceof Uint8Array ? v.contents : new Uint8Array(v.contents);
        await naFila(() => guardarNoBanco({ nome, quando_ms: Number(v.timestamp ?? Date.now()), bytes: dados.length }, dados));
        const t = db.transaction("FILE_DATA", "readwrite");
        t.objectStore("FILE_DATA").delete(chave);
        await fimDaTransacao(t);
        movidos++;
      } catch (e) {
        // fica no lugar antigo: o IDBFS o carrega, e recolherBackups tenta de novo
        console.warn("ritfer: um backup antigo não mudou de lugar agora", nome, e);
        ficaram++;
      }
    }
    if (!ficaram) marcar();
  } finally {
    db.close();
  }
  return movidos;
}
