// Ritfer: capturas dos cartões difíceis (texto longo, imagem, cloze), no computador e no iPhone.
// Uso: node tools/estresse.mjs PASTA_DE_SAIDA [URL]
// Precisa do Vite e do servidor_dev com uma coleção que tenha o baralho "Estresse".
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const saida = process.argv[2] ?? "estresse";
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const nav = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", body: JSON.stringify(corpo) }).then((r) => r.json());
const inicial = (await pedir({ m: "backup_criar" })).nome;

for (const f of [
  { nome: "pc", viewport: { width: 1280, height: 820 }, escala: 1 },
  { nome: "iphone", viewport: { width: 390, height: 844 }, escala: 2, toque: true },
]) {
  await pedir({ m: "backup_restaurar", nome: inicial });
  const ctx = await nav.newContext({ viewport: f.viewport, deviceScaleFactor: f.escala, colorScheme: "dark", hasTouch: !!f.toque, isMobile: !!f.toque });
  const pg = await ctx.newPage();
  await pg.goto(url);
  await pg.waitForSelector("tbody th button");
  await pg.click("tbody th button:has-text('Estresse')");
  await pg.mouse.move(1, 1);
  for (let i = 1; i <= 3; i++) {
    await pg.waitForSelector(".palco iframe");
    await espera(700);
    await pg.screenshot({ path: join(saida, `${f.nome}-${i}a-frente.png`) });
    await pg.keyboard.press("Space");
    await espera(700);
    await pg.screenshot({ path: join(saida, `${f.nome}-${i}b-verso.png`) });
    await pg.keyboard.press("4");
    await espera(500);
  }
  await ctx.close();
}
await nav.close();
console.log("capturas em", saida);
