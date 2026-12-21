// Teste do editor de oclusão: desenha retângulo, elipse e polígono numa imagem, cria a nota e
// estuda o baralho, capturando o editor e a frente de cada cartão. Restaura a coleção no fim.
// Uso: node tools/testar-oclusao.mjs PASTA IMAGEM [URL]
import { chromium } from "playwright-core";
import { join } from "node:path";
import { homedir } from "node:os";
const [saida, imagem, url = "http://127.0.0.1:5173/"] = process.argv.slice(2);
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then((r) => r.json());
const inicial = (await pedir({ m: "backup_criar" })).nome;
const b = await chromium.launch({ executablePath: exe });
const pg = await (await b.newContext({ viewport: { width: 1366, height: 768 }, colorScheme: "dark" })).newPage();
pg.on("pageerror", (e) => console.log("ERRO", String(e)));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await pg.goto(url + "#sem-guia");
  await pg.evaluate(() => localStorage.setItem("ritfer:guia-visto", "1"));
  await pg.click("[data-tela=baralhos]");
  await pg.click("button:has-text('Cartão com imagem')");
  await pg.setInputFiles(".escolher input", imagem);
  await pg.waitForSelector(".caixa img");
  await espera(600);
  const r = await (await pg.$(".caixa")).boundingBox();
  const p = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  // retângulo
  await pg.mouse.move(...p(0.1, 0.1)); await pg.mouse.down(); await pg.mouse.move(...p(0.35, 0.3), { steps: 5 }); await pg.mouse.up();
  // elipse
  await pg.keyboard.press("e");
  await pg.mouse.move(...p(0.55, 0.1)); await pg.mouse.down(); await pg.mouse.move(...p(0.9, 0.4), { steps: 5 }); await pg.mouse.up();
  // polígono: três pontos e Enter
  await pg.keyboard.press("p");
  for (const [x, y] of [[0.2, 0.6], [0.45, 0.55], [0.35, 0.9]]) await pg.mouse.click(...p(x, y));
  await pg.mouse.move(...p(0.25, 0.85));
  await pg.screenshot({ path: join(saida, "oclusao-editor-poligono-aberto.png") });
  await pg.keyboard.press("Enter");
  await espera(300);
  await pg.screenshot({ path: join(saida, "oclusao-editor.png") });
  await pg.fill(".oclusao .v-campo:has-text('Baralho') input", "Teste de oclusão");
  await pg.click("button:has-text('Criar 3 cartões')");
  await pg.waitForSelector(".oclusao .feito");
  console.log(await pg.textContent(".oclusao .feito"));
  // estudar o baralho novo
  await pg.click("[data-tela=baralhos]");
  await pg.waitForSelector(".baralho");
  await pg.click(".baralho:has-text('Teste de oclusão')"); await pg.click("dialog button:has-text('Estudar agora')");
  for (let i = 0; i < 3; i++) {
    await pg.waitForSelector(".palco iframe");
    await espera(900);
    await pg.screenshot({ path: join(saida, `oclusao-estudo-${i + 1}.png`) });
    await pg.keyboard.press("Space");
    await espera(500);
    await pg.keyboard.press("3");
    await espera(600);
    if (await pg.$(".fim")) break;
  }
} finally {
  await pedir({ m: "backup_restaurar", nome: inicial });
  await b.close();
}
