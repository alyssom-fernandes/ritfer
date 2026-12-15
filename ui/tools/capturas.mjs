// Ritfer: capturas de todas as telas e estados, para revisão de design.
// Uso: node tools/capturas.mjs PASTA_DE_SAIDA [URL]
// Precisa do Vite (npm run dev) e do servidor_dev com a coleção de demonstração.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const saida = process.argv[2] ?? "capturas";
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const navegador = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const so = process.argv[4]; // opcional: "pc" ou "iphone"

// cada formato e tema começa da mesma coleção: um backup feito agora e restaurado antes de cada um
const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", body: JSON.stringify(corpo) }).then((r) => r.json());
const inicial = (await pedir({ m: "backup_criar" })).nome;
if (!inicial) throw new Error("o servidor_dev não criou o backup inicial");

const formatos = [
  { nome: "pc", viewport: { width: 1280, height: 820 }, escala: 1 },
  { nome: "iphone", viewport: { width: 390, height: 844 }, escala: 2, toque: true },
].filter((f) => !so || f.nome === so);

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
    await pg.goto(url + "#boas-vindas");
    await espera(900);
    await foto("01-boas-vindas");

    await pg.goto(url);
    await pg.waitForSelector(".comecar");
    await espera(1200);
    await foto("02-hoje");
    if (f.nome === "pc") {
      const b = await (await pg.$(".linha svg")).boundingBox();
      await pg.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.5);
      await foto("03-hoje-dica");
      await pg.mouse.move(0, 0);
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

    await pg.click("nav button:has-text('Dados')");
    await pg.waitForSelector("h1:has-text('Dados')");
    await foto("10-dados");
    await pg.click("button:has-text('Criar backup agora')");
    await pg.waitForSelector(".aviso", { timeout: 20000 });
    await foto("11-dados-backup");
    await pg.click(".lista button:has-text('Restaurar')");
    await foto("12-dados-confirmar-restaurar");

    // Baralhos: a árvore, a busca com a sintaxe do Anki e a edição a partir de um resultado
    await pg.click("nav button:has-text('Baralhos')");
    await pg.waitForSelector("tbody .estudar");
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
      await pg.keyboard.press("Space");
      await espera(120);
      await pg.keyboard.press("3");
      await espera(280);
    }
    await foto("13-estudo-fim");
    if (erros.length) console.log(f.nome, tema, "erros na página:", erros);
    await ctx.close();
  }
}
await navegador.close();
console.log("capturas em", saida);
