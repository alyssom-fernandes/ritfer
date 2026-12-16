// Ritfer: a matriz fixa de telas. Abre cada área em cada tamanho e confere o que quebra:
// rolagem lateral, elemento que passa da borda e, no Hoje, o botão principal fora da primeira
// tela. Tamanhos: celulares, Windows a 150% e 125%, notebook, PC, monitor grande, zoom de 200%
// (a janela de 1280 vira 640 de CSS) e fonte grande (24 px).
// Uso: node tools/matriz.mjs [URL]   (precisa do Vite e do servidor_dev com uma CÓPIA da demo)
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { chromium } from "playwright-core";
import { join } from "node:path";
import { homedir } from "node:os";

const url = process.argv[2] ?? "http://127.0.0.1:5173/";
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const navegador = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const MATRIZ = [
  { nome: "360×740", w: 360, h: 740, toque: true },
  { nome: "390×844", w: 390, h: 844, toque: true },
  { nome: "911×512 (Windows 150%)", w: 911, h: 512 },
  { nome: "1093×614 (Windows 125%)", w: 1093, h: 614 },
  { nome: "1280×640", w: 1280, h: 640 },
  { nome: "1366×768", w: 1366, h: 768 },
  { nome: "1920×1080", w: 1920, h: 1080 },
  { nome: "zoom 200% (640×360)", w: 640, h: 360, escala: 2 },
  { nome: "fonte 24 px (1280×800)", w: 1280, h: 800, fonte: 24 },
];
const TELAS = [
  { nome: "Hoje", ir: (pg) => pg.click("[data-tela=inicio]:visible") },
  { nome: "Inglês: Ler", ir: async (pg) => { await pg.click("[data-tela=ler]:visible"); await pg.click("#aba-ingles-ler"); } },
  { nome: "Inglês: Praticar", ir: async (pg) => { await pg.click("[data-tela=ler]:visible"); await pg.click("#aba-ingles-praticar"); } },
  { nome: "Inglês: Trilha", ir: async (pg) => { await pg.click("[data-tela=ler]:visible"); await pg.click("#aba-ingles-trilha"); } },
  { nome: "Baralhos", ir: (pg) => pg.click("[data-tela=baralhos]:visible") },
  { nome: "Relatórios", ir: (pg) => pg.click("[data-tela=relatorios]:visible") },
  { nome: "Ajustes", ir: (pg) => pg.click("[data-tela=dados]:visible") },
];

function conferir() {
  const w = document.documentElement.clientWidth;
  const lateral = document.documentElement.scrollWidth - w;
  const fora = [];
  for (const el of document.querySelectorAll("main *, header *, nav *")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.position === "fixed") continue;
    // dentro de algo que rola de lado de propósito (tabelas, listas horizontais), não conta
    let pai = el.parentElement, rola = false;
    while (pai && pai !== document.body) { const o = getComputedStyle(pai).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") { rola = true; break; } pai = pai.parentElement; }
    if (!rola && r.right > w + 1) fora.push(`${el.tagName.toLowerCase()}.${[...el.classList].join(".")} (+${Math.round(r.right - w)} px)`);
  }
  const botao = document.querySelector(".comecar, [data-guia=estudar-agora]");
  const b = botao?.getBoundingClientRect();
  // a barra de baixo do celular cobre o fim da tela: o botão tem de ficar acima dela
  const abas = document.querySelector(".abas-celular")?.getBoundingClientRect();
  const limite = abas && abas.height ? abas.top : innerHeight;
  return { lateral, fora: [...new Set(fora)].slice(0, 5), botaoVisivel: b ? b.bottom <= limite && b.top >= 0 : null };
}

let falhas = 0;
for (const m of MATRIZ) {
  const ctx = await navegador.newContext({ viewport: { width: m.w, height: m.h }, deviceScaleFactor: m.escala ?? 1, hasTouch: !!m.toque, isMobile: !!m.toque });
  const pg = await ctx.newPage();
  await pg.goto(url + "#sem-guia");
  await pg.evaluate(() => { localStorage.setItem("ritfer:guia-visto", "1"); localStorage.setItem("ritfer:objetivo-dispensado", "1"); });
  // a fonte padrão do navegador (como em Configurações > Aparência): muda também as quebras em em
  if (m.fonte) await (await ctx.newCDPSession(pg)).send("Page.setFontSizes", { fontSizes: { standard: m.fonte, fixed: m.fonte - 3 } });
  await pg.reload();
  await espera(3500);
  for (const t of TELAS) {
    try { await t.ir(pg); } catch (e) { console.log(`${m.nome} · ${t.nome}: não abriu (${e.message.split("\n")[0]})`); falhas++; continue; }
    await espera(1800);
    const r = await pg.evaluate(conferir);
    const problemas = [];
    if (r.lateral > 1) problemas.push(`rolagem lateral de ${r.lateral} px`);
    if (r.fora.length) problemas.push(`passa da borda: ${r.fora.join(", ")}`);
    if (t.nome === "Hoje" && r.botaoVisivel === false) problemas.push("o botão principal não aparece na primeira tela");
    if (problemas.length) { falhas++; console.log(`${m.nome} · ${t.nome}: ${problemas.join("; ")}`); }
  }
  await ctx.close();
}
await navegador.close();
console.log(falhas ? `${falhas} problema(s) na matriz` : "matriz sem problemas");
