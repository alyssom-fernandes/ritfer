// O Hoje em janelas reais: rolagem e se o botão de estudar cabe na primeira tela.
// Uso: node tools/medir-hoje.mjs [URL] [PASTA_CAPTURAS]
import { chromium } from "playwright-core";
import { join } from "node:path";
import { homedir } from "node:os";
const url = process.argv[2] ?? "http://127.0.0.1:5173/";
const saida = process.argv[3];
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const b = await chromium.launch({ executablePath: exe });
// janela (px da tela) e escala do Windows; a área em px CSS é janela / escala
const casos = [
  ["1366×768 inteira", 1366, 768, 1],
  ["1366×688 app maximizado (barra de título e de tarefas)", 1366, 688, 1],
  ["1366×638 Chrome com abas", 1366, 638, 1],
  ["1366×688 a 125%", 1366, 688, 1.25],
  ["1366×688 a 150%", 1366, 688, 1.5],
  ["1280×720 app maximizado", 1280, 720 - 80, 1],
  ["1920×1080 a 150%", 1920, 1080 - 80, 1.5],
];
for (const [nome, w, h, z] of casos) {
  for (const tema of ["dark"]) {
    const ctx = await b.newContext({ viewport: { width: Math.round(w / z), height: Math.round(h / z) }, deviceScaleFactor: z, colorScheme: tema });
    const pg = await ctx.newPage();
    await pg.goto(url + "#sem-guia");
    await pg.evaluate(() => localStorage.setItem("ritfer:guia-visto", "1"));
    await pg.waitForSelector(".comecar");
    await new Promise((r) => setTimeout(r, 900));
    const m = await pg.evaluate(() => {
      const c = document.querySelector(".comecar").getBoundingClientRect();
      return { css: `${innerWidth}×${innerHeight}`, rolagem: document.scrollingElement.scrollHeight - innerHeight, botaoVisivel: c.bottom <= innerHeight && c.top >= 0 };
    });
    console.log(nome.padEnd(56), JSON.stringify(m));
    if (saida) await pg.screenshot({ path: join(saida, `hoje-${w}x${h}-${z}.png`) });
    await ctx.close();
  }
}
await b.close();
