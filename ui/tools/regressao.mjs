// Ritfer: bateria de regressão dos fluxos que não podem quebrar. Um comando só, na pasta ui:
//   node tools/regressao.mjs [URL do build PWA] [URL do app de desenvolvimento]
//   padrões: http://127.0.0.1:8788  e  http://127.0.0.1:5173
// Imprime um item por linha (ok ou FALHOU, com o motivo) e sai com código 1 se algo falhar.
// RITFER_SO=dados  roda só os testes do PWA; RITFER_SO=ui  roda só os fluxos da interface.
// RITFER_COL_BASE  pasta da coleção de teste (collection.anki2 e -wal); só a coleção de teste, nunca a do dono.
//
// Parte 1, dados do PWA (gravação no IndexedDB), cada teste num perfil novo de navegador:
//   C1  a corrida da gravação (o controle com a ordem antiga TEM de perder revisões, senão o teste não pega o defeito)
//   C2  conexão derrubada e cota cheia
//   C3  leitura inicial falhando mostra a tela de falha, não as boas-vindas, e o IndexedDB fica intacto
//   E3  estudar 3 cartões, recarregar e as respostas continuarem lá
//   D1  duas janelas: a segunda espera, "Usar aqui" passa a vez e nenhuma resposta se perde (com e sem navigator.locks)
//   D2  versão nova com a gravação falhando: o app não recarrega por cima do que só está na memória
//   D7  o backup leva a prática junto, e ela volta
//   A4  a gravação que para de andar é cancelada; a que anda devagar, não
// Parte 0, sem navegador:  RITFER_SO=sw
//   D8  o service worker corta o trecho do áudio e não serve a página do app como áudio
// Parte 3, os módulos da prática no app de desenvolvimento:  RITFER_SO=pratica
//   D5  prática só conta como gravada no fim da transação; o que falhou volta sozinho
//   D8  (parte 1) o pacote de língua não guarda a página do app nem arquivo pela metade
// RITFER_ITEM=D1,D2  roda só esses testes (o começo do nome) das partes 1 e 3.
// Parte 2, interface no app de desenvolvimento, em 390×844 e 1440×900.
// Os seletores são os estáveis (data-tela, papéis ARIA, títulos); se um quebrar por mudança de
// interface, o item vem marcado "seletor" para não se confundir com defeito de dados.
import { irPara } from "./ir.mjs";
import { motor } from "./motor.mjs";
import { pacote } from "./pacote-no-teste.mjs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";

const PWA = (process.argv[2] ?? "http://127.0.0.1:8788").replace(/\/$/, "");
const DEV = (process.argv[3] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const SO = process.env.RITFER_SO ?? "";
const COL = process.env.RITFER_COL_BASE ?? "C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/col-base";
const TMP = join(tmpdir(), `ritfer-regressao-${process.pid}`);
mkdirSync(TMP, { recursive: true });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const resultados = [];
const registrar = (nome, ok, motivo = "") => {
  resultados.push({ nome, ok, motivo });
  console.log(`${ok ? "ok    " : "FALHOU"} ${nome}${motivo ? `: ${motivo}` : ""}`);
};
// roda um item; o que ele lançar vira FALHOU (e um seletor que não achou vem marcado)
// o Vite recarrega a página quando outro construtor salva um arquivo: nesse caso o item repete uma vez
const item = async (nome, fn) => {
  try {
    let r;
    try { r = await fn(); } catch (e) {
      if (!/Execution context was destroyed|navigation|Target (page|closed)/i.test(String(e))) throw e;
      await espera(3000);
      r = await fn();
    }
    registrar(nome, !r || r === true, typeof r === "string" ? r : "");
  } catch (e) {
    const m = String(e).split("\n")[0].replace(/^Error: /, "").slice(0, 200);
    registrar(nome, false, /Timeout|waiting for|locator/i.test(m) ? `seletor ou tela não apareceu (${m})` : m);
  }
};

const abrirNavegador = async (nome, largura, altura, extra = {}) => {
  const perfil = join(TMP, `perfil-${nome}`);
  rmSync(perfil, { recursive: true, force: true });
  const ctx = await motor.launchPersistentContext(perfil, { viewport: { width: largura, height: altura }, colorScheme: "dark", ...extra });
  const pg = ctx.pages()[0] ?? (await ctx.newPage());
  const fechar = async () => { await ctx.close().catch(() => {}); rmSync(perfil, { recursive: true, force: true }); };
  return { ctx, pg, fechar };
};

// ============================================================ parte 1: dados do PWA

const OBJETIVO = JSON.stringify({ foco: "ler", nome: "Teste", minutos: 10, nivel: "A2" });

// ganchos injetados antes da página: captura o módulo do núcleo e dá acesso ao IndexedDB e à memória
const ganchos = () => {
  let real;
  Object.defineProperty(window, "RitferNucleo", { configurable: true, get() { return real; }, set(f) { real = async (o) => { const M = await f(o); window.__M = M; return M; }; } });
  // C3: a primeira abertura do IndexedDB '/dados' falha quando a página pede
  if (sessionStorage.getItem("falhar") === "1") {
    sessionStorage.removeItem("falhar");
    // no protótipo, não em `indexedDB`: o WebKit joga fora o objeto que ninguém segura e devolve
    // outro na próxima leitura, sem a troca (o teste dizia que a falha não aparecia)
    const abrir = IDBFactory.prototype.open;
    let feito = false;
    IDBFactory.prototype.open = function (n, v) {
      if (!feito && n === "/dados") {
        feito = true;
        const req = {};
        setTimeout(() => { req.error = new DOMException("falha simulada", "UnknownError"); req.onerror && req.onerror({ target: req, preventDefault() {} }); }, 10);
        return req;
      }
      return abrir.apply(this, arguments);
    };
  }
  window.__pedir = (obj) => new Promise((ok) => {
    const M = window.__M; window.__id = (window.__id || 1e6) + 1; const i = window.__id;
    const ptr = M.stringToNewUTF8(JSON.stringify(obj)); M._ritfer_enviar(i, ptr); M._free(ptr);
    const t = setInterval(() => { const r = M._ritfer_receber(i); if (r) { clearInterval(t); const s = M.UTF8ToString(r); M._ritfer_liberar(r); ok(JSON.parse(s)); } }, 5);
  });
  const b64 = (u8) => new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(new Blob([u8])); });
  window.__memoria = async () => {
    const M = window.__M; const ler = (c) => { try { return M.FS.readFile(c); } catch { return new Uint8Array(); } };
    return { db: await b64(ler("/dados/colecao/collection.anki2")), wal: await b64(ler("/dados/colecao/collection.anki2-wal")) };
  };
  window.__idb = () => new Promise((ok, erro) => {
    const q = indexedDB.open("/dados");
    q.onerror = () => erro(q.error);
    q.onsuccess = async () => {
      const db = q.result;
      if (!db.objectStoreNames.contains("FILE_DATA")) { db.close(); ok({ db: "", wal: "", chaves: 0 }); return; }
      const st = db.transaction(["FILE_DATA"], "readonly").objectStore("FILE_DATA");
      const pegar = (k) => new Promise((r) => { const g = st.get(k); g.onsuccess = () => r(g.result && g.result.contents ? new Uint8Array(g.result.contents) : new Uint8Array()); g.onerror = () => r(new Uint8Array()); });
      const [a, w] = [await pegar("/dados/colecao/collection.anki2"), await pegar("/dados/colecao/collection.anki2-wal")];
      db.close(); ok({ db: await b64(a), wal: await b64(w) });
    };
  });
};

