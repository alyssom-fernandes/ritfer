// Ritfer: monta pranchas com várias capturas, para mostrar o app a outras pessoas.
// Uso: node tools/montagem.mjs PASTA_CAPTURAS PASTA_SAIDA [estresse]
// A prancha das novidades também lê PASTA_CAPTURAS/../estresse e PASTA_CAPTURAS/../estados
// (saídas de tools/estresse.mjs e tools/estados.mjs), quando existirem.
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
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
      ["pc-dark-05-estudo-frente.png", "Sessão do plano (baralho Recuperação, cota 10): a pergunta"],
      ["pc-dark-06-estudo-verso.png", "Sessão do plano: a resposta e as quatro notas"],
      ["pc-dark-07-estudo-compasso.png", "Sessão do plano: 6 de 10 batidas no compasso"],
      ["pc-dark-13-estudo-fim.png", "Outra sessão, no baralho Estresse (5 cartões): o fim"],
      ["pc-dark-09-hoje-depois.png", "Hoje, depois da sessão do plano (uma resposta desfeita)"],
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
      ["iphone-dark-13-estudo-fim.png", "Fim (baralho Estresse)"],
    ],
  },
  {
    nome: "ritfer-tema-claro.png", colunas: 3, largura: 2600,
    itens: [
      ["pc-light-02-hoje.png", "Hoje"],
      ["pc-light-06-estudo-verso.png", "Estudo"],
      ["pc-light-13-estudo-fim.png", "Fim (baralho Estresse)"],
    ],
  },
  {
    nome: "ritfer-baralhos-e-edicao.png", colunas: 3, largura: 2600,
    itens: [
      ["pc-dark-14-baralhos.png", "Baralhos: a árvore com as contagens de hoje"],
      ["pc-dark-15-baralhos-busca.png", "Busca de cartões com a sintaxe do Anki (/ ou Ctrl+K)"],
      ["pc-dark-16-editar-nota.png", "Editar a nota (também no estudo, tecla E)"],
      ["../estresse/pc-dark-5a-frente.png", "Resposta digitada: o campo fica abaixo do cartão"],
      ["../estresse/pc-dark-5b-verso.png", "Resposta digitada: a comparação do Anki no verso"],
      ["iphone-light-15-baralhos-busca.png", "Busca no iPhone"],
    ],
  },
  {
    nome: "ritfer-estados.png", colunas: 4, largura: 2600,
    itens: [
      ["../estados/pc-light-e01-sincronizando.png", "Sincronizando"],
      ["../estados/pc-light-e03-servidor-fora.png", "Servidor fora"],
      ["../estados/pc-light-e04-sem-internet.png", "Sem internet"],
      ["../estados/pc-light-e05-backup-falhou.png", "Backup que falhou"],
      ["../estados/pc-light-e06-restaurando.png", "Restaurando um backup"],
      ["../estados/pc-light-e07-baralho-sem-nada.png", "Baralho sem nada para hoje"],
      ["../estados/pc-light-e08-colecao-vazia.png", "Coleção vazia"],
      ["../estados/iphone-dark-e03-servidor-fora.png", "Servidor fora, no iPhone"],
    ],
  },
  {
    nome: "ritfer-acessibilidade.png", colunas: 4, largura: 2600,
    itens: [
      ["a11y-light-01-zoom200-hoje.png", "Zoom de 200% (640x410): Hoje"],
      ["a11y-light-07-zoom200-estudo-verso.png", "Zoom de 200%: estudo"],
      ["a11y-dark-09-fonte-grande-estudo-verso.png", "Fonte grande (150%): estudo"],
      ["a11y-light-02-linha-teclado.png", "Calendário do ritmo pelo teclado"],
    ],
  },
].filter((p) => p.itens.every(([n]) => existsSync(join(pasta, n))));
if (process.argv[4] === "estresse") {
  const n = ["1a-frente", "1b-verso", "2a-frente", "2b-verso", "3a-frente", "3b-verso", "4a-frente", "4b-verso", "5a-frente", "5b-verso"];
  pranchas.length = 0;
  for (const tema of ["dark", "light"]) {
    pranchas.push(
      { nome: `estresse-computador-${tema}.png`, colunas: 4, largura: 2600, itens: n.map((x) => [`pc-${tema}-${x}.png`, x]) },
      { nome: `estresse-iphone-${tema}.png`, colunas: 5, largura: 2600, itens: n.map((x) => [`iphone-${tema}-${x}.png`, x]) },
    );
  }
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
