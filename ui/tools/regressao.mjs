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
// Parte 2, interface no app de desenvolvimento, em 390×844 e 1440×900.
// Os seletores são os estáveis (data-tela, papéis ARIA, títulos); se um quebrar por mudança de
// interface, o item vem marcado "seletor" para não se confundir com defeito de dados.
import { motor } from "./motor.mjs";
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

const abrirNavegador = async (nome, largura, altura) => {
  const perfil = join(TMP, `perfil-${nome}`);
  rmSync(perfil, { recursive: true, force: true });
  const ctx = await motor.launchPersistentContext(perfil, { viewport: { width: largura, height: altura }, colorScheme: "dark" });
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
    const abrir = indexedDB.open.bind(indexedDB);
    let feito = false;
    indexedDB.open = function (n, v) {
      if (!feito && n === "/dados") {
        feito = true;
        const req = {};
        setTimeout(() => { req.error = new DOMException("falha simulada", "UnknownError"); req.onerror && req.onerror({ target: req, preventDefault() {} }); }, 10);
        return req;
      }
      return abrir(n, v);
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
  try {
    const db = new DatabaseSync(join(dir, "c.db"));
    const r = { rev: db.prepare("select count(*) n from revlog").get().n, cart: db.prepare("select count(*) n from cards").get().n };
    db.close();
    return r;
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

// perfil novo + coleção de teste gravada no IndexedDB e a página reaberta
const abrirPwa = async (nome) => {
  const n = await abrirNavegador(nome, 390, 844);
  const { pg } = n;
  pg.on("pageerror", () => {});
  await pg.addInitScript(ganchos);
  await pg.goto(`${PWA}/#sem-guia`);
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
  await pg.goto(`${PWA}/?r#sem-guia`);
  await pg.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
  await espera(1500);
  const inicio = contar(await pg.evaluate(() => window.__idb()));
  return { ...n, inicio };
};

// responde um cartão do baralho Frases (ou do que a fila trouxer)
const responderUm = async (pg) => {
  await pg.click('button:has-text("Mostrar")', { timeout: 15000 });
  await pg.click('button:has-text("Bom")', { timeout: 15000 });
  await espera(600);
};
const entrarNoEstudo = async (pg) => {
  const f = pg.locator('button:has-text("Frases")').first();
  if (await f.count()) await f.click();
  else await pg.click(".comecar:visible");
  await pg.waitForSelector('button:has-text("Mostrar")', { timeout: 15000 });
};

async function testeC1() {
  // a corrida: segura a lista do IndexedDB, fecha e reabre a coleção (backup) e responde de novo no meio
  const rodar = async (controle) => {
    const t = await abrirPwa(controle ? "c1v" : "c1");
    try {
      if (controle) {
        // a ordem ANTIGA (reconcile a partir da lista lida antes), que perde a revisão do meio
        await t.pg.evaluate(() => { const I = window.__M.IDBFS; I.syncfs = (m, pop, cb) => I.getLocalSet(m, (e, l) => e ? cb(e) : I.getRemoteSet(m, (e2, r) => e2 ? cb(e2) : I.reconcile(pop ? r : l, pop ? l : r, cb))); });
      }
      const r = await t.pg.evaluate(async () => {
        const M = window.__M, I = M.IDBFS;
        const f1 = await window.__pedir({ m: "fila" });
        await window.__pedir({ m: "responder", card_id: f1.cartao.id, nota: 3, tempo_ms: 4000 });
        let soltar; const segurado = new Promise((s) => (soltar = s));
        const orig = I.getRemoteSet;
        I.getRemoteSet = (mount, cb) => { I.getRemoteSet = orig; orig(mount, (e, rem) => { segurado.then(() => cb(e, rem)); }); };
        const p1 = new Promise((ok) => M.FS.syncfs(false, (e) => ok(e ? String(e) : "ok")));
        const bk = await window.__pedir({ m: "backup_criar" });
        const f2 = await window.__pedir({ m: "fila" });
        await window.__pedir({ m: "responder", card_id: f2.cartao.id, nota: 3, tempo_ms: 4000 });
        soltar();
        return { gravacao: await p1, backup: bk.nome || bk.erro, mem: await window.__memoria(), idb: await window.__idb() };
      });
      return { mem: contar(r.mem).rev, idb: contar(r.idb).rev, inicio: t.inicio.rev, gravacao: r.gravacao };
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
      await pg.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
      const d = contar(await pg.evaluate(() => window.__idb()));
      if (d.cart !== t.inicio.cart) return `${d.cart} cartões, tinha ${t.inicio.cart}`;
    });
  } catch (e) {
    registrar("C3 preparação", false, String(e).split("\n")[0].slice(0, 160));
  } finally { await t.fechar(); }
}

async function testeEstudar3() {
  const t = await abrirPwa("e3");
  const { pg } = t;
  try {
    await item("E3 estudar 3 cartões, recarregar: as 3 respostas continuam na coleção", async () => {
      await entrarNoEstudo(pg);
      for (let i = 0; i < 3; i++) await responderUm(pg);
      await espera(3000);
      await pg.goto(`${PWA}/?r4#sem-guia`);
      await pg.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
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

  const area = (id) => pg.click(`[data-tela=${id}]:visible`, { timeout: 10000 });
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
      const menu = pg.locator("nav[aria-label='Seções dos ajustes'] ul button");
      const n = await menu.count();
      if (n < 5) throw new Error(`o menu de Ajustes tem ${n} seções (esperava ao menos 5; seletor nav[aria-label])`);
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
    // as telas do Anki (ui/public/anki-web) não estão no repositório: no GitHub, este item não existe
    if (!existsSync(join(import.meta.dirname, "..", "public", "anki-web"))) console.log("pulado Progresso: \"Gráficos completos do Anki\" (sem as telas do Anki nesta montagem)");
    else await tela("Progresso: \"Gráficos completos do Anki\" abre", async () => {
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
      await pg.waitForSelector("#painel-ingles .caps, #painel-ingles .passo", { timeout: 20000 });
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

try {
  if (SO !== "ui") {
    if (!existsSync(join(COL, "collection.anki2"))) registrar("coleção de teste", false, `não achei ${COL}`);
    else {
      await testeC1();
      await testeC2();
      await testeC3();
      await testeEstudar3();
    }
  }
  if (SO !== "dados") {
    await fluxosInterface(390, 844);
    await fluxosInterface(1440, 900);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

const falhas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} itens ok${falhas.length ? `; ${falhas.length} FALHOU` : ""}`);
process.exit(falhas.length ? 1 : 0);