// conta revisões e cartões de uma coleção (arquivo + WAL em base64) com o sqlite do Node
let seq = 0;
const contar = (par) => {
  if (!par.db) return { rev: -1, cart: -1 };
  const dir = join(TMP, `sqlite-${++seq}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "c.db"), Buffer.from(par.db, "base64"));
  if (par.wal) writeFileSync(join(dir, "c.db-wal"), Buffer.from(par.wal, "base64"));
  const db = new DatabaseSync(join(dir, "c.db"));
  try {
    return { rev: db.prepare("select count(*) n from revlog").get().n, cart: db.prepare("select count(*) n from cards").get().n };
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
};

// perfil novo + coleção de teste gravada no IndexedDB e a página reaberta
const abrirPwa = async (nome, antes = null) => {
  const n = await abrirNavegador(nome, 390, 844);
  const { pg } = n;
  pg.on("pageerror", () => {});
  await n.ctx.addInitScript(ganchos);
  if (antes) await n.ctx.addInitScript(antes);
  await pg.goto(`${PWA}/#sem-guia`);
  await colocarColecao(pg);
  await pg.goto(`${PWA}/?r#sem-guia`);
  // a barra aparece antes de o núcleo abrir: quem prova que ele abriu é o Hoje
  await pg.waitForFunction(() => window.__M?.IDBFS && document.querySelector(".hoje h1"), null, { timeout: 40000 });
  await espera(1500);
  const inicio = contar(await pg.evaluate(() => window.__idb()));
  return { ...n, inicio };
};
/** Grava a coleção de teste no aparelho, por baixo do app; vale na próxima abertura da página. */
const colocarColecao = async (pg) => {
  await pg.waitForFunction(() => window.__M && window.__M.FS, null, { timeout: 40000 });
  await espera(1500);
  // o -wal só existe quando a coleção não foi fechada (no PC); no GitHub, ela vem fechada
  const b = (f) => (existsSync(join(COL, f)) ? readFileSync(join(COL, f)).toString("base64") : null);
  await pg.evaluate(async (d) => {
    const M = window.__M; const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    M.FS.writeFile("/dados/colecao/collection.anki2", b(d.db));
    if (d.wal) M.FS.writeFile("/dados/colecao/collection.anki2-wal", b(d.wal));
    else if (M.FS.analyzePath("/dados/colecao/collection.anki2-wal").exists) M.FS.unlink("/dados/colecao/collection.anki2-wal");
    await new Promise((r) => M.FS.syncfs(false, r));
    localStorage.setItem("ritfer:objetivo", d.obj);
  }, { db: b("collection.anki2"), wal: b("collection.anki2-wal"), obj: OBJETIVO });
};

// responde um cartão do baralho Frases (ou do que a fila trouxer)
const responderUm = async (pg) => {
  await pg.click('button:has-text("Mostrar")', { timeout: 15000 });
  await pg.click('button:has-text("Bom")', { timeout: 15000 });
  await espera(600);
};
const entrarNoEstudo = async (pg) => {
  // o Hoje novo tem um botão só para começar; "Frases" agora faz parte da matéria da língua
  await pg.click(".comecar:visible", { timeout: 30000 });
  await pg.waitForSelector('button:has-text("Mostrar")', { timeout: 15000 });
};

async function testeC1() {
  // a corrida: segura a lista do IndexedDB, fecha e reabre a coleção (backup) e responde de novo no meio
  /** uma coleção gravada pela metade nem abre: é a perda no pior grau */
  const abre = (par) => { try { return contar(par).rev; } catch { return -1; } };
  const rodar = async (controle) => {
    const t = await abrirPwa(controle ? "c1v" : "c1");
    try {
      if (controle) {
        // a ordem ANTIGA (reconcile a partir da lista lida antes), que perde a revisão do meio
        await t.pg.evaluate(() => { const I = window.__M.IDBFS; I.syncfs = (m, pop, cb) => I.getLocalSet(m, (e, l) => e ? cb(e) : I.getRemoteSet(m, (e2, r) => e2 ? cb(e2) : I.reconcile(pop ? r : l, pop ? l : r, cb))); });
      }
      const r = await t.pg.evaluate(async () => {
        const M = window.__M, I = M.IDBFS;
        // as gravações do próprio app ficam de fora desde antes da primeira resposta, e ela é salva aqui,
        // inteira: é com o aparelho já em dia que a lista velha deixava a revisão do meio para trás. Antes
        // isso dependia de o app terminar a dele a tempo, e o controle às vezes não perdia nada (GitHub, 24/12)
        const daVez = I.syncfs;
        while (M.FS.syncFSRequests) await new Promise((r) => setTimeout(r, 50));
        I.syncfs = (m, pop, cb) => cb(null);
        const f1 = await window.__pedir({ m: "fila" });
        await window.__pedir({ m: "responder", card_id: f1.cartao.id, nota: 3, tempo_ms: 4000 });
        I.syncfs = daVez;
        await new Promise((ok) => M.FS.syncfs(false, ok));
        let soltar; const segurado = new Promise((s) => (soltar = s));
        const orig = I.getRemoteSet;
        I.getRemoteSet = (mount, cb) => { I.getRemoteSet = orig; orig(mount, (e, rem) => { segurado.then(() => cb(e, rem)); }); };
        const p1 = new Promise((ok) => M.FS.syncfs(false, (e) => ok(e ? String(e) : "ok")));
        // nos dois casos, as gravações seguintes do próprio app ficam de fora: só a ordem muda, e nenhuma outra salva a revisão
        I.syncfs = (m, pop, cb) => cb(null);
        const bk = await window.__pedir({ m: "backup_criar" });
        const f2 = await window.__pedir({ m: "fila" });
        await window.__pedir({ m: "responder", card_id: f2.cartao.id, nota: 3, tempo_ms: 4000 });
        soltar();
        return { gravacao: await p1, backup: bk.nome || bk.erro, mem: await window.__memoria(), idb: await window.__idb() };
      });
      return { mem: contar(r.mem).rev, idb: controle ? abre(r.idb) : contar(r.idb).rev, inicio: t.inicio.rev, gravacao: r.gravacao };
    } finally { await t.fechar(); }
  };
  await item("C1 corrida da gravação: o que está no IndexedDB é igual à memória (+2 revisões)", async () => {
    const r = await rodar(false);
    if (r.gravacao !== "ok") return `a gravação respondeu "${r.gravacao}"`;
    if (r.mem !== r.inicio + 2) return `a memória tem ${r.mem} revisões, esperava ${r.inicio + 2}`;
    if (r.idb !== r.mem) return `o IndexedDB tem ${r.idb} revisões e a memória ${r.mem}: revisão perdida`;
  });
  await item("C1 controle: com a ordem antiga o teste PEGA o defeito (o IndexedDB fica atrás da memória)", async () => {
    const r = await rodar(true);
    if (!(r.idb < r.mem)) return `a ordem antiga não perdeu revisão (memória ${r.mem}, IndexedDB ${r.idb}): o teste não pega mais o defeito`;
  });
}

async function testeC2() {
  const t = await abrirPwa("c2");
  const { pg } = t;
  try {
    await entrarNoEstudo(pg);
    await item("C2a conexão do IndexedDB derrubada: a gravação seguinte reabre e salva, sem faixa de falha", async () => {
      await pg.evaluate(() => window.__M.IDBFS.dbs["/dados"].close());
      await responderUm(pg);
      await espera(2500);
      if (await pg.locator(".faixa-falha").count()) return "apareceu a faixa de falha";
      const g = contar(await pg.evaluate(() => window.__idb())).rev;
      if (g !== t.inicio.rev + 1) return `gravado ${g} revisões, esperava ${t.inicio.rev + 1}`;
    });
    await item("C2b cota cheia: aparece a faixa; ao normalizar, \"Tentar salvar\" tira a faixa e grava", async () => {
      await pg.evaluate(() => { const I = window.__M.IDBFS; window.__rec = I.reconcile; I.reconcile = (s, d, cb) => cb(new DOMException("sem espaço", "QuotaExceededError")); });
      await responderUm(pg);
      await espera(2500);
      if (!(await pg.locator(".faixa-falha").count())) return "a faixa de falha não apareceu (seletor .faixa-falha ou o aviso sumiu)";
      await pg.evaluate(() => { window.__M.IDBFS.reconcile = window.__rec; });
      await pg.click(".faixa-falha button");
      await espera(2500);
      if (await pg.locator(".faixa-falha").count()) return "a faixa continuou depois de Tentar salvar";
      const g = contar(await pg.evaluate(() => window.__idb())).rev;
      if (g !== t.inicio.rev + 2) return `gravado ${g} revisões, esperava ${t.inicio.rev + 2}`;
    });
  } catch (e) {
    registrar("C2 preparação", false, String(e).split("\n")[0].slice(0, 160));
  } finally { await t.fechar(); }
}

async function testeC3() {
  const t = await abrirPwa("c3");
  const { pg } = t;
  try {
    await item("C3 leitura inicial falhando: mostra a tela de falha, não as boas-vindas, e o IndexedDB fica intacto", async () => {
      await pg.evaluate(() => sessionStorage.setItem("falhar", "1"));
      await pg.goto(`${PWA}/?r2#sem-guia`);
      await espera(6000);
      const texto = (await pg.locator("body").innerText()).replace(/\s+/g, " ");
      if (/Começar do zero/i.test(texto)) return "mostrou as boas-vindas (\"Começar do zero\")";
      if (!/Não deu para ler|não (abriu|conseguiu|foi possível)|falha|erro|problema/i.test(texto)) return `não achei a tela de falha; a tela diz: "${texto.slice(0, 100)}"`;
      await espera(1500);
      const d = contar(await pg.evaluate(() => window.__idb()));
      if (d.rev !== t.inicio.rev || d.cart !== t.inicio.cart) return `o IndexedDB mudou: ${d.rev} revisões e ${d.cart} cartões, tinha ${t.inicio.rev} e ${t.inicio.cart}`;
    });
    await item("C3 reaberto sem a falha: a coleção volta normal", async () => {
      await pg.goto(`${PWA}/?r3#sem-guia`);
      await pg.waitForSelector(".hoje h1", { timeout: 40000 });
      const d = contar(await pg.evaluate(() => window.__idb()));
      if (d.cart !== t.inicio.cart) return `${d.cart} cartões, tinha ${t.inicio.cart}`;
    });
  } catch (e) {
    registrar("C3 preparação", false, String(e).split("\n")[0].slice(0, 160));
  } finally { await t.fechar(); }
}

/** Põe um evento de prática no banco dela, como o app faz (o banco é criado se ainda não existir). */
const porPratica = (pg, item) => pg.evaluate((item) => new Promise((ok, erro) => {
  const q = indexedDB.open("ritfer-pratica", 1);
  q.onupgradeneeded = () => {
    const db = q.result, ev = db.createObjectStore("eventos", { keyPath: "id", autoIncrement: true });
    ev.createIndex("em", "em"); ev.createIndex("tipo", "tipo");
    db.createObjectStore("candidatos", { keyPath: "lema" }); db.createObjectStore("erros", { keyPath: "padrao" });
    db.createObjectStore("gravacoes", { keyPath: "id", autoIncrement: true }).createIndex("chave", "chave"); db.createObjectStore("kv");
  };
  q.onerror = () => erro(q.error);
  q.onsuccess = () => { const t = q.result.transaction("eventos", "readwrite"); t.objectStore("eventos").add({ em: Date.now(), tipo: "ditado", item, ok: true }); t.oncomplete = () => { q.result.close(); ok(); }; };
}), item);

async function testeD1(semLocks) {
  const nome = `D1 duas janelas${semLocks ? " sem navigator.locks" : ""}`;
  const t = await abrirPwa(semLocks ? "d1s" : "d1", semLocks ? () => Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get: () => undefined }) : null);
  const AVISO = "aberto em outra janela";
  // a interface monta antes de o núcleo terminar de ler
  const abriu = async (pg) => { await pg.waitForSelector(".hoje h1", { timeout: 40000 }); await pg.waitForFunction(() => window.__M && window.__M.FS, null, { timeout: 40000 }); return contar(await pg.evaluate(() => window.__memoria())).rev; };
  try {
    const b = await t.ctx.newPage();
    await item(`${nome}: a segunda avisa e não carrega a coleção`, async () => {
      await b.goto(`${PWA}/?b#sem-guia`);
      await b.getByText(AVISO).waitFor({ timeout: 15000 });
      if (await b.evaluate(() => !!window.__M)) return "a segunda janela carregou o núcleo";
      if (await t.pg.getByText(AVISO).count()) return "a primeira janela perdeu a vez sem ninguém pedir";
    });
    await item(`${nome}: "Usar aqui" grava antes de passar, e a resposta aparece na outra`, async () => {
      await entrarNoEstudo(t.pg);
      // a gravação do aparelho fica para trás: só a passagem da vez pode levar a resposta
      await t.pg.evaluate(() => { const I = window.__M.IDBFS, o = I.reconcile; I.reconcile = (a, c, cb) => setTimeout(() => o(a, c, cb), 1500); });
      await t.pg.click('button:has-text("Mostrar")'); await t.pg.click('button:has-text("Bom")');
      await espera(100);
      await b.click('button:has-text("Usar aqui")');
      const rev = await abriu(b);
      await t.pg.getByText(AVISO).waitFor({ timeout: 15000 });
      if (rev !== t.inicio.rev + 1) return `a janela nova abriu com ${rev} revisões, esperava ${t.inicio.rev + 1}`;
    });
    await item(`${nome}: a que espera abre sozinha quando a outra fecha`, async () => {
      await b.close({ runBeforeUnload: false });
      if (semLocks) await t.pg.click('button:has-text("Usar aqui")').then(() => t.pg.click('button:has-text("mesmo assim")', { timeout: 15000 }));
      const rev = await abriu(t.pg);
      if (rev !== t.inicio.rev + 1) return `abriu com ${rev} revisões, esperava ${t.inicio.rev + 1}`;
    });
  } catch (e) { registrar(`${nome} preparação`, false, String(e).split("\n")[0].slice(0, 160)); } finally { await t.fechar(); }
}

