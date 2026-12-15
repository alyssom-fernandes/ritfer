// Ritfer: gera os ícones a partir de casca/tauri/icone.svg (o "i" do logotipo, com o pingo em forma de cartão).
// Uso: node tools/icones.mjs [PASTA_DA_PROVA]
// - casca/tauri/icone-fonte.png (1024 px), de onde `npx tauri icon` gera casca/tauri/icons;
// - ui/public: icone-256.png, icone-512.png, icone-180.png (iPhone) e favicon.svg;
// - experimentos/wasm/web: icone-192.png, icone-512.png;
// - na pasta da prova (opcional): o ícone em 16, 32 e 180 px, ampliado 8x sem suavizar, e
//   em fundo claro e escuro, para conferir que se lê nos tamanhos pequenos.
import { chromium } from "playwright-core";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";

const raiz = resolve(import.meta.dirname, "..", "..");
const svg = readFileSync(join(raiz, "casca/tauri/icone.svg"), "utf-8");
const prova = process.argv[2];
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const nav = await chromium.launch({ executablePath: exe });
const pg = await nav.newPage();

async function png(tamanho, destino) {
  await pg.setViewportSize({ width: tamanho, height: tamanho });
  await pg.setContent(`<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${tamanho}" height="${tamanho}" `)}</body></html>`);
  await pg.screenshot({ path: destino, omitBackground: true, clip: { x: 0, y: 0, width: tamanho, height: tamanho } });
}

await png(1024, join(raiz, "casca/tauri/icone-fonte.png"));
await png(256, join(raiz, "ui/public/icone-256.png"));
await png(512, join(raiz, "ui/public/icone-512.png"));
await png(180, join(raiz, "ui/public/icone-180.png"));
copyFileSync(join(raiz, "casca/tauri/icone.svg"), join(raiz, "ui/public/favicon.svg"));
await png(192, join(raiz, "experimentos/wasm/web/icone-192.png"));
await png(512, join(raiz, "experimentos/wasm/web/icone-512.png"));

if (prova) {
  mkdirSync(prova, { recursive: true });
  for (const t of [16, 32, 180]) {
    await png(t, join(prova, `icone-${t}.png`));
  }
  // uma prancha: cada tamanho em tamanho real e ampliado 8x (pixelado), sobre claro e escuro
  const dados = (t) => readFileSync(join(prova, `icone-${t}.png`)).toString("base64");
  const celula = (t, fundo) => `<div style="background:${fundo};padding:16px;display:grid;gap:10px;justify-items:center;font:12px sans-serif;color:${fundo === "#fff" ? "#333" : "#ccc"}">
    <img src="data:image/png;base64,${dados(t)}" width="${t}" height="${t}">
    ${t < 100 ? `<img src="data:image/png;base64,${dados(t)}" width="${t * 8}" height="${t * 8}" style="image-rendering:pixelated">` : ""}
    <span>${t} px</span></div>`;
  await pg.setViewportSize({ width: 1100, height: 700 });
  await pg.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;align-items:start">
    ${[16, 32, 180].map((t) => celula(t, "#fff")).join("")}${[16, 32, 180].map((t) => celula(t, "#202124")).join("")}</body>`);
  await pg.screenshot({ path: join(prova, "prancha-icone.png"), fullPage: true });
}
await nav.close();
console.log("ícones gerados");
