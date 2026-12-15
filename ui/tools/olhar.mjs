// Ritfer: captura rápida de uma tela, com a rolagem vertical e lateral medidas.
// Uso: node tools/olhar.mjs SAIDA.png LARGURA ALTURA [dark|light] [passos...]
// Cada passo é um seletor para clicar, ou "goto:?x#hash", "eval:código", "tecla:Tecla", "esperar:ms".
// Precisa do Vite e do servidor_dev; abre com "#sem-guia" para a visita guiada não aparecer.
import { chromium } from "playwright-core";
import { join } from "node:path";
import { homedir } from "node:os";
const [saida, w, h, tema = "dark", ...passos] = process.argv.slice(2);
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const b = await chromium.launch({ executablePath: exe });
const movel = +w < 720;
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, colorScheme: tema, hasTouch: movel, isMobile: movel });
const pg = await ctx.newPage();
pg.on("pageerror", (e) => console.log("ERRO", String(e)));
await pg.goto("http://127.0.0.1:5173/#sem-guia");
await pg.evaluate(() => localStorage.setItem("ritfer:guia-visto", "1"));
await new Promise((r) => setTimeout(r, 1500));
for (const p of passos) {
  if (p.startsWith("goto:")) { await pg.goto("http://127.0.0.1:5173/" + p.slice(5)); await new Promise((r) => setTimeout(r, 1500)); }
  else if (p.startsWith("eval:")) await pg.evaluate(p.slice(5));
  else if (p.startsWith("tecla:")) await pg.keyboard.press(p.slice(6));
  else if (p.startsWith("esperar:")) await new Promise((r) => setTimeout(r, +p.slice(8)));
  else await pg.click(p);
  await new Promise((r) => setTimeout(r, 700));
}
await pg.mouse.move(1, 1);
await new Promise((r) => setTimeout(r, 400));
const m = await pg.evaluate(() => ({ rolagem: document.scrollingElement.scrollHeight - innerHeight, largura: document.scrollingElement.scrollWidth - innerWidth }));
console.log(saida, JSON.stringify(m));
await pg.screenshot({ path: saida });
await b.close();