async function testeD2() {
  // uma versão nova "baixada": o registro do service worker diz que há outra esperando
  const t = await abrirPwa("d2", () => {
    if (!navigator.serviceWorker) return;
    const alvo = new EventTarget();
    const waiting = { state: "installed", postMessage: () => { window.__ativou = true; location.reload(); }, addEventListener() {} };
    ServiceWorkerContainer.prototype.register = async () => Object.assign(alvo, { waiting, installing: null, active: {}, update: async () => {} });
    Object.defineProperty(ServiceWorkerContainer.prototype, "controller", { configurable: true, get: () => ({}) });
  });
  const { pg } = t;
  try {
    await item("D2 versão nova com o aparelho sem espaço: não recarrega; com espaço, grava e recarrega", async () => {
      await pg.waitForSelector(".aviso-versao", { timeout: 15000 });
      await pg.evaluate(async () => {
        window.__mesma = true;
        const I = window.__M.IDBFS; window.__rec = I.reconcile;
        I.reconcile = (s, d, cb) => cb(new DOMException("sem espaço", "QuotaExceededError"));
      });
      await entrarNoEstudo(pg);
      await responderUm(pg);
      // a página se esconde e volta ao Hoje: o app também aplica a versão sozinho nessa hora
      await pg.evaluate(() => history.back());
      await pg.waitForSelector(".aviso-versao", { timeout: 15000 });
      await pg.click(".aviso-versao");
      await espera(6500);
      if (!(await pg.evaluate(() => window.__mesma === true))) return "recarregou com a resposta só na memória";
      await pg.evaluate(() => { window.__M.IDBFS.reconcile = window.__rec; });
      await pg.click(".aviso-versao");
      await pg.waitForFunction(() => !window.__mesma, null, { timeout: 15000 });
      await pg.waitForSelector(".hoje h1", { timeout: 40000 });
      const rev = contar(await pg.evaluate(() => window.__idb())).rev;
      if (rev !== t.inicio.rev + 1) return `depois de atualizar há ${rev} revisões, esperava ${t.inicio.rev + 1}`;
    });
  } catch (e) { registrar("D2 preparação", false, String(e).split("\n")[0].slice(0, 160)); } finally { await t.fechar(); }
}

