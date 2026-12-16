// Ritfer: pranchas da avaliação geral (rodada 10), para mostrar às IAs.
// Uso: node tools/pranchas-r10.mjs PASTA_CAPTURAS SAIDA   (as capturas vêm de tools/capturas.mjs, pc e iphone)
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const [cap, saida] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const img = (n) => { const p = join(cap, n); return existsSync(p) ? `data:image/png;base64,${readFileSync(p).toString("base64")}` : ""; };

const pranchas = [
  { nome: "1-hoje-e-estudo.png", colunas: 2, largura: 2800, titulo: "Hoje e estudo (computador, tema escuro)",
    itens: [["pc-dark-02-hoje.png", "Hoje: estado, ano de estudo, sessão de hoje, baralhos"], ["pc-dark-05-estudo-frente.png", "Estudo: frente do cartão"],
      ["pc-dark-06-estudo-verso.png", "Estudo: verso e as quatro notas"], ["pc-dark-13-estudo-fim.png", "Fim da sessão"]] },
  { nome: "2-area-ingles.png", colunas: 2, largura: 2800, titulo: "Área Inglês: Ler, Praticar, Trilha e o relatório da prática (computador, tema claro)",
    itens: [["pc-light-28-leitor-audio.png", "Leitor: palavra tocada, áudio por frase, leitura ajustável"], ["pc-light-20-praticar.png", "Praticar: painel de exercícios"],
      ["pc-light-27-trilha.png", "Trilha de capacidades"], ["pc-light-29-relatorios-pratica.png", "Relatórios, aba Prática"]] },
  { nome: "3-exercicios.png", colunas: 3, largura: 3000, titulo: "Exercícios da prática (computador, tema escuro)",
    itens: [["pc-dark-21-contraste-resposta.png", "Contraste gramatical depois do erro"], ["pc-dark-22-ditado-resultado.png", "Ditado conferido palavra a palavra"],
      ["pc-dark-23-escrita.png", "Escrita com marcas de erros típicos"], ["pc-dark-24-sons-parecidos.png", "Sons parecidos (pares mínimos)"],
      ["pc-dark-25-situacao.png", "Situação (roleplay roteirizado)"], ["pc-dark-26-banco-erros.png", "Banco de erros"]] },
  { nome: "4-baralhos-ajustes.png", colunas: 2, largura: 2800, titulo: "Baralhos, busca, Ajustes e Consultar (computador, tema claro)",
    itens: [["pc-light-14-baralhos.png", "Baralhos"], ["pc-light-15-baralhos-busca.png", "Busca com a sintaxe do Anki"],
      ["pc-light-10-dados.png", "Ajustes"], ["pc-light-30-consultar.png", "Consultar: rever sem contar"]] },
  { nome: "5-celular-escuro.png", colunas: 3, largura: 2200, titulo: "Celular (390×844), tema escuro",
    itens: [["iphone-dark-02-hoje.png", "Hoje"], ["iphone-dark-06-estudo-verso.png", "Estudo, verso"], ["iphone-dark-20-praticar.png", "Praticar"],
      ["iphone-dark-22-ditado-resultado.png", "Ditado"], ["iphone-dark-28-leitor-audio.png", "Leitor"], ["iphone-dark-27-trilha.png", "Trilha"]] },
  { nome: "6-celular-claro.png", colunas: 3, largura: 2200, titulo: "Celular (390×844), tema claro",
    itens: [["iphone-light-14-baralhos.png", "Baralhos"], ["iphone-light-23-escrita.png", "Escrita"], ["iphone-light-25-situacao.png", "Situação"],
      ["iphone-light-29-relatorios-pratica.png", "Relatórios, Prática"], ["iphone-light-10-dados.png", "Ajustes"], ["iphone-light-13-estudo-fim.png", "Fim da sessão"]] },
];

const b = await chromium.launch({ executablePath: exe });
const pg = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
for (const p of pranchas) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#0d0c1a;color:#efedff;font:28px/1.3 "Segoe UI",sans-serif;padding:36px;width:${p.largura - 72}px}
    h1{font-size:34px;margin:0 0 24px;font-weight:700}
    .g{display:grid;grid-template-columns:repeat(${p.colunas},1fr);gap:28px;align-items:start}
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
