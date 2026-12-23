// Ritfer: prepara ui/dist-pwa para publicar (Cloudflare): copia o núcleo em WebAssembly com o
// resumo do conteúdo no nome, os cabeçalhos e as rotas, e escreve a lista do precache do service worker.
// Uso (depois de: VITE_RITFER_RELAY=wss://... npx vite build --mode pwa --outDir dist-pwa --emptyOutDir):
//   node tools/publicar-pwa.mjs            (prepara ui/dist-pwa, a pasta publicada)
//   node tools/publicar-pwa.mjs <pasta>    (outra pasta, para testar um build sem tocar na publicada)
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { copyFileSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
const ui = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const dist = process.argv[2] ? resolve(process.argv[2]) : join(ui, "dist-pwa");
const w = join(ui, "../experimentos/wasm/target/wasm32-unknown-emscripten/release");
const resumoDe = (...arquivos) => {
  const h = createHash("sha256");
  for (const a of arquivos) h.update(a);
  return h.digest("hex").slice(0, 12);
};

// O núcleo com o resumo no nome (ritfer_wasm.<resumo>.js/.wasm): a interface de uma publicação
// carrega exatamente o núcleo dela, e o service worker o serve do cache sem ir à rede. O nome vai
// para o index.html, onde ui/src/lib/wasm.ts e o service worker o leem.
for (const n of readdirSync(dist)) if (/^ritfer_wasm(\.[\w-]+)?\.(js|wasm)$/.test(n)) rmSync(join(dist, n));
const js = readFileSync(join(w, "ritfer-wasm.js"));
const wasm = readFileSync(join(w, "ritfer_wasm.wasm"));
const nucleo = `ritfer_wasm.${resumoDe(js, wasm)}`;
writeFileSync(join(dist, `${nucleo}.js`), js);
writeFileSync(join(dist, `${nucleo}.wasm`), wasm);
const indice = join(dist, "index.html");
const html = readFileSync(indice, "utf8").replace(/\s*<meta name="ritfer-nucleo"[^>]*>/, "");
if (!html.includes("</head>")) throw new Error("index.html sem </head>");
writeFileSync(indice, html.replace("</head>", `  <meta name="ritfer-nucleo" content="/${nucleo}">\n</head>`));
console.log("núcleo: " + nucleo);

for (const f of ["_headers", "_redirects"]) copyFileSync(join(ui, "../casca/cloudflare/pages", f), join(dist, f));
const todos = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? todos(p) : [p]; });
// a lista do precache leva o resumo de cada arquivo: na atualização, o service worker copia da
// versão guardada o que não mudou, em vez de baixar tudo de novo. O /index.html fica de fora: o
// Cloudflare o redireciona para /, que o service worker guarda à parte.
const lista = {};
for (const p of todos(dist).sort()) {
  const u = "/" + relative(dist, p).replaceAll("\\", "/");
  // as línguas e os baralhos prontos não entram: vêm quando a pessoa escolhe, com o tamanho à vista. Os leitores
  // de PDF e de foto (uns 7 MB) também não: vêm no primeiro arquivo aberto na criação, e ficam
  if (/^\/(pacotes|baralhos)\//.test(u) || /^\/assets\/(por\.traineddata|tesseract|worker\.min|pdf\.(worker\.)?min)[.-]/.test(u) || /^\/(_headers|_redirects|sw\.js|precache\.json|index\.html)$/.test(u)) continue;
  lista[u] = resumoDe(readFileSync(p));
}
writeFileSync(join(dist, "precache.json"), JSON.stringify(lista));
// a versão do cache do service worker sai do conteúdo publicado: muda sempre que algo muda, e o
// núcleo (servido do cache, sem ir à rede a cada abertura) é trocado junto com o resto
const resumo = createHash("sha256");
for (const p of todos(dist).filter((p) => !p.endsWith("sw.js")).sort()) resumo.update(p.slice(dist.length)).update(readFileSync(p));
const sw = join(dist, "sw.js");
const versao = "ritfer-pwa-" + resumo.digest("hex").slice(0, 12);
writeFileSync(sw, readFileSync(sw, "utf8").replace(/const VERSAO = "[^"]*";/, `const VERSAO = "${versao}";`));
console.log("versão do cache: " + versao);
// o núcleo podado (só pt-BR e inglês) tem ~10 MB; acima de 15 MB o [patch] das traduções não
// entrou (por exemplo, o repositório mudou de pasta) e o app voltaria a pesar 26 MB sem aviso
const nucleoWasm = todos(dist).find((p) => /ritfer_wasm\.[0-9a-f]+\.wasm$/.test(p));
if (nucleoWasm && statSync(nucleoWasm).size > 15 * 1024 * 1024) {
  console.error("PARE: o núcleo tem " + (statSync(nucleoWasm).size / 1048576).toFixed(1) + " MB; o patch das traduções não entrou (veja experimentos/wasm/patches/README.md).");
  process.exit(1);
}
const grande = todos(dist).filter((p) => statSync(p).size > 25 * 1024 * 1024);
console.log(`${Object.keys(lista).length} arquivos no precache; ${todos(dist).length} no total` + (grande.length ? `; ACIMA DE 25 MiB: ${grande.join(", ")}` : ""));