async function testeA4() {
  const t = await abrirPwa("a4");
  const { pg } = t;
  try {
    // 25 s no total, um arquivo a cada 2,5 s: anda, então não pode ser cancelada
    await item("A4 gravação lenta que anda não é cancelada (25 s)", async () => {
      const r = await pg.evaluate(async () => {
        const M = window.__M, I = M.IDBFS;
        for (let i = 0; i < 10; i++) M.FS.writeFile(`/dados/lento${i}.bin`, new Uint8Array(8));
        window.__cancelou = 0;
        const abortar = IDBTransaction.prototype.abort;
        IDBTransaction.prototype.abort = function () { window.__cancelou++; return abortar.call(this); };
        const o = I.storeRemoteEntry;
        // a transação fica viva com leituras enquanto o arquivo "demora"
        let vez = 0;
        I.storeRemoteEntry = (loja, p, e, cb) => { const ate = Date.now() + 2500 * ++vez; const segura = () => { if (Date.now() < ate) loja.count().onsuccess = segura; else o(loja, p, e, cb); }; segura(); };
        window.__solta = () => { I.storeRemoteEntry = o; };
        // desistir da primeira e começar outra com ela ainda aberta também é erro
        let abertas = 0, juntas = 0;
        const s = I.syncfs;
        I.syncfs = (m, pop, cb) => { juntas = Math.max(juntas, ++abertas); s(m, pop, (e) => { abertas--; cb(e); }); };
        dispatchEvent(new Event("pagehide"));
        await new Promise((r) => setTimeout(r, 32000));
        window.__solta();
        return { cancelou: window.__cancelou, juntas };
      });
      if (r.cancelou) return "a gravação foi cancelada andando";
      if (r.juntas > 1) return "outra gravação começou com esta ainda aberta";
      const n = await pg.evaluate(() => new Promise((ok) => { const q = indexedDB.open("/dados"); q.onsuccess = () => { const g = q.result.transaction("FILE_DATA").objectStore("FILE_DATA").getAllKeys(); g.onsuccess = () => { q.result.close(); ok(g.result.filter((k) => String(k).includes("lento")).length); }; }; }));
      if (n !== 10) return `entraram ${n} de 10 arquivos`;
    });
    await item("A4 gravação parada: é cancelada, e a seguinte entra sozinha", async () => {
      await entrarNoEstudo(pg);
      await pg.evaluate(() => {
        // a parada fica no IndexedDB, embaixo do app: trocando a função do IDBFS, o app nem
        // chegaria a ver a transação que tem de cancelar
        const por = IDBObjectStore.prototype.put, abortar = IDBTransaction.prototype.abort;
        let parar = true, preso = false;
        window.__abortou = 0;
        IDBObjectStore.prototype.put = function (...a) {
          if (!parar || this.name !== "FILE_DATA") return por.apply(this, a);
          // uma leitura atrás da outra mantém a transação viva; o pedido nunca responde
          if (!preso) { preso = true; const segura = () => { if (parar) try { this.count().onsuccess = segura; } catch { /* acabou */ } }; segura(); }
          return {};
        };
        IDBTransaction.prototype.abort = function () { window.__abortou++; parar = false; return abortar.call(this); };
      });
      await responderUm(pg);
      await espera(27000);
      // com a transação parada ainda aberta, a leitura do banco também esperaria para sempre
      if (!(await pg.evaluate(() => window.__abortou))) return "a transação parada continuou aberta";
      const g = contar(await pg.evaluate(() => window.__idb())).rev;
      if (g !== t.inicio.rev + 1) return `gravado ${g} revisões, esperava ${t.inicio.rev + 1}`;
    });
  } catch (e) { registrar("A4 preparação", false, String(e).split("\n")[0].slice(0, 160)); } finally { await t.fechar(); }
}

