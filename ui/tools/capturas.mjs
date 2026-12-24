// Ritfer: capturas de todas as telas e estados, para revisão de design, e a prova de
// acessibilidade (zoom de 200%, fonte grande, teclado na linha do ritmo, o que o leitor
// de tela ouve e o contraste medido de cada texto, gravado em contraste-*.json).
// Uso: node tools/capturas.mjs PASTA_DE_SAIDA [URL] [pc|iphone|a11y]
// Precisa do Vite (npm run dev) e do servidor_dev com a coleção de demonstração.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const saida = process.argv[2] ?? "capturas";
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const navegador = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const so = process.argv[4]; // opcional: "pc", "iphone" ou "a11y" (só a prova de acessibilidade)

// cada formato e tema começa da mesma coleção: um backup feito agora e restaurado antes de cada um
const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then((r) => r.json());
const inicial = (await pedir({ m: "backup_criar" })).nome;
if (!inicial) throw new Error("o servidor_dev não criou o backup inicial");

const formatos = [
  { nome: "pc", viewport: { width: 1280, height: 820 }, escala: 1 },
  { nome: "iphone", viewport: { width: 390, height: 844 }, escala: 2, toque: true },
].filter((f) => !so || f.nome === so);

/**
 * Contraste de cada texto visível (WCAG 2.x): a cor do texto, com a opacidade dos
 * ancestrais, sobre o fundo composto de todas as camadas abaixo dele. Fica de fora o que
 * a WCAG exclui (controles desabilitados) e o conteúdo do cartão (HTML do usuário, no iframe).
 * Nas telas do Anki (os gráficos, num iframe de fundo transparente), `base` é a cor do bloco em
 * volta do iframe e `svg` liga a medida do texto dos gráficos (a cor dele é o `fill`).
 */
function medirContraste(opcoes = {}) {
  const { base = [255, 255, 255, 1], svg = false } = opcoes ?? {};
  const canal = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  const cor = (t) => {
    let m = t.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    m = t.match(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/);
    if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]];
    return null;
  };
  const sobre = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const resultados = [];
  const todos = document.querySelectorAll("body *");
  for (const el of todos) {
    const deSvg = svg && el.closest("svg") && el.tagName.toLowerCase() === "text";
    if (!deSvg && el.closest("iframe, .so-leitor, svg, [disabled], :disabled")) continue;
    const texto = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!texto) continue;
    // "■" sozinho é a amostra de cor de uma legenda dos gráficos do Anki: um gráfico, não texto
    if (svg && /^[■\s]+$/.test(texto)) continue;
    const ret = el.getBoundingClientRect();
    const est = getComputedStyle(el);
    if (!ret.width || !ret.height || est.visibility === "hidden" || est.display === "none") continue;
    // as camadas, de baixo para cima: o fundo da página e o fundo de cada ancestral
    const cadeia = [];
    let opacidade = 1;
    for (let a = el; a; a = a.parentElement) {
      const e = getComputedStyle(a);
      opacidade *= +e.opacity;
      cadeia.unshift(a);
    }
    if (opacidade < 0.05) continue;
    let fundo = [...base];
    for (const a of cadeia) {
      const f = cor(getComputedStyle(a).backgroundColor);
      if (f && f[3] > 0) fundo = sobre(f, fundo);
    }
    const c = cor(deSvg ? est.fill : est.color);
    if (!c) continue;
    const frente = sobre([c[0], c[1], c[2], c[3] * opacidade], fundo);
    const [l1, l2] = [lum(frente), lum(fundo)].sort((x, y) => y - x);
    const razao = (l1 + 0.05) / (l2 + 0.05);
    const nome = el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "");
    resultados.push({ texto: texto.slice(0, 50), razao: Math.round(razao * 100) / 100, elemento: nome,
      cor: est.color, fundo: `rgb(${fundo.slice(0, 3).map(Math.round).join(", ")})`,
      tamanho: est.fontSize, peso: est.fontWeight });
  }
  return resultados;
}


