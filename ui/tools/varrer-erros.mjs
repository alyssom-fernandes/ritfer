// Ritfer: percorre as telas e junta os erros de console, os erros da página e os pedidos que
// falharam. Serve para o navegador (o Vite com o servidor_dev, ou o PWA) e para o app Windows, pelo
// WebView2 aberto com WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333.
// Também confere o clique numa barra dos gráficos do Anki, que deve abrir a busca de cartões.
// Uso: node tools/varrer-erros.mjs URL            (ex.: http://127.0.0.1:5173/)
//      node tools/varrer-erros.mjs cdp:9333        (o app, já aberto com uma CÓPIA da coleção)
//      RITFER_IMPORTAR=copia.colpkg node tools/varrer-erros.mjs http://localhost:8443/   (o PWA, perfil limpo)
//      RITFER_SO="baralhos|consultar" … só esses passos
// Sai com código 1 se achar algum erro.
import { folhaDoBaralho, irPara, irParaMaterias } from "./ir.mjs";
import { chromium } from "playwright-core";
import { motor } from "./motor.mjs";
import { join } from "node:path";

const alvo = process.argv[2] ?? "http://127.0.0.1:5173/";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let navegador, pg;
if (alvo.startsWith("cdp:")) {
  navegador = await chromium.connectOverCDP(`http://127.0.0.1:${alvo.slice(4)}`);
  pg = navegador.contexts()[0].pages()[0];
  // janela de verdade não tem tamanho emulado: os ajudantes perguntam por ele
  const janela = await pg.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  if (!pg.viewportSize()) pg.viewportSize = () => janela;
} else {
  navegador = await motor.launch();
  pg = await (await navegador.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await pg.goto(alvo + "#sem-guia");
}

const erros = [];
let onde = "início";
// o aviso do sandbox do iframe e o foco sem gesto do usuário (o título da área, ao trocar de área)
// são avisos do navegador, não erros do app
// o Playwright tenta pôr o preparo do teste também no quadro do cartão, que não roda código
const ignorar = [...(alvo.startsWith("cdp:") ? [] : [/Blocked script execution in 'about:srcdoc'/]), /focus-without-user-activation/, /can escape its sandboxing/];
pg.on("console", (m) => {
  if (m.type() !== "error") return;
  if (ignorar.some((r) => r.test(m.text()))) return;
  erros.push(`[${onde}] console: ${m.text().slice(0, 300)}`);
});
pg.on("pageerror", (e) => erros.push(`[${onde}] página: ${String(e).slice(0, 300)}`));
pg.on("response", (r) => {
  if (r.status() >= 400) erros.push(`[${onde}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 200)}`);
});
pg.on("requestfailed", (r) => {
  const motivo = r.failure()?.errorText ?? "";
  if (/ERR_ABORTED/.test(motivo)) return; // navegação trocada no meio, áudio interrompido
  erros.push(`[${onde}] falhou: ${r.url().slice(0, 200)} ${motivo}`);
});

// os pedidos ao núcleo ainda sem resposta (para explicar uma tela presa em "carregando")
const pendentes = new Map();
pg.on("request", (r) => { if (r.url().endsWith("/ritfer")) pendentes.set(r, `${onde}: ${r.postData()?.slice(0, 80)}`); });
pg.on("requestfinished", (r) => pendentes.delete(r));
pg.on("requestfailed", (r) => pendentes.delete(r));

const passo = async (nome, fn) => {
  if (process.env.RITFER_SO && !new RegExp(process.env.RITFER_SO).test(nome)) return;
  onde = nome;
  try {
    await fn();
  } catch (e) {
    erros.push(`[${nome}] o roteiro não conseguiu: ${String(e).split("\n")[0].slice(0, 200)}`);
    if (pendentes.size) erros.push(`[${nome}] pedidos sem resposta: ${[...pendentes.values()].join(" | ")}`);
    if (process.env.RITFER_FOTO_FALHA) console.log(`[${nome}] main:`, await pg.evaluate(() => document.querySelector("main")?.outerHTML.slice(0, 600)).catch(() => "?"));
    // sem ":" no nome: no Windows ele vira um fluxo escondido do arquivo, e a foto some
    if (process.env.RITFER_FOTO_FALHA) await pg.screenshot({ path: join(process.env.RITFER_FOTO_FALHA, `falha-${nome.replace(/[^\p{L}\d-]+/gu, "-")}.png`) }).catch(() => {});
  }
  await espera(700);
};
const area = (id) => irPara(pg, id);
// visual Virada: a busca de cartões é uma tela própria, aberta pelo campo falso de Baralhos
const BUSCA = "input.v-busca";
// sai de subpáginas (leitor, busca, exercício) até `alvo` aparecer; as barras somem dentro delas
const voltarAte = async (alvo) => {
  for (let k = 0; k < 4 && !(await pg.locator(alvo).first().isVisible().catch(() => false)); k++) {
    await pg.locator(".v-voltar:visible, .v-ex .volta:visible, .topo-busca .volta:visible, .mesa-leitura .cab > button:first-child:visible").first().click({ timeout: 5000 });
    await espera(600);
  }
};
const comeca = (t) => new RegExp("^" + t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));