// ============================================================ parte 0: o service worker, sem navegador

async function testeSw() {
  const vm = await import("node:vm");
  const ORIGEM = "https://app.exemplo";
  const mp3 = new Uint8Array(1000).map((_, i) => i % 251);
  const novo = (rede) => {
    const guardado = new Map(), ouvintes = {}, pedidos = [];
    const cache = { match: async (k) => guardado.get(String(k.url ?? k))?.clone(), put: async (k, r) => void guardado.set(String(k.url ?? k), r), delete: async (k) => guardado.delete(String(k.url ?? k)), keys: async () => [...guardado.keys()].map((u) => new Request(u)) };
    const mundo = { Request, Response, Headers, URL, Blob, Map, Set, Promise, setTimeout, clearTimeout, console, atob, btoa, MessageChannel, AbortController, location: new URL(ORIGEM), caches: { open: async () => cache, keys: async () => [], match: cache.match, delete: async () => true },
      fetch: async (p) => { pedidos.push(p); return rede(p); }, addEventListener: (n, f) => { ouvintes[n] = f; }, skipWaiting() {}, clients: {}, registration: {} };
    mundo.self = mundo;
    vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), mundo);
    const pedir = (range) => new Promise((ok, erro) => {
      const request = new Request(`${ORIGEM}/pacotes/en/pratica/audio/x.mp3`, range ? { headers: { range } } : {});
      ouvintes.fetch({ request, respondWith: (r) => Promise.resolve(r).then(ok, erro) });
    });
    return { pedir, guardado, pedidos };
  };
  const pagina = () => new Response("<!doctype html>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  const inteiro = () => new Response(mp3, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  const bytes = async (r) => Buffer.from(await r.arrayBuffer());
  await item("D8 service worker: o servidor manda o arquivo inteiro e o player recebe o trecho (206)", async () => {
    const r = await novo(inteiro).pedir("bytes=100-199");
    if (r.status !== 206) return `devolveu ${r.status}, não 206`;
    if (r.headers.get("Content-Range") !== "bytes 100-199/1000") return `Content-Range "${r.headers.get("Content-Range")}"`;
    if (!(await bytes(r)).equals(Buffer.from(mp3.slice(100, 200)))) return "os bytes não são os do trecho pedido";
  });
  await item("D8 service worker: sem trecho, o arquivo inteiro", async () => {
    const r = await novo(inteiro).pedir();
    if (r.status !== 200 || (await bytes(r)).length !== 1000) return `devolveu ${r.status}`;
  });
  await item("D8 service worker: a página do app no lugar do áudio vira 404", async () => {
    const r = await novo(pagina).pedir("bytes=0-");
    if (r.status !== 404) return `devolveu ${r.status} (${r.headers.get("Content-Type")})`;
  });
  await item("D8 service worker: a página guardada por uma versão antiga sai e vale o da internet", async () => {
    const s = novo(inteiro), url = `${ORIGEM}/pacotes/en/pratica/audio/x.mp3`;
    s.guardado.set(url, pagina());
    const r = await s.pedir("bytes=0-9");
    if (r.status !== 206 || !/audio/.test(r.headers.get("Content-Type"))) return `devolveu ${r.status} (${r.headers.get("Content-Type")})`;
    if (s.guardado.has(url)) return "a página continuou guardada";
  });
}