// as telas da área Inglês: o painel da prática, exercícios com resposta, a escrita com marcas,
// a trilha, o leitor com áudio por frase e a aba Prática dos Relatórios
async function telasIngles(pg, registrar) {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const voltarAoPainel = async () => {
    for (let i = 0; i < 4 && !(await pg.locator(".pagina.praticar").count()); i++) { await pg.click(".voltar-pagina"); await espera(500); }
  };
  await pg.click("[data-tela=ler]:visible");
  await pg.click("#aba-ingles-praticar");
  await pg.waitForSelector(".pagina.praticar");
  await registrar("20-praticar");
  await pg.click('button.ex:has-text("Contrastes para brasileiros")');
  await pg.click(".lista-padroes button >> nth=0");
  await espera(500);
  await pg.click(".opcoes button >> nth=1");
  await espera(400);
  await registrar("21-contraste-resposta");
  await voltarAoPainel();
  await pg.click('button.ex:has-text("Ditado")');
  await pg.click('button:has-text("Nível 1")');
  await pg.waitForSelector("#ditado-campo");
  await pg.fill("#ditado-campo", "I am very tird");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector(".diff");
  await registrar("22-ditado-resultado");
  await voltarAoPainel();
  await pg.click('button.ex:has-text("Escrever")');
  await pg.fill("#escrita-texto", "I have 30 years and I live here since 5 years. She don't like it, actually.");
  await espera(400);
  await registrar("23-escrita");
  await voltarAoPainel();
  await pg.click('button.ex:has-text("Sons parecidos")');
  await pg.click(".lista button >> nth=0");
  await espera(600);
  await pg.click(".duas button >> nth=0");
  await registrar("24-sons-parecidos");
  await voltarAoPainel();
  await pg.click('button.ex:has-text("Situações")');
  await pg.click(".lista button >> nth=0");
  await espera(800);
  await pg.click(".opcoes button >> nth=0");
  await espera(800);
  await registrar("25-situacao");
  await voltarAoPainel();
  await pg.click('button.ex:has-text("Banco de erros")');
  await espera(500);
  await registrar("26-banco-erros");
  await voltarAoPainel();
  await pg.click("#aba-ingles-trilha");
  await pg.waitForSelector(".caps .cabeca");
  await espera(500);
  await registrar("27-trilha");
  await pg.click("#aba-ingles-ler");
  await pg.waitForSelector("button.texto");
  await pg.click("button.texto");
  await pg.waitForSelector(".corpo button");
  await pg.click(".ajuste-leitura summary");
  await pg.click(".corpo button.nova >> nth=0");
  await espera(500);
  await registrar("28-leitor-audio");
  await pg.click("[data-tela=relatorios]:visible");
  await pg.waitForSelector("h1:has-text('Relatórios')");
  await espera(1500);
  await registrar("29-relatorios");
  await pg.click("button.ver-mais");
  await espera(1500);
  await registrar("29b-relatorios-mais");
  await pg.click("[data-tela=baralhos]:visible");
  await pg.waitForSelector("tbody .estudar");
  await pg.locator("button.consultar").first().evaluate((b) => b.click());
  await pg.waitForSelector(".consultar iframe, .consultar .nota", { timeout: 15000 });
  console.log("consultar:", await pg.textContent(".consultar h1"), await pg.textContent(".consultar .sub"));
  await pg.keyboard.press("Space");
  await registrar("30-consultar");
  await pg.keyboard.press("Escape");
}

