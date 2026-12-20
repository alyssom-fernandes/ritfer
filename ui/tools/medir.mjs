// Ritfer: medição estrutural de todas as telas, em vários tamanhos de janela.
// Para cada tela: a rolagem vertical (px e em telas), a largura usada pelo conteúdo, a linha de
// texto mais longa (em caracteres) e uma captura. Grava medidas.json e as capturas na PASTA.
// Uso: node tools/medir.mjs PASTA [URL] [tema: dark|light]
// Precisa do Vite e do servidor_dev com a coleção de demonstração (restaura um backup no fim).
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const saida = process.argv[2] ?? "medidas";
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
const tema = process.argv[4] ?? "dark";
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const navegador = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then((r) => r.json());
const inicial = (await pedir({ m: "backup_criar" })).nome;
if (!inicial) throw new Error("o servidor_dev não criou o backup inicial");

const formatos = [
  { nome: "1366", viewport: { width: 1366, height: 768 } },
  { nome: "1920", viewport: { width: 1920, height: 1080 } },
  { nome: "1280", viewport: { width: 1280, height: 800 } },
  { nome: "celular", viewport: { width: 390, height: 844 }, toque: true },
];

/** As medidas de uma tela, no navegador. */
function medirTela() {
  const vw = innerWidth, vh = innerHeight;
  const doc = document.scrollingElement;
  // um painel com rolagem própria (a área principal, numa grade de tela inteira) também conta
  let rolagem = doc.scrollHeight - vh;
  for (const el of document.querySelectorAll("main, main *")) {
    const e = getComputedStyle(el);
    if (/(auto|scroll)/.test(e.overflowY) && el.scrollHeight - el.clientHeight > 2) {
      rolagem = Math.max(rolagem, el.scrollHeight - el.clientHeight);
    }
  }
  const raiz = document.querySelector("main") ?? document.body;
  let esq = Infinity, dir = -Infinity;
  const canvas = document.createElement("canvas").getContext("2d");
  let linha = 0, linhaEl = "";
  for (const el of raiz.querySelectorAll("*")) {
    if (el.closest(".so-leitor")) continue;
    const texto = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!texto && !(el instanceof HTMLButtonElement) && !(el instanceof HTMLInputElement) && el.tagName !== "svg") continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0) continue;
    esq = Math.min(esq, r.left); dir = Math.max(dir, r.right);
    if ((el.tagName === "P" || el.tagName === "LI") && texto.length > 60) {
      const e = getComputedStyle(el);
      canvas.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`;
      const amostra = el.textContent.trim().slice(0, 200);
      const porCaractere = canvas.measureText(amostra).width / amostra.length;
      const faixa = document.createRange();
      faixa.selectNodeContents(el);
      // as linhas: retângulos agrupados pela altura (top), somando a largura de cada linha
      const linhas = new Map();
      for (const q of faixa.getClientRects()) {
        const k = Math.round(q.top / 4);
        const l = linhas.get(k) ?? { esq: Infinity, dir: -Infinity };
        l.esq = Math.min(l.esq, q.left); l.dir = Math.max(l.dir, q.right);
        linhas.set(k, l);
      }
      for (const l of linhas.values()) {
        const cps = Math.round((l.dir - l.esq) / porCaractere);
        if (cps > linha) { linha = cps; linhaEl = texto.slice(0, 40); }
      }
    }
  }
  return {
    vw, vh, altura: doc.scrollHeight, rolagem: Math.max(0, Math.round(rolagem)),
    telas: Math.round((Math.max(0, rolagem) / vh + 1) * 100) / 100,
    larguraUsada: esq === Infinity ? 0 : Math.round(((dir - esq) / vw) * 100),
    margemEsq: Math.round(esq), margemDir: Math.round(vw - dir),
    linhaMaisLonga: linha, linhaEl,
  };
}

const todas = {};
for (const f of formatos) {
  await pedir({ m: "backup_restaurar", nome: inicial });
  const ctx = await navegador.newContext({ viewport: f.viewport, colorScheme: tema, hasTouch: !!f.toque, isMobile: !!f.toque, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const erros = [];
  pg.on("pageerror", (e) => erros.push(String(e)));
  const medidas = {};
  todas[f.nome] = medidas;
  const foto = async (nome) => {
    await espera(600);
    await pg.mouse.move(1, 1);
    medidas[nome] = await pg.evaluate(medirTela);
    await pg.screenshot({ path: join(saida, `${f.nome}-${nome}.png`) });
  };
  /** vai a uma tela pela navegação (data-tela no desenho novo; o texto do botão no antigo) */
  const ir = async (tela, texto) => {
    const novo = await pg.$(`[data-tela="${tela}"]:visible`);
    if (novo) await novo.click();
    else await pg.click(`nav button:has-text('${texto}')`);
    await espera(500);
  };
  const tentar = async (nome, fn) => {
    try { await fn(); } catch (e) { console.log(f.nome, nome, "não capturada:", String(e).split("\n")[0]); }
  };

  await pg.goto(url + "?bv#boas-vindas");
  await espera(900);
  await foto("01-boas-vindas");
  await pg.goto(url + "#sem-guia");
  await pg.evaluate(() => localStorage.setItem("ritfer:guia-visto", "1"));
  await pg.waitForSelector(".comecar");
  await espera(1200);
  await foto("02-hoje");

  await tentar("estudo", async () => {
    await pg.click(".comecar");
    await pg.waitForSelector(".palco iframe");
    await foto("03-estudo-frente");
    await pg.keyboard.press("Space");
    await foto("04-estudo-verso");
    for (let i = 0; i < 40; i++) {
      if (await pg.$(".fim")) break;
      if (await pg.$(".mostrar")) await pg.keyboard.press("Space");
      await espera(150);
      await pg.keyboard.press("3");
      await espera(300);
    }
    await foto("05-estudo-fim");
    await pg.keyboard.press("Escape");
    await pg.waitForSelector(".comecar");
  });

  await tentar("escuta", async () => {
    const b = await pg.$("[data-tela='escuta']:visible") ?? await pg.$("button:has-text('Ouvir as revisões')");
    await b.click();
    await espera(800);
    await foto("06-escuta");
    await ir("inicio", "Hoje");
  });

  await tentar("ler", async () => {
    await ir("ler", "Ler");
    await pg.waitForSelector("button.texto", { timeout: 15000 });
    await foto("07-ler-biblioteca");
    await pg.click("button.texto");
    await pg.waitForSelector(".corpo button");
    await foto("08-ler-leitor");
    await pg.click(".corpo button.nova, .corpo button");
    await espera(500);
    await foto("09-ler-palavra");
    const separar = await pg.$(".palavra-painel .principal, .painel .primario");
    if (separar) {
      await separar.click();
      const fechar = await pg.$(".palavra-painel .fechar");
      if (fechar) await fechar.click();
      await espera(300);
      await pg.click("button:has-text('Criar os cartões'):visible, button:has-text('Criar o cartão'):visible");
      await espera(1200);
      await foto("10-ler-fabrica");
    }
    await ir("ler", "Ler");
    await pg.waitForSelector("button.texto");
    await pg.click("button:has-text('Colar um texto'):visible");
    await pg.fill("textarea", "The weather was cold, so she stayed home and read a long book about old ships and the sea.");
    await foto("11-ler-colar");
    await ir("ler", "Ler");
    await pg.waitForSelector("button.texto");
    await pg.click("button:has-text('Produção de verbos'):visible, button:has-text('Treinar verbos'):visible");
    await espera(1000);
    await foto("12-ler-producao");
    await ir("ler", "Ler");
    await pg.waitForSelector("button.texto");
    await pg.click("button:has-text('Ordenar os novos'):visible, button:has-text('Ordenar os cartões novos'):visible");
    await espera(1000);
    await foto("13-ler-ordenar");
    await ir("ler", "Ler");
    await pg.waitForSelector("button.texto");
    await pg.click("button:has-text('Teste de vocabulário'):visible, button:has-text('teste de 2 minutos'):visible, button:has-text('Refazer o teste'):visible");
    await espera(1000);
    await foto("14-ler-teste");
  });

  await tentar("baralhos", async () => {
    await ir("baralhos", "Baralhos");
    await pg.waitForSelector("tbody .estudar");
    await foto("15-baralhos");
    await pg.fill("#campo-busca", "compass");
    await pg.waitForSelector(".resultados li button");
    await foto("16-baralhos-busca");
    await pg.fill("#campo-busca", "");
    await espera(400);
  });

  await tentar("oclusao", async () => {
    const b = await pg.$("[data-tela='oclusao']:visible") ?? await pg.$("button:has-text('Criar oclusão de imagem'), button:has-text('Cartão com imagem')");
    await b.click();
    await espera(800);
    await foto("17-oclusao");
  });

  await tentar("relatorios", async () => {
    await ir("relatorios", "Relatórios");
    await espera(1500);
    await foto("18-relatorios");
  });

  await tentar("dados", async () => {
    await ir("dados", "Dados");
    await pg.waitForSelector("h1:has-text('Dados'), h1:has-text('Ajustes')");
    await foto("19-dados");
  });

  await tentar("estresse", async () => {
    await ir("baralhos", "Baralhos");
    await pg.waitForSelector("tbody .estudar");
    await pg.click("tbody .estudar:has-text('Estresse')");
    await pg.waitForSelector(".palco iframe, .fim", { timeout: 15000 });
    let digitou = false, oclusao = false;
    for (let i = 0; i < 30; i++) {
      if (await pg.$(".fim")) break;
      if (!digitou && await pg.$(".digitar input")) {
        await foto("20-estudo-digitar"); digitou = true;
        await pg.keyboard.type("brige"); await pg.keyboard.press("Enter");
        await foto("21-estudo-digitar-verso");
      } else if (await pg.$(".mostrar")) await pg.keyboard.press("Space");
      await espera(150);
      await pg.keyboard.press("3");
      await espera(300);
    }
    void oclusao;
  });

  if (erros.length) console.log(f.nome, "erros na página:", erros);
  await ctx.close();
}
await pedir({ m: "backup_restaurar", nome: inicial });
writeFileSync(join(saida, "medidas.json"), JSON.stringify(todas, null, 1));
// resumo: rolagem em px por tela e formato
const nomes = [...new Set(Object.values(todas).flatMap((m) => Object.keys(m)))].sort();
console.log("tela".padEnd(26), formatos.map((f) => f.nome.padStart(16)).join(""));
for (const n of nomes) {
  console.log(n.padEnd(26), formatos.map((f) => {
    const m = todas[f.nome][n];
    return (m ? `${m.rolagem}px ${m.larguraUsada}% ${m.linhaMaisLonga}c` : "—").padStart(16);
  }).join(""));
}
await navegador.close();