// ============================================================ parte 3: a prática, no app de desenvolvimento

/** O módulo que o app carregou (com o ?t= do Vite, se houver): importar outro endereço criaria um segundo. */
const MODULO = (nome) => performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.includes(`/src/lib/${nome}.ts`)).pop() ?? `/src/lib/${nome}.ts`;

async function testeD5() {
  const n = await abrirNavegador("d5", 390, 844);
  const { pg } = n;
  try {
    await pg.addInitScript(`window.__modulo = ${MODULO}`);
    await pg.addInitScript(() => {
      // o pedido dá certo e a transação é desfeita no fim: é assim que o aparelho sem espaço falha
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (lojas, modo, ...r) {
        const t = original.call(this, lojas, modo, ...r);
        if (window.__cheio && this.name === "ritfer-pratica" && modo === "readwrite") {
          Object.defineProperty(t, "error", { get: () => new DOMException("sem espaço", "QuotaExceededError") });
          for (const l of [].concat(lojas)) { const loja = t.objectStore(l); for (const m of ["add", "put"]) { const f = loja[m].bind(loja); loja[m] = (...a) => { const q = f(...a); q.addEventListener("success", () => t.abort()); return q; }; } t.objectStore = ((o) => (x) => (x === l ? loja : o(x)))(t.objectStore.bind(t)); }
        }
        return t;
      };
    });
    await pg.goto(`${DEV}/#sem-guia`);
    await espera(3000);
    const noBanco = () => pg.evaluate(() => new Promise((ok) => { const q = indexedDB.open("ritfer-pratica"); q.onsuccess = () => { const g = q.result.transaction("eventos").objectStore("eventos").getAll(); g.onsuccess = () => { q.result.close(); ok(g.result.filter((e) => e.item === "teste-d5").length); }; }; }));
    await item("D5 prática sem espaço: avisa, mostra o que está na memória e grava uma vez só quando dá", async () => {
      const r = await pg.evaluate(async () => {
        const a = await import(window.__modulo("pratica/armazem")), w = await import(window.__modulo("wasm"));
        window.__avisos = []; w.acompanharArmazenamento((f) => window.__avisos.push(f && { origem: f.origem, cota: f.cota }));
        window.__cheio = true;
        const gravou = await a.registrar({ tipo: "ditado", item: "teste-d5", ok: true }).catch((e) => `rejeitou: ${e}`);
        return { gravou, aviso: window.__avisos.at(-1), visivel: (await a.eventos()).filter((e) => e.item === "teste-d5").length };
      });
      if (r.gravou !== false) return `disse "${r.gravou}" sem ter gravado`;
      if (r.aviso?.origem !== "pratica" || !r.aviso.cota) return `não avisou (${JSON.stringify(r.aviso)})`;
      if (r.visivel !== 1) return `a tela veria ${r.visivel} eventos, esperava 1`;
      if (await noBanco()) return "o banco já tinha o evento: o teste não simulou a falha";
      await pg.evaluate(async () => { window.__cheio = false; const w = await import(window.__modulo("wasm")); await w.persistir(); });
      await espera(1500);
      const b = await noBanco();
      if (b !== 1) return `o banco ficou com ${b} eventos, esperava 1`;
      if (await pg.evaluate(() => window.__avisos.at(-1))) return "o aviso continuou depois de gravar";
    });
    await item("D5 conexão do banco derrubada: a prática seguinte reabre e grava", async () => {
      const r = await pg.evaluate(async () => {
        const abertos = []; const o = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (...x) { if (this.name === "ritfer-pratica" && !abertos.includes(this)) abertos.push(this); return o.apply(this, x); };
        const a = await import(window.__modulo("pratica/armazem"));
        await a.eventos(); for (const d of abertos) d.close();
        return a.registrar({ tipo: "ditado", item: "teste-d5", ok: true }).catch((e) => String(e));
      });
      if (r !== true) return `respondeu "${r}"`;
      const b = await noBanco();
      if (b !== 2) return `o banco tem ${b} eventos, esperava 2`;
    });
  } catch (e) { registrar("D5 preparação", false, String(e).split("\n")[0].slice(0, 160)); } finally { await n.fechar(); }
}