for (const f of formatos) {
  for (const tema of ["dark", "light"]) {
    await pedir({ m: "backup_restaurar", nome: inicial });
    const ctx = await navegador.newContext({
      viewport: f.viewport, deviceScaleFactor: f.escala, colorScheme: tema, hasTouch: !!f.toque, isMobile: !!f.toque,
    });
    const pg = await ctx.newPage();
    const erros = [];
    pg.on("pageerror", (e) => erros.push(String(e)));
    const foto = async (nome) => {
      await espera(700);
      await pg.screenshot({ path: join(saida, `${f.nome}-${tema}-${nome}.png`) });
    };
    await pg.goto(url + "?bv#boas-vindas");
    await espera(900);
    await foto("01-boas-vindas");

    await pg.goto(url + "#sem-guia");
    await pg.waitForSelector(".comecar");
    await espera(1200);
    await foto("02-hoje");
    if (f.nome === "pc") {
      const b = await (await pg.$(".calendario svg")).boundingBox();
      await pg.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.5);
      await foto("03-hoje-dica");
      await pg.mouse.move(0, 0);
      // a outra vista do ano: a linha do ritmo (a escolha fica no aparelho; volta ao calendário)
      await pg.click(".vistas button:has-text('Linha')");
      await espera(700);
      const l = await (await pg.$(".linha svg")).boundingBox();
      await pg.mouse.move(l.x + l.width * 0.35, l.y + l.height * 0.5);
      await foto("03c-hoje-linha");
      await pg.mouse.move(0, 0);
      await pg.click(".vistas button:has-text('Calendário')");
      // prova do foco de teclado: Tab até o prazo escolhido do plano
      for (let i = 0; i < 5; i++) await pg.keyboard.press("Tab");
      await foto("03b-hoje-foco");
      await pg.evaluate(() => document.activeElement?.blur());
    }
    await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await foto("04-hoje-fim");
    await pg.evaluate(() => window.scrollTo(0, 0));

    await pg.click(".comecar");
    await pg.mouse.move(1, 1);
    await pg.waitForSelector(".palco iframe");
    await foto("05-estudo-frente");
    await pg.keyboard.press("Space");
    await foto("06-estudo-verso");
    for (const n of ["3", "3", "1", "4", "2", "3"]) {
      await pg.keyboard.press("Space");
      await espera(250);
      await pg.keyboard.press(n);
      await espera(500);
    }
    await foto("07-estudo-compasso");
    await pg.keyboard.press("Control+z");
    await espera(300);
    await foto("08-estudo-desfeito");

    await pg.keyboard.press("Escape");
    await pg.waitForSelector(".comecar");
    await espera(800);
    await foto("09-hoje-depois");

    await pg.click("[data-tela=dados]:visible");
    await pg.waitForSelector("h1:has-text('Ajustes')");
    await foto("10-dados");
    await pg.click(".ajustes button:has-text('Dados e backups')");
    await pg.click("button:has-text('Criar backup agora')");
    await pg.waitForSelector(".aviso", { timeout: 20000 });
    await foto("11-dados-backup");
    await pg.click(".lista button:has-text('Restaurar')");
    await foto("12-dados-confirmar-restaurar");

    // Baralhos: a árvore, a busca com a sintaxe do Anki e a edição a partir de um resultado
    await pg.click("[data-tela=baralhos]:visible");
    await pg.waitForSelector("tbody .estudar");
    // abre os subbaralhos recolhidos, para a árvore aparecer inteira
    for (const b of await pg.$$("tbody .abrir[aria-expanded='false']")) await b.click();
    await foto("14-baralhos");
    await pg.fill("#campo-busca", "compass");
    await pg.waitForSelector(".resultados li button");
    await foto("15-baralhos-busca");
    await pg.click(".resultados li button");
    await pg.waitForSelector("dialog textarea");
    await foto("16-editar-nota");
    await pg.keyboard.press("Escape");
    await pg.fill("#campo-busca", "");

    // um baralho pequeno, para ver o fim da sessão
    await pg.waitForSelector("tbody .estudar");
    const botoes = await pg.$$("tbody .estudar");
    await botoes[0].click();
    await pg.mouse.move(1, 1);
    await pg.waitForSelector(".palco iframe, .fim", { timeout: 15000 });
    for (let i = 0; i < 120; i++) {
      if (await pg.$(".fim")) break;
      // cartão de resposta digitada: escreve a resposta e confere com Enter
      if (await pg.$(".digitar input")) { await pg.keyboard.type("bridge"); await pg.keyboard.press("Enter"); }
      else await pg.keyboard.press("Space");
      await espera(120);
      await pg.keyboard.press("3");
      await espera(280);
    }
    await foto("13-estudo-fim");
    await pg.keyboard.press("Escape");
    await telasIngles(pg, (nome) => foto(nome)).catch((e) => erros.push("telas do inglês: " + String(e).split("\n")[0]));
    if (erros.length) console.log(f.nome, tema, "erros na página:", erros);
    await ctx.close();
  }
}
// ---------------------------------------------------------------- prova de acessibilidade
if (!so || so === "a11y") {
  const relatorio = {};
  for (const tema of ["light", "dark"]) {
    await pedir({ m: "backup_restaurar", nome: inicial });
    // zoom de 200% numa tela de 1280x820 é uma janela de 640x410 em pixels CSS
    const ctx = await navegador.newContext({ viewport: { width: 640, height: 410 }, deviceScaleFactor: 2, colorScheme: tema });
    const pg = await ctx.newPage();
    const foto = async (nome, cheia = false) => {
      await espera(600);
      await pg.screenshot({ path: join(saida, `a11y-${tema}-${nome}.png`), fullPage: cheia });
    };
    const medidas = [];
    const medir = async (tela) => {
      for (const m of await pg.evaluate(medirContraste)) medidas.push({ tela, ...m });
    };
    await pg.goto(url + "#sem-guia");
    await pg.waitForSelector(".comecar");
    await espera(1000);
    await foto("01-zoom200-hoje", true);
    await medir("hoje");

    // teclado no calendário do ritmo: foco nele, uma semana para trás e um dia para cima;
    // o que o leitor ouve
    await pg.focus(".calendario .teclado");
    await pg.keyboard.press("ArrowLeft");
    await pg.keyboard.press("ArrowUp");
    await pg.locator(".calendario").scrollIntoViewIfNeeded();
    await foto("02-linha-teclado");
    const linha = await pg.textContent(".calendario [aria-live]");
    await pg.keyboard.press("Home");
    const linhaMes = await pg.textContent(".calendario [aria-live]");
    await pg.evaluate(() => document.activeElement?.blur());

    await pg.click("[data-tela=baralhos]:visible");
    await pg.waitForSelector("tbody .estudar");
    await medir("baralhos");
    await pg.fill("#campo-busca", "compass");
    await pg.waitForSelector(".resultados li button");
    await foto("03-zoom200-busca");
    await medir("busca");
    await pg.click(".resultados li button");
    await pg.waitForSelector("dialog textarea");
    await foto("04-zoom200-editar");
    await medir("editar");
    await pg.keyboard.press("Escape");

    await pg.click("[data-tela=dados]:visible");
    await pg.waitForSelector("h1:has-text('Ajustes')");
    await foto("05-zoom200-dados", true);
    await medir("dados");

    // as outras áreas e janelas: Ler (biblioteca e leitor com uma palavra aberta), Relatórios,
    // Escuta, o cartão com imagem, o Novo cartão, uma dica aberta e a visita guiada
    await pg.click("[data-tela=ler]:visible");
    await pg.waitForSelector("button.texto", { timeout: 20000 });
    await medir("ler");
    await pg.click("button.texto");
    await pg.waitForSelector(".corpo button");
    await pg.click(".corpo button.nova");
    await espera(500);
    await foto("05b-zoom200-leitor", true);
    await medir("leitor");
    await pg.click("[data-tela=relatorios]:visible");
    await espera(2000);
    await medir("relatorios");
    // a aba dos gráficos do Anki: o texto de dentro do iframe, sobre a cor do bloco em volta
    await pg.click("#aba-anki");
    await pg.waitForSelector(".graficos iframe.pronto", { timeout: 30000 });
    await espera(2500);
    const quadro = pg.frames().find((q) => q.url().includes("/graphs"));
    const base = await pg.evaluate(() => {
      const m = getComputedStyle(document.querySelector(".graficos")).backgroundColor.match(/[\d.]+/g).map(Number);
      return [m[0], m[1], m[2], 1];
    });
    for (const m of await quadro.evaluate(medirContraste, { base, svg: true })) medidas.push({ tela: "graficos-anki", ...m });
    await foto("05f-zoom200-graficos-anki", true);
    await pg.click("#aba-resumo");
    await pg.click("[data-tela=baralhos]:visible");
    await pg.waitForSelector("tbody .estudar");
    await pg.click("button:has-text('Cartão com imagem')");
    await espera(600);
    await medir("oclusao");
    await pg.click("[data-acao=novo]:visible");
    await pg.waitForSelector("dialog.novo[open]");
    await medir("novo-cartao");
    await foto("05c-zoom200-novo-cartao");
    await pg.keyboard.press("Escape");
    await pg.click("[data-tela=inicio]:visible");
    await pg.waitForSelector(".comecar");
    await pg.focus(".plano .interroga");
    await espera(400);
    await medir("dica");
    await foto("05d-zoom200-dica");
    await pg.evaluate(() => document.activeElement?.blur());
    await pg.click("button[title='Como funciona']:visible");
    await pg.waitForSelector(".balao [role=dialog], div.balao");
    await espera(500);
    await medir("guia");
    await foto("05e-zoom200-guia");
    await pg.keyboard.press("Escape");
    await pg.click("button:has-text('Ouvir as revisões')");
    await espera(800);
    await medir("escuta");
    await telasIngles(pg, async (nome) => { await foto(nome, true); await medir(nome); });

    // estudo: frente, verso e o que o leitor de tela ouve depois de revelar e de responder
    await pg.click("[data-tela=inicio]:visible");
    await pg.waitForSelector(".comecar");
    await pg.click(".comecar");
    await pg.waitForSelector(".palco iframe");
    await foto("06-zoom200-estudo-frente", true);
    await medir("estudo-frente");
    await pg.keyboard.press("Space");
    await espera(500);
    const ouveResposta = await pg.textContent(".estudo > p[aria-live]");
    await foto("07-zoom200-estudo-verso", true);
    await medir("estudo-verso");
    await pg.keyboard.press("3");
    await espera(800);
    const ouveNota = await pg.textContent(".estudo > p[aria-live]");
    await pg.keyboard.press("Escape");

    // fonte grande: o tamanho de letra padrão do navegador em 24 px (150%), na mesma janela
    await pg.addStyleTag({ content: "html { font-size: 24px !important; }" });
    await pg.waitForSelector(".comecar");
    await espera(800);
    await foto("08-fonte-grande-hoje", true);
    await pg.click(".comecar");
    await pg.waitForSelector(".palco iframe");
    await pg.keyboard.press("Space");
    await foto("09-fonte-grande-estudo-verso", true);
    await pg.keyboard.press("Escape");
    await ctx.close();

    const falhas = medidas.filter((m) => m.razao < 4.5);
    writeFileSync(join(saida, `contraste-${tema}.json`), JSON.stringify({ medidas, falhas }, null, 1));
    relatorio[tema] = { textos: medidas.length, menor: Math.min(...medidas.map((m) => m.razao)), falhas: falhas.length,
      linha, linhaMes, ouveResposta, ouveNota };
    for (const f of falhas) console.log(`contraste ${tema} ${f.razao}:1  ${f.tela}  ${f.elemento}  "${f.texto}"  ${f.cor} sobre ${f.fundo}`);
  }
  console.log(JSON.stringify(relatorio, null, 1));
}

await navegador.close();
console.log("capturas em", saida);
