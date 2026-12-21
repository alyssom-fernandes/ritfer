// Ritfer: criar, editar, mover, etiquetar, suspender, reativar, excluir, desfazer, importar uma
// planilha e mudar as opções de um baralho, pela interface, conferindo cada resultado no núcleo.
// Uso: node tools/regressao-cartoes.mjs [URL do app de desenvolvimento]
// Precisa do Vite e do servidor_dev com uma CÓPIA da coleção: o roteiro muda os cartões dela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { chromium } from "playwright-core";
import { homedir } from "node:os";
import { join } from "node:path";
import { readdirSync } from "node:fs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const base = join(homedir(), "AppData/Local/ms-playwright");
const exe = join(base, readdirSync(base).find((x) => x.startsWith("chromium_headless_shell")), "chrome-headless-shell-win64/chrome-headless-shell.exe");
const pedir = async (corpo) => {
  const r = await (await fetch(`${URL0}/ritfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (r.erro) throw new Error(r.erro);
  return r;
};
const quantos = async (busca) => (await pedir({ m: "buscar", busca, limite: 1 })).total;
const marca = `r${Date.now().toString(36)}`;
const A = `Teste ${marca}`, B = `Outro ${marca}`;

const b = await chromium.launch({ executablePath: exe });
let falhas = 0, feitos = 0;
for (const [w, h] of [[390, 844], [1280, 800]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 720, isMobile: w < 720 });
  p.setDefaultTimeout(8000);
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  const espera = (ms) => p.waitForTimeout(ms);
  const suf = String(w), DA = `${A} ${suf}`, DB = `${B} ${suf}`, palavra = `${marca}${suf}`;
  const item = async (nome, fn) => {
    feitos++;
    try {
      const antes = erros.length;
      const r = await fn();
      if (r) throw new Error(r);
      if (erros.length > antes) throw new Error(`erro de script: ${erros.at(-1)}`);
      console.log(`ok     ${w} ${nome}`);
    } catch (e) { falhas++; console.log(`FALHOU ${w} ${nome}: ${String(e.message ?? e).split("\n")[0].slice(0, 200)}`); }
  };
  const igual = (tem, quer, oque) => (tem === quer ? "" : `${oque}: ${tem}, esperava ${quer}`);
  const buscar = async (q) => {
    if (!(await p.locator(".topo-busca").count())) { await p.click("[data-tela=baralhos]:visible"); await p.click(".falsa"); }
    await p.fill(".v-busca", ""); await p.fill(".v-busca", q); await espera(900);
  };
  const desfazer = async () => { await p.click(".v-aviso button"); await espera(700); };

  await p.goto(`${URL0}/#sem-guia`);
  await p.waitForSelector(".comecar, .em-dia", { timeout: 40000 });

  await item("novo baralho vazio aparece na lista", async () => {
    await p.click("[data-tela=baralhos]:visible");
    await p.click("button:has-text('Novo baralho')");
    await p.fill("dialog input", DA);
    await p.click("dialog button:has-text('Criar baralho')");
    await p.waitForSelector(`.baralho:has-text("${DA}")`);
    return (await p.locator(`.baralho:has-text("${DA}")`).innerText()).includes("Sem cartões ainda") ? "" : "não diz que está sem cartões";
  });
  await item("criar cartão, com a pergunta antes de descartar", async () => {
    await p.click("[data-acao=novo]:visible");
    await p.waitForSelector("dialog select"); await p.selectOption("dialog select", { label: "Frente e verso" });
    await p.fill("#campo-0", `Onde fica ${palavra}?`);
    await p.click("dialog .texto");
    await p.click("button:has-text('Continuar escrevendo')");
    await p.fill("#campo-1", "Bem ali.");
    await p.fill("dialog input[list]", DA);
    await p.click("dialog .acima");
    await p.waitForSelector(".criado");
    await p.fill("#campo-0", `Segundo ${palavra}`); await p.fill("#campo-1", "Dois.");
    await p.click("dialog .acima"); await espera(700);
    await p.click("dialog .texto"); await espera(300);
    return igual(await quantos(`deck:"${DA}"`), 2, "cartões no baralho");
  });
  await item("cartão de lacunas", async () => {
    await p.click("[data-acao=novo]:visible");
    await p.waitForSelector("dialog select");
    await p.selectOption("dialog select", { label: "Lacunas no texto" });
    await p.fill("#campo-0", `A capital ${palavra} Paris`);
    await p.evaluate(() => { const t = document.querySelector("#campo-0"); t.focus(); t.setSelectionRange(t.value.length - 5, t.value.length); });
    await p.click("button:has-text('Lacuna')");
    const v = await p.inputValue("#campo-0");
    if (!v.endsWith("{{c1::Paris}}")) return `o texto ficou ${v}`;
    await p.fill("dialog input[list]", DA);
    await p.click("dialog .acima"); await p.waitForSelector(".criado");
    await p.click("dialog .texto"); await espera(300);
    return igual(await quantos(`deck:"${DA}"`), 3, "cartões no baralho");
  });
  await item("editar pela busca e sublinhar o termo", async () => {
    await buscar(palavra);
    if (!(await p.locator("mark").count())) return "o termo não aparece marcado";
    await p.locator(".achado", { hasText: "Segundo" }).click();
    await p.waitForSelector(".v-escreve textarea");
    await p.locator(".v-escreve textarea").nth(1).fill("Dois e meio.");
    await p.click("dialog .acima"); await espera(900);
    return igual(await quantos(`"Dois e meio." ${palavra}`), 1, "nota editada");
  });
  await item("etiquetar dois e desfazer", async () => {
    await buscar(palavra);
    await p.click(".v-elo:has-text('Selecionar')");
    await p.locator(".achado").nth(0).click(); await p.locator(".achado").nth(1).click();
    await p.click(".lote button:has-text('Etiquetar')"); await p.fill("dialog input", palavra); await p.click("dialog button:has-text('Pôr')"); await espera(900);
    const pos = igual(await quantos(`tag:${palavra}`), 2, "com a etiqueta"); if (pos) return pos;
    await desfazer();
    return igual(await quantos(`tag:${palavra}`), 0, "com a etiqueta depois de desfazer");
  });
  await item("mover para um baralho novo e desfazer", async () => {
    await buscar(palavra);
    await p.click(".v-elo:has-text('Selecionar')"); await p.locator(".achado").nth(0).click();
    await p.click(".lote button:has-text('Mover')"); await p.fill("dialog input", DB); await p.click("dialog .rodape button"); await espera(900);
    const m = igual(await quantos(`deck:"${DB}"`), 1, "no baralho novo"); if (m) return m;
    await desfazer();
    return igual(await quantos(`deck:"${DA}"`), 3, "de volta ao baralho");
  });
  await item("suspender, ver como suspenso e reativar", async () => {
    await buscar(palavra);
    await p.click(".v-elo:has-text('Selecionar')"); await p.click(".v-elo:has-text('Todos')");
    await p.click(".lote button:has-text('Suspender')"); await espera(900);
    const s = igual(await quantos(`is:suspended ${palavra}`), 3, "suspensos"); if (s) return s;
    if (!(await p.locator(".achado small:has-text('Suspenso')").count())) return "a lista não diz Suspenso";
    await p.click(".lote button:has-text('Mais')"); await p.click("dialog button:has-text('Reativar')"); await espera(900);
    return igual(await quantos(`is:suspended ${palavra}`), 0, "suspensos depois de reativar");
  });
  await item("excluir com confirmação e desfazer", async () => {
    await buscar(palavra);
    await p.click(".v-elo:has-text('Selecionar')"); await p.locator(".achado").nth(0).click();
    await p.click(".lote button:has-text('Mais')"); await p.click("dialog button:has-text('Excluir')");
    await p.click("dialog .v-perigo"); await espera(900);
    const e = igual(await quantos(palavra), 2, "depois de excluir"); if (e) return e;
    await desfazer();
    return igual(await quantos(palavra), 3, "depois de desfazer");
  });
  await item("consultar e ver a lista de um baralho", async () => {
    await p.click("[data-tela=baralhos]:visible").catch(() => p.click(".topo-busca .volta"));
    await p.locator(".baralho", { hasText: "Frases" }).first().click(); await p.click("dialog button:has-text('Consultar')");
    await p.waitForSelector(".palco .aparece"); await p.click("button:has-text('Mostrar resposta')"); await p.waitForSelector(".palco.virado");
    await p.click(".v-voltar");
    await p.locator(".baralho", { hasText: "Frases" }).first().click(); await p.click("dialog button:has-text('Ver a lista')");
    await p.waitForSelector(".achado"); await p.click(".topo-busca .volta");
  });
  await item("Progresso: ver e editar um cartão que escapa", async () => {
    await p.click("[data-tela=relatorios]:visible"); await p.waitForSelector(".secoes");
    if (!(await p.locator(".escapam button").count())) return;
    await p.locator(".escapam button").first().click(); await p.click("dialog button:has-text('Ver e editar')"); await p.waitForSelector(".achado"); await p.click(".topo-busca .volta");
  });
  await item("opções: novos por dia gravam e voltam", async () => {
    const did = (await pedir({ m: "baralho_criar", nome: DA })).id;
    const antes = await pedir({ m: "opcoes_ler", deck_id: did });
    if (await p.locator(".topo-busca .volta").count()) await p.click(".topo-busca .volta");
    await p.locator(`.baralho:has-text("${DA}")`).click(); await p.click("dialog button:has-text('Opções')");
    await p.click("[aria-label='Mais cartões novos']"); await p.click("[aria-label='Mais cartões novos']"); await espera(1200);
    const r = await pedir({ m: "opcoes_ler", deck_id: did });
    const certo = igual(r.novos, (Math.floor(antes.novos / 5) + 2) * 5, "novos por dia") || igual(r.revisoes, antes.revisoes, "revisões por dia") || igual(r.retencao, antes.retencao, "retenção");
    await pedir({ m: "opcoes_gravar", deck_id: did, novos: antes.novos });
    await p.click(".v-voltar"); await espera(400);
    return certo;
  });
  await item("importar uma planilha com a prévia como cartão", async () => {
    await p.setInputFiles("input[type=file][accept*='.csv']", { name: "frases.csv", mimeType: "text/csv", buffer: Buffer.from(`vela ${palavra},candle\nsela ${palavra},saddle\n`) });
    await p.waitForSelector(".previa");
    const frente = await p.locator(".previa .fixo").first().innerText();
    await p.click("[aria-label='Próxima linha']");
    const outra = await p.locator(".previa .fixo").first().innerText();
    if (frente === outra) return "a prévia não anda";
    await p.click("dialog .rodape button:has-text('Importar')");
    await p.waitForSelector(".grande-numero", { timeout: 30000 });
    await p.click("dialog button:has-text('Pronto')"); await espera(500);
    return igual(await quantos(palavra), 5, "cartões com a palavra");
  });
  await p.close();
}
await b.close();
console.log(`\n${feitos - falhas} de ${feitos} itens ok`);
process.exit(falhas ? 1 : 0);