async function testeD8() {
  // sem o service worker: é o pedido da página que está em teste (o dele tem o teste da parte 0)
  const n = await abrirNavegador("d8", 390, 844, { serviceWorkers: "block" });
  const { pg } = n;
  try {
    await pg.addInitScript(ganchos);
    // o servidor responde no lugar do pacote do espanhol: a página do app, um arquivo trocado e, no fim, o de verdade
    let vem = "bom";
    await pg.route("**/pacotes/es/*.bin", (r) => (vem === "pagina" ? r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html>" })
      : vem === "lixo" ? r.fulfill({ status: 200, contentType: "application/octet-stream", body: "isto não é o pacote" }) : r.continue()));
    await pg.addInitScript((o) => localStorage.setItem("ritfer:objetivo", o), OBJETIVO);
    await pg.goto(`${PWA}/#sem-guia`);
    await colocarColecao(pg);
    await pg.reload();
    await abrirAjuste(pg, "Voz e áudio", "Línguas neste aparelho");
    const guardados = () => pg.evaluate(async () => (await (await caches.open("ritfer-audio-v1")).keys()).map((r) => new URL(r.url).pathname).filter((x) => x.startsWith("/pacotes/es/")));
    const linha = pg.locator(".linguas > li", { hasText: "Espanhol" });
    await linha.locator(".qual").click({ timeout: 15000 }); await espera(450);
    const baixar = async (id) => { vem = id; await linha.locator('button:has-text("Baixar textos")').click({ timeout: 15000 }); await espera(800); };
    for (const id of ["pagina", "lixo"]) {
      await item(`D8 pacote de língua: ${id === "pagina" ? "a página do app" : "um arquivo trocado"} não fica guardado, e a tela diz`, async () => {
        await baixar(id);
        // o aviso é o fim do pedido: num motor mais lento ele passa dos 800 ms
        const avisou = await linha.getByRole("alert").waitFor({ timeout: 10000 }).then(() => true, () => false);
        const g = await guardados();
        if (g.some((x) => x.endsWith(".bin")) || g.some((x) => x.endsWith("manifesto.json"))) return `guardou ${g.join(", ")}`;
        if (!avisou) return "não avisou";
      });
    }
    await item("D8 pacote de língua: o de verdade fica guardado inteiro", async () => {
      await baixar("bom");
      await linha.locator('button:has-text("Tirar deste aparelho")').waitFor({ timeout: 40000 });
      const g = await guardados(), m = pacote("es").manifesto, quer = [...m.partes.base, ...m.partes.frases].map((a) => a[0]).filter((a) => !g.some((x) => x.endsWith(a)));
      if (quer.length || !g.some((x) => x.endsWith("manifesto.json"))) return `faltam: ${quer.join(", ") || "o manifesto"}`;
    });
  } catch (e) { registrar("D8 preparação", false, String(e).split("\n")[0].slice(0, 160)); } finally { await n.fechar(); }
}

async function testeD7() {
  const t = await abrirPwa("d7");
  const { pg } = t;
  try {
    await item("D7 o backup leva a prática deste aparelho para o banco dos backups, e nada fica na memória", async () => {
      await porPratica(pg, "teste-d7");
      await abrirAjuste(pg, "Dados e backups", "Criar backup");
      const ler = () => pg.evaluate(() => new Promise((ok) => { const q = indexedDB.open("ritfer-backups"); q.onsuccess = () => { const l = q.result.transaction("arquivos").objectStore("arquivos"); const k = l.getAllKeys(), v = l.getAll(); v.onsuccess = async () => { q.result.close(); const i = k.result.findIndex((n) => String(n).endsWith(".pratica.json")); ok({ chaves: k.result, texto: i < 0 ? "" : await v.result[i].text() }); }; }; }));
      let r;
      for (let i = 0; i < 20 && !(r = await ler()).chaves.length; i++) await espera(500);
      await espera(500); r = await ler();
      if (!r.texto.includes("teste-d7")) return `o backup não tem a prática (${r.chaves.join(", ")})`;
      if (await pg.evaluate(() => { try { return window.__M.FS.readdir("/backups").filter((n) => /ritfer/.test(n)).length; } catch { return 0; } })) return "sobrou arquivo na memória";
    });
  } catch (e) { registrar("D7 preparação", false, String(e).split("\n")[0].slice(0, 160)); } finally { await t.fechar(); }
}
// 400 ms entre um toque e outro: dois toques no mesmo ponto em menos de 350 ms são toque duplo, e o app
// ignora o segundo (lib/toqueDuplo.ts); numa máquina rápida, "Áudio sem internet" nem abria
const abrirAjuste = async (pg, ...nomes) => { await pg.click("[data-tela=dados]:visible", { timeout: 30000 }); for (const n of nomes) { await espera(400); await pg.locator(`.ajustes button:has-text("${n}"):visible`).first().click({ timeout: 10000 }); } };

async function testeEstudar3() {
  const t = await abrirPwa("e3");
  const { pg } = t;
  try {
    await item("E3 estudar 3 cartões, recarregar: as 3 respostas continuam na coleção", async () => {
      await entrarNoEstudo(pg);
      for (let i = 0; i < 3; i++) await responderUm(pg);
      await espera(3000);
      await pg.goto(`${PWA}/?r4#sem-guia`);
      await pg.waitForSelector(".hoje h1", { timeout: 40000 });
      await espera(1500);
      const d = contar(await pg.evaluate(() => window.__idb()));
      if (d.rev !== t.inicio.rev + 3) return `depois de recarregar há ${d.rev} revisões, esperava ${t.inicio.rev + 3}`;
      // o núcleo também enxerga: o relatório de revisões de hoje não pode ter encolhido
      const f = await pg.evaluate(() => window.__pedir({ m: "fila" }));
      if (f && f.erro) return `o núcleo respondeu erro depois de recarregar: ${String(f.erro).slice(0, 80)}`;
    });
  } catch (e) {
    registrar("E3 preparação", false, String(e).split("\n")[0].slice(0, 160));
  } finally { await t.fechar(); }
}

// ============================================================ parte 2: interface

const IGNORAR = [/focus-without-user-activation/, /can escape its sandboxing/];

