// Ritfer: pranchas da revisão estrutural (antes e depois), para mostrar a outras IAs.
// Uso: node tools/pranchas-estrutura.mjs PASTA_ANTES PASTA_DEPOIS PASTA_EXTRAS SAIDA
// As pastas vêm de tools/medir.mjs (antes e depois) e de capturas avulsas (extras).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const [antes, depois, extras, saida] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const img = (p) => existsSync(p) ? `data:image/png;base64,${readFileSync(p).toString("base64")}` : "";
const A = (n) => join(antes, n), D = (n) => join(depois, n), X = (n) => join(extras, n);

const pranchas = [
  { nome: "1-hoje-antes-depois.png", colunas: 2, largura: 2800, titulo: "Hoje em 1366×768: antes (coluna no centro, 37 px de rolagem) e depois (barra no topo, tela inteira, sem rolagem)",
    itens: [[A("1366-02-hoje.png"), "Antes"], [D("1366-02-hoje.png"), "Depois"]] },
  { nome: "2-areas-1.png", colunas: 2, largura: 2800, titulo: "Depois, 1366×768: Ler em inglês e Baralhos",
    itens: [[D("1366-07-ler-biblioteca.png"), "Ler em inglês: biblioteca, com o vocabulário e as ferramentas à direita"],
      [D("1366-09-ler-palavra.png"), "Leitor: a palavra tocada fica no painel ao lado do texto"],
      [D("1366-15-baralhos.png"), "Baralhos: criar no cabeçalho; o \"?\" explica os números"],
      [D("1366-18-relatorios.png"), "Relatórios em painéis de duas colunas"]] },
  { nome: "3-areas-2.png", colunas: 2, largura: 2800, titulo: "Depois, 1366×768: Ajustes, cartão com imagem, escuta e primeira abertura",
    itens: [[D("1366-19-dados.png"), "Ajustes (era Dados), em duas colunas"],
      [X("oclusao-editor.png"), "Cartão com imagem: retângulo, elipse e polígono"],
      [D("1366-06-escuta.png"), "Ouvir as revisões"],
      [D("1366-01-boas-vindas.png"), "Primeira abertura: começar do zero ou trazer do Anki"]] },
  { nome: "4-celular.png", colunas: 5, largura: 2600, titulo: "Celular (390×844), depois: áreas embaixo, no polegar",
    itens: [[D("celular-02-hoje.png"), "Hoje"], [D("celular-07-ler-biblioteca.png"), "Ler"], [D("celular-09-ler-palavra.png"), "Palavra"],
      [D("celular-15-baralhos.png"), "Baralhos"], [D("celular-04-estudo-verso.png"), "Estudo"]] },
  { nome: "5-ajuda-e-tema.png", colunas: 2, largura: 2800, titulo: "Ajuda sem texto miúdo: o \"?\" abre a explicação; visita guiada; novo cartão; tema claro",
    itens: [[X("x-dica.png"), "Dica aberta no \"?\" da Sessão de hoje"], [X("x-guia.png"), "Visita guiada (primeira vez ou \"Como funciona\")"],
      [X("x-novo.png"), "Novo cartão, de qualquer tela"], [X("x-hoje-claro.png"), "Tema claro"]] },
  { nome: "6-celular-antes.png", colunas: 2, largura: 1400, titulo: "Celular, antes: a barra de abas transbordava (Relatórios e Dados fora da tela)",
    itens: [[A("celular-02-hoje.png"), "Antes"], [D("celular-02-hoje.png"), "Depois"]] },
  { nome: "7-hoje-janelas-reais.png", colunas: 2, largura: 2800, titulo: "Hoje em janelas reais: 1366×638 (Chrome com abas) e 1366×688 a 125% (área de 1093×550)",
    itens: [[X("hoje-real/hoje-1366x638-1.png"), "1366×638: sem rolagem"], [X("hoje-real/hoje-1366x688-1.25.png"), "125%: o botão de estudar continua na primeira tela"]] },
];

const b = await chromium.launch({ executablePath: exe });
const pg = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
for (const p of pranchas) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#0d0c1a;color:#efedff;font:28px/1.3 "Segoe UI",sans-serif;padding:36px;width:${p.largura - 72}px}
    h1{font-size:34px;margin:0 0 24px;font-weight:700}
    .g{display:grid;grid-template-columns:repeat(${p.colunas},1fr);gap:28px}
    figure{margin:0} img{width:100%;display:block;border-radius:10px;box-shadow:0 0 0 2px #2b2850}
    figcaption{margin-top:10px;font-size:24px;color:#bdb8e6}</style>
    <h1>${p.titulo}</h1><div class="g">${p.itens.map(([f, l]) => `<figure><img src="${img(f)}"><figcaption>${l}</figcaption></figure>`).join("")}</div>`;
  await pg.setViewportSize({ width: p.largura, height: 900 });
  await pg.setContent(html);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: join(saida, p.nome), fullPage: true });
  console.log(p.nome);
}
await b.close();