await passo("abrir", async () => {
  await pg.evaluate(() => { localStorage.setItem("ritfer:guia-visto", "1"); localStorage.setItem("ritfer:objetivo-dispensado", "1"); });
  await pg.reload();
  await espera(4000);
  // PWA sem coleção: importa a CÓPIA indicada em RITFER_IMPORTAR (um .colpkg)
  const seletor = pg.locator("input[type=file][accept='.colpkg']");
  if (process.env.RITFER_IMPORTAR && (await seletor.count())) {
    await seletor.setInputFiles(process.env.RITFER_IMPORTAR);
    await pg.waitForSelector("[data-tela=inicio]:visible", { timeout: 60000 });
    await espera(2000);
  }
  await pg.keyboard.press("Escape");
});
await passo("hoje", async () => { await area("inicio"); await pg.waitForSelector(".comecar", { timeout: 15000 }); });
await passo("estudo", async () => {
  await pg.click(".comecar");
  await pg.waitForSelector(".palco iframe", { timeout: 15000 });
  await pg.keyboard.press("Space");
  await espera(500);
  // a frase nova com a palavra do cartão (fora do FSRS) e a lista de atalhos
  await pg.keyboard.press("f");
  await espera(800);
  await pg.keyboard.press("?");
  await pg.waitForSelector(".atalhos-caixa", { timeout: 3000 });
  await pg.keyboard.press("Escape");
  await pg.keyboard.press("3");
  await espera(800);
  await pg.keyboard.press("Escape");
});
await passo("ler", async () => {
  await area("ler");
  await pg.click("#aba-ingles-ler");
  await pg.waitForSelector("button.texto", { timeout: 20000 });
  await pg.click("button.texto");
  await pg.waitForSelector(".corpo button", { timeout: 15000 });
  await pg.click(".corpo button");
  await espera(800);
  if (await pg.locator("button:has-text('Ver depois')").count()) await pg.click("button:has-text('Ver depois')");
  // a letra e o espaço do leitor, numa folha
  await pg.click("button.aa");
  await pg.click("button[aria-label='Letra maior']");
  await pg.keyboard.press("Escape");
  await espera(400);
});
// a prática: cada exercício abre, faz a primeira escolha e volta ao painel
const EXERCICIOS = ["Ditado", "Tocar o que ouviu", "Palavras fracas", "Fala conectada", "Sons parecidos", "Reconstruir", "Rádio",
  "Contrastes para brasileiros", "Transformar e corrigir", "Escada de produção", "Do português de volta", "Escrever", "Diálogos",
  "Situações", "Falar três vezes", "Falar sem modelo", "Acento dos cognatos", "Destaques que voltam", "Histórias com perguntas",
  "Lição do seu material", "Vídeo com legenda", "Palavras guardadas", "Revisão por tema", "Perfil de pronúncia",
  "Banco de erros", "Nivelamento"];