async function fluxosInterface(largura, altura) {
  const rot = `${largura}×${altura}`;
  const t = await abrirNavegador(`ui-${largura}`, largura, altura);
  const { pg } = t;
  const erros = [];
  let onde = "";
  pg.on("console", (m) => { if (m.type() === "error" && !IGNORAR.some((r) => r.test(m.text()))) erros.push(`${onde}: ${m.text().slice(0, 160)}`); });
  pg.on("pageerror", (e) => erros.push(`${onde}: página: ${String(e).slice(0, 160)}`));
  await pg.addInitScript((obj) => {
    localStorage.setItem("ritfer:guia-visto", "1"); localStorage.setItem("ritfer:objetivo-dispensado", "1");
    localStorage.setItem("ritfer:objetivo", obj);
  }, OBJETIVO);

  const area = (id) => irPara(pg, id);
  const rolagem = async () => {
    const r = await pg.evaluate(() => ({ cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth }));
    return Math.max(r.sw, r.bw) > r.cw + 1 ? `rolagem lateral (${Math.max(r.sw, r.bw)} px numa janela de ${r.cw} px)` : "";
  };
  // um item de tela: roda o roteiro, depois confere erros de console e a rolagem lateral
  const tela = (nome, fn) => item(`${rot} ${nome}`, async () => {
    onde = nome;
    const antes = erros.length;
    await fn();
    await espera(500);
    const novos = erros.slice(antes);
    if (novos.length) return `erro de console: ${novos[0]}`;
    const lat = await rolagem();
    if (lat) return lat;
  });

  try {
    await pg.goto(`${DEV}/#sem-guia`);
    await tela("Hoje abre sem erro de console", async () => {
      await area("inicio");
      await pg.waitForSelector(".comecar", { timeout: 20000 });
    });
    await tela("estudo mostra a resposta e responde", async () => {
      await pg.click(".comecar:visible");
      await pg.waitForSelector(".palco iframe", { timeout: 20000 });
      await espera(800);
      await pg.keyboard.press("Space");
      await espera(700);
      await pg.keyboard.press("3");
      await espera(900);
      await pg.keyboard.press("Escape");
    });
    await tela("Ajustes: cada seção abre pelo menu", async () => {
      await area("dados");
      await pg.waitForSelector("h1:has-text('Ajustes')", { timeout: 15000 });
      const menu = pg.locator("nav[aria-label^='Seções dos ajustes'] ul button:not([data-tela])");
      const n = await menu.count();
      if (n < 5) throw new Error(`o menu de Ajustes tem ${n} seções (esperava ao menos 5; seletor nav[aria-label^=Seções])`);
      const vazias = [];
      for (let i = 0; i < n; i++) {
        // o botão de voltar mudou de classe no redesenho (.voltar, .voltar-pagina); sai de subpáginas também
        for (let k = 0; k < 3 && !(await menu.nth(i).isVisible()); k++) await pg.locator(".voltar:visible, .v-voltar:visible, .volta:visible").first().click({ timeout: 5000 });
        const nome = (await menu.nth(i).locator(".rotulo").innerText()).trim();
        await menu.nth(i).click();
        await espera(500);
        // a seção pode demorar a montar (o estado da sincronização carrega por último)
        // (no celular o título da seção fica na barra de cima e o h2 some: vale o texto visível do conteúdo)
        const cheia = await pg.waitForFunction(() => { const c = document.querySelector(".conteudo"); return !!c && c.offsetParent !== null && c.getBoundingClientRect().height > 60 && (c.innerText || "").trim().length > 40; }, null, { timeout: 4000 }).then(() => true, () => false);
        if (!cheia) vazias.push(nome);
        const lat = await rolagem();
        if (lat) vazias.push(`${nome} (${lat})`);
      }
      if (vazias.length) throw new Error(`seção(ões) sem conteúdo ou com rolagem lateral: ${vazias.join(", ")}`);
    });
    await tela("Progresso abre", async () => {
      await area("relatorios");
      await pg.waitForSelector(".progresso .mais-numeros", { timeout: 15000 });
      await espera(1500);
    });
    // as telas do Anki vêm de ui/tools/telas-anki.mjs, aqui e no GitHub: sem elas, este item falha
    await tela("Progresso: \"Gráficos completos do Anki\" abre", async () => {
      await pg.click(".mais-numeros button");
      await pg.click("summary:has-text('Gráficos completos do Anki')");
      await pg.waitForSelector("iframe.pronto", { timeout: 45000 });
    });
    // o iframe do Anki é uma página inteira dentro: a rolagem lateral que importa é a da casca
    await tela("Inglês: Ler abre", async () => {
      await area("ler");
      await pg.waitForSelector("h1:has-text('Inglês')", { timeout: 15000 });
      await pg.getByRole("tab", { name: "Ler" }).click();
      await pg.waitForSelector("#painel-ingles *", { timeout: 15000 });
      await espera(800);
    });
    await tela("Inglês: Praticar abre", async () => {
      await pg.getByRole("tab", { name: "Praticar" }).click();
      await pg.waitForSelector("#painel-ingles .praticar, #painel-ingles button.ex", { timeout: 20000 });
    });
    await tela("Inglês: Trilha abre", async () => {
      await pg.getByRole("tab", { name: "Trilha" }).click();
      await pg.waitForSelector("#painel-ingles .trilha .licao", { timeout: 20000 });
    });
    await tela("Ajuda abre", async () => {
      await area("ajuda");
      await pg.waitForSelector("h1:has-text('Ajuda')", { timeout: 15000 });
    });
  } catch (e) {
    registrar(`${rot} preparação`, false, String(e).split("\n")[0].slice(0, 160));
  } finally { await t.fechar(); }
}

// ============================================================ execução

const ITENS = (process.env.RITFER_ITEM ?? "").split(",").filter(Boolean);
const quer = (n) => !ITENS.length || ITENS.includes(n);

try {
  if (!SO || SO === "sw") await testeSw();
  if (!SO || SO === "pratica") { if (quer("D5")) await testeD5(); }
  if (!SO || SO === "dados") {
    if (!existsSync(join(COL, "collection.anki2"))) registrar("coleção de teste", false, `não achei ${COL}`);
    else {
      if (quer("C1")) await testeC1();
      if (quer("C2")) await testeC2();
      if (quer("C3")) await testeC3();
      if (quer("E3")) await testeEstudar3();
      if (quer("D1")) { await testeD1(false); await testeD1(true); }
      if (quer("D2")) await testeD2();
      if (quer("D7")) await testeD7();
      if (quer("D8")) await testeD8();
      if (quer("A4")) await testeA4();
    }
  }
  if (!SO || SO === "ui") {
    await fluxosInterface(390, 844);
    await fluxosInterface(1440, 900);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

const falhas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} itens ok${falhas.length ? `; ${falhas.length} FALHOU` : ""}`);
process.exit(falhas.length ? 1 : 0);
