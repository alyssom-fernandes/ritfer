// Ritfer: prepara ui/dist-pwa para publicar (Cloudflare Pages): copia o núcleo em
// WebAssembly, os cabeçalhos e as rotas do Pages e escreve a lista do precache do service worker.
// Uso (depois de: VITE_RITFER_RELAY=wss://... npx vite build --mode pwa --outDir dist-pwa --emptyOutDir):
//   node tools/publicar-pwa.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { copyFileSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";
const ui = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const dist = join(ui, "dist-pwa");
const w = join(ui, "../experimentos/wasm/target/wasm32-unknown-emscripten/release");
copyFileSync(join(w, "ritfer-wasm.js"), join(dist, "ritfer_wasm.js"));
copyFileSync(join(w, "ritfer_wasm.wasm"), join(dist, "ritfer_wasm.wasm"));
for (const f of ["_headers", "_redirects"]) copyFileSync(join(ui, "../casca/cloudflare/pages", f), join(dist, f));
const todos = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? todos(p) : [p]; });
const lista = todos(dist).map((p) => "/" + relative(dist, p).replaceAll("\\", "/"))
  .filter((u) => !u.startsWith("/pacotes/en/pratica/audio/") && !/^\/(_headers|_redirects|sw\.js|precache\.json)$/.test(u));
writeFileSync(join(dist, "precache.json"), JSON.stringify(lista));
// a versão do cache do service worker sai do conteúdo publicado: muda sempre que algo muda, e o
// núcleo (servido do cache, sem ir à rede a cada abertura) é trocado junto com o resto
const resumo = createHash("sha256");
for (const p of todos(dist).filter((p) => !p.endsWith("sw.js")).sort()) resumo.update(p).update(readFileSync(p));
const sw = join(dist, "sw.js");
const versao = "ritfer-pwa-" + resumo.digest("hex").slice(0, 12);
writeFileSync(sw, readFileSync(sw, "utf8").replace(/const VERSAO = "[^"]*";/, `const VERSAO = "${versao}";`));
console.log("versão do cache: " + versao);
const grande = todos(dist).filter((p) => statSync(p).size > 25 * 1024 * 1024);
console.log(`${lista.length} arquivos no precache; ${todos(dist).length} no total` + (grande.length ? `; ACIMA DE 25 MiB: ${grande.join(", ")}` : ""));