const PAINEL = ".v-pagina.praticar";
await passo("praticar", async () => {
  // o leitor esconde as abas: volta à biblioteca antes
  await voltarAte("#aba-ingles-praticar");
  await pg.click("#aba-ingles-praticar");
  await pg.waitForSelector(PAINEL, { timeout: 10000 });
});
for (const ex of EXERCICIOS) {
  await passo(`praticar: ${ex}`, async () => {
    // pelo começo do nome: "Escrever" não pega outro exercício que fale em escrever
    await pg.locator("button.ex").filter({ hasText: comeca(ex) }).first().click();
    await espera(1500);
    // o primeiro botão à vista: alguns ficam dentro de partes fechadas
    const primeiro = pg.locator(".coluna-ex button:not([disabled]):visible").first();
    if (await primeiro.count()) { await primeiro.click(); await espera(1500); }
    if (ex === "Escrever") {
      await pg.fill("textarea.folha", "I have 30 years and I live here since 5 years. She don't like it.");
      await espera(500);
      const marcas = await pg.locator(".marcas li").count();
      if (marcas < 3) erros.push(`[praticar: Escrever] esperava ao menos 3 marcas, vieram ${marcas}`);
    }
    await voltarAte(PAINEL);
    if (!(await pg.locator(PAINEL).count())) throw new Error("não voltou ao painel da prática");
  });
}
await passo("trilha", async () => {
  await voltarAte("#aba-ingles-trilha");
  await pg.click("#aba-ingles-trilha");
  await pg.waitForSelector(".trilha .licao", { timeout: 10000 });
  if (await pg.locator(".escolher > summary").count()) await pg.click(".escolher > summary");
  await pg.click(".trilha .passos button >> nth=0");
  await espera(1500);
  // o passo abre um exercício, que esconde as abas: sai pelo "voltar" dele
  await voltarAte("#aba-ingles-trilha");
  await pg.click("#aba-ingles-trilha");
  await espera(800);
});
await passo("baralhos", async () => {
  await voltarAte("[data-tela=baralhos]");
  await area("baralhos");
  await pg.waitForSelector("button.baralho", { timeout: 15000 });
  await pg.click(".v-busca.falsa");
  await pg.waitForSelector(BUSCA, { timeout: 5000 });
  await pg.fill(BUSCA, "deck:*");
  await pg.keyboard.press("Enter");
  await espera(800);
});
await passo("consultar", async () => {
  // Consultar fica na folha de cada baralho
  await irParaMaterias(pg);
  const materia = (await pg.locator(".baralhos.raiz .baralho .nome").first().evaluate((e) => e.firstChild.textContent));
  // na matéria com assuntos, Consultar é de cada assunto
  await pg.locator(".baralhos.raiz .baralho").first().click(); await espera(600);
  if (await pg.locator("#aba-ingles-cartoes").count()) { await pg.click("#aba-ingles-cartoes"); await espera(600); }
  const assunto = pg.locator(".coluna .assunto:visible, .fita button:visible");
  const nome = (await assunto.count()) ? await assunto.last().evaluate((e) => e.firstElementChild?.textContent ?? e.textContent) : null;
  await folhaDoBaralho(pg, (nome ?? materia).trim(), nome ? materia.trim() : undefined);
  await pg.click("dialog.folha[open] button:has-text('Consultar os cartões')");
  await pg.waitForSelector(".consultar .palco iframe", { timeout: 15000 });
  await pg.keyboard.press("Space");
  await espera(500);
  await pg.keyboard.press("ArrowRight");
  await espera(500);
  await pg.keyboard.press("Escape");
  await pg.waitForSelector(".consultar", { state: "detached", timeout: 5000 });
});
await passo("oclusao", async () => {
  await irParaMaterias(pg);
  await pg.click("button:has-text('Cartão com imagem'):visible");
  await pg.waitForSelector("h1:has-text('Cartão com imagem')", { timeout: 5000 });
  await pg.locator(".v-voltar:visible").first().click();
  await pg.waitForSelector(".baralhos.raiz", { timeout: 5000 });
});
await passo("novo-cartao", async () => {
  await pg.click("[data-acao=novo]:visible");
  await pg.waitForSelector("dialog[open]:has(h1, h2, [role=tablist])", { timeout: 5000 });
  await pg.keyboard.press("Escape");
  await pg.waitForSelector("dialog[open]", { state: "detached", timeout: 5000 });
});
await passo("relatorios", async () => {
  await area("relatorios");
  await espera(2500);
});
let busca = "";
await passo("graficos-anki", async () => {
  // eles moram em "Mais números", numa seção que abre
  await pg.click(".mais-numeros button");
  await pg.click("summary:has-text('Gráficos completos do Anki')");
  await pg.waitForSelector("iframe.pronto", { timeout: 40000 });
  await espera(2000);
  const quadro = pg.frames().find((q) => q.url().includes("/graphs"));
  // uma barra clicável (as colunas de passar o mouse); o clique pede a busca dos cartões dela
  const barra = quadro.locator(".graph-element-clickable").first();
  if (await barra.count()) {
    await barra.scrollIntoViewIfNeeded();
    await barra.click({ force: true });
    await pg.waitForSelector(BUSCA, { timeout: 10000 });
    await espera(800);
    busca = await pg.inputValue(BUSCA);
    if (!busca) erros.push("[graficos-anki] o clique na barra não levou a consulta à busca");
  } else {
    erros.push("[graficos-anki] nenhuma barra clicável achada");
  }
});
await passo("relatorios-de-volta", async () => {
  await voltarAte("[data-tela=relatorios]");
  await area("relatorios");
  await pg.waitForSelector(".progresso h1", { timeout: 10000 });
  await pg.click(".mais-numeros button");
  await pg.click("summary:has(#t-pratica)");
  await espera(1500);
  await pg.keyboard.press("Escape");
});
await passo("ajustes", async () => {
  await area("dados");
  await pg.waitForSelector("h1:has-text('Ajustes')", { timeout: 15000 });
  // uma seção por vez, escolhida no menu
  const menu = pg.locator("nav[aria-label='Seções dos ajustes'] ul button");
  const n = await menu.count();
  if (n < 5) erros.push(`[ajustes] o menu devia ter as seções dos ajustes, tem ${n}`);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3 && !(await menu.nth(i).isVisible()); k++) await pg.locator(".v-voltar:visible").first().click();
    await menu.nth(i).click();
    await espera(400);
    if (!(await pg.evaluate(() => (document.querySelector(".conteudo")?.innerText ?? "").trim().length > 40))) erros.push(`[ajustes] a seção ${i + 1} abriu vazia`);
  }
});
await passo("escuta", async () => {
  await area("inicio");
  await pg.click("button:has-text('Ouvir as revisões')");
  await espera(1200);
  await pg.click("button[role=radio]:has-text('Já revi hoje')");
  await espera(1200);
  await pg.click(".escuta .v-voltar");
  await pg.waitForSelector(".hoje h1", { timeout: 5000 });
});

await navegador.close();
console.log(`clique no gráfico levou à busca: ${busca ? `"${busca}"` : "não"}`);
if (erros.length) {
  console.log(`${erros.length} erro(s):`);
  for (const e of erros) console.log("  " + e);
  process.exit(1);
}
console.log("nenhum erro");
