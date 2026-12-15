// Ritfer: monta pranchas com várias capturas, para mostrar o app a outras pessoas.
// Uso: node tools/montagem.mjs PASTA_CAPTURAS PASTA_SAIDA
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const [pasta, saida] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const img = (n) => `data:image/png;base64,${readFileSync(join(pasta, n)).toString("base64")}`;

const pranchas = [
  {
    nome: "ritfer-computador.png", colunas: 2, largura: 2600,
    itens: [
      ["pc-dark-02-hoje.png", "Hoje: o estado, a linha do ritmo e o plano de retomada"],
      ["pc-dark-05-estudo-frente.png", "Estudo: a pergunta"],
      ["pc-dark-06-estudo-verso.png", "Estudo: a resposta e as quatro notas"],
      ["pc-dark-07-estudo-compasso.png", "Estudo: o compasso da sessão (uma batida por resposta)"],
      ["pc-dark-13-estudo-fim.png", "Fim da sessão"],
      ["pc-dark-09-hoje-depois.png", "Hoje, depois de estudar"],
      ["pc-dark-10-dados.png", "Dados: sincronização, backups e coleção"],
      ["pc-dark-12-dados-confirmar-restaurar.png", "Dados: confirmar antes de restaurar"],
    ],
  },
  {
    nome: "ritfer-iphone.png", colunas: 5, largura: 2200,
    itens: [
      ["iphone-dark-02-hoje.png", "Hoje"],
      ["iphone-dark-05-estudo-frente.png", "Pergunta"],
      ["iphone-dark-06-estudo-verso.png", "Resposta"],
      ["iphone-dark-07-estudo-compasso.png", "Compasso"],
      ["iphone-dark-13-estudo-fim.png", "Fim da sessão"],
    ],
  },
  {
    nome: "ritfer-tema-claro.png", colunas: 3, largura: 2600,
    itens: [
      ["pc-light-02-hoje.png", "Hoje"],
      ["pc-light-06-estudo-verso.png", "Estudo"],
      ["pc-light-13-estudo-fim.png", "Fim da sessão"],
    ],
  },
];
if (process.argv[4] === "estresse") {
  const n = ["1a-frente", "1b-verso", "2a-frente", "2b-verso", "3a-frente", "3b-verso"];
  pranchas.length = 0;
  pranchas.push(
    { nome: "estresse-computador.png", colunas: 3, largura: 2600, itens: n.map((x) => [`pc-${x}.png`, x]) },
    { nome: "estresse-iphone.png", colunas: 6, largura: 2600, itens: n.map((x) => [`iphone-${x}.png`, x]) },
  );
}

const nav = await chromium.launch({ executablePath: exe });
for (const p of pranchas) {
  const pg = await nav.newPage({ viewport: { width: p.largura, height: 1000 } });
  await pg.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#e9eaf0;font:20px system-ui;color:#171a2c">
    <div style="display:grid;grid-template-columns:repeat(${p.colunas},1fr);gap:28px;padding:28px">
    ${p.itens.map(([n, t]) => `<figure style="margin:0"><img src="${img(n)}" style="width:100%;display:block;border-radius:10px;box-shadow:0 6px 24px -10px #0005">
      <figcaption style="margin-top:10px">${t}</figcaption></figure>`).join("")}
    </div></body></html>`);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: join(saida, p.nome), fullPage: true });
  await pg.close();
}
await nav.close();
console.log("pranchas em", saida);
