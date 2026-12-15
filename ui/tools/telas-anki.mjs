// Ritfer: copia as telas web do próprio Anki para a interface.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Origem: anki-upstream/out/sveltekit, gerada pelo build do Anki (docs/fase-0.md, seção 0.7).
// Destino: ui/public/anki-web (fora do git). O Vite copia public/ para dist/ e dist-pwa/, e daí
// as três cascas servem as telas: o protocolo `anki` do Tauri, o servidor de desenvolvimento e
// o PWA (o Caddy e o service worker). No index.html entram ritfer-anki.css (as cores e a fonte
// do Ritfer) e ritfer-anki.js (a altura para o iframe), de ui/telas-anki.
//
// Uso (na raiz do repositório): node ui/tools/telas-anki.mjs

import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const origem = join(raiz, "anki-upstream", "out", "sveltekit");
const destino = join(raiz, "ui", "public", "anki-web");
const nossos = join(raiz, "ui", "telas-anki");

if (!existsSync(join(origem, "index.html"))) {
  console.error(`não achei ${origem}\\index.html: compile antes as telas do Anki (docs/fase-0.md, seção 0.7)`);
  process.exit(1);
}

rmSync(destino, { recursive: true, force: true });
cpSync(origem, destino, { recursive: true });
for (const nome of ["ritfer-anki.css", "ritfer-anki.js"]) cpSync(join(nossos, nome), join(destino, nome));

// a página única do SvelteKit: os nossos dois arquivos entram antes do código do Anki.
// A política de conteúdo do Anki (meta, script-src 'self' + hashes) aceita roteiro externo da
// mesma origem; o roteiro de partida do SvelteKit não muda, então o hash dele continua valendo.
const pagina = join(destino, "index.html");
let html = readFileSync(pagina, "utf8");
const marca = '<link rel="stylesheet" href="/anki-web/ritfer-anki.css"><script src="/anki-web/ritfer-anki.js"></script>';
if (!html.includes("</head>")) {
  console.error("index.html sem </head>: o formato da página do Anki mudou");
  process.exit(1);
}
html = html.replace("</head>", `${marca}</head>`);
// sem linha de base: o roteiro de partida do SvelteKit usa caminhos relativos a partir da rota
writeFileSync(pagina, html);

let arquivos = 0;
let bytes = 0;
const contar = (pasta) => {
  for (const nome of readdirSync(pasta)) {
    const c = join(pasta, nome);
    const s = statSync(c);
    if (s.isDirectory()) contar(c);
    else {
      arquivos++;
      bytes += s.size;
    }
  }
};
contar(destino);
console.log(`telas do Anki copiadas para ui/public/anki-web: ${arquivos} arquivos, ${(bytes / 1048576).toFixed(1)} MB`);
