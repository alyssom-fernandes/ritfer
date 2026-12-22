// Ritfer: serve a montagem do PWA para os testes.  node ui/tools/servir-pwa.mjs [PASTA] [PORTA]   (padrão: ui/dist-pwa na 8788)
// Serve a montagem do PWA como o Cloudflare serve (COOP/COEP, Range) e permite passar os dias:
// o cookie "viagem=N" adianta N dias o relógio da página e do núcleo (as pthreads do WebAssembly
// leem Date.now()). O relógio do computador não muda.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import http from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { join, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const R = resolve(process.argv[2] ?? fileURLToPath(new URL("../dist-pwa", import.meta.url))).replaceAll("\\", "/");
const PORTA = Number(process.argv[3] ?? 8788);
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".tsv": "text/tab-separated-values; charset=utf-8" };
const base = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp", "Cross-Origin-Resource-Policy": "same-origin", "Cache-Control": "no-cache" };
const VIAGEM = `(()=>{if(globalThis.__viajou)return;globalThis.__viajou=1;let d=0;try{if(typeof document!=="undefined"){d=+((/viagem=(-?[0-9.]+)/.exec(document.cookie)||[])[1]||0)}else{const x=new XMLHttpRequest();x.open("GET","/__viagem",false);x.send();d=+x.responseText||0}}catch(e){}if(!d)return;const D=Date,o=d*864e5;class V extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+o)}static now(){return D.now()+o}}globalThis.Date=V})();\n`;
const SEM_GUARDAR = `self.addEventListener("fetch",(e)=>{if(new URL(e.request.url).pathname.startsWith("/__viagem"))e.stopImmediatePropagation()});\n`;
const cookie = (q) => Number((/viagem=(-?[0-9.]+)/.exec(q.headers.cookie ?? "") ?? [])[1] ?? 0);

http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (p === "/__viagem") { r.writeHead(200, { ...base, "Content-Type": "text/plain", "Cache-Control": "no-store" }); return r.end(String(cookie(q))); }
  if (p === "/__viagem.js") { r.writeHead(200, { ...base, "Content-Type": "text/javascript", "Cache-Control": "no-store" }); return r.end(VIAGEM); }
  // o service worker não pode guardar o dia da viagem: sem isto, só o primeiro salto valia
  if (p === "/sw.js") { r.writeHead(200, { ...base, "Content-Type": "text/javascript", "Cache-Control": "no-store" }); return r.end(SEM_GUARDAR + readFileSync(join(R, p), "utf8")); }
  let f = join(R, p);
  if (!f.replaceAll("\\", "/").startsWith(R) || !existsSync(f) || statSync(f).isDirectory()) f = join(R, "index.html");
  const tipo = T[extname(f)] ?? "application/octet-stream";
  if (f.endsWith("index.html")) { r.writeHead(200, { ...base, "Content-Type": tipo }); return r.end(readFileSync(f, "utf8").replace("<head>", '<head><script src="/__viagem.js"></script>')); }
  if (/ritfer_wasm(\.[\w-]+)?\.js$/.test(f)) { r.writeHead(200, { ...base, "Content-Type": tipo }); return r.end(VIAGEM + readFileSync(f, "utf8")); }
  const tam = statSync(f).size;
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range ?? "");
  if (faixa) {
    const ini = faixa[1] ? Number(faixa[1]) : Math.max(0, tam - Number(faixa[2]));
    const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), tam - 1) : tam - 1;
    if (ini > fim) { r.writeHead(416, { ...base, "Content-Range": `bytes */${tam}` }); return r.end(); }
    r.writeHead(206, { ...base, "Content-Type": tipo, "Accept-Ranges": "bytes", "Content-Range": `bytes ${ini}-${fim}/${tam}`, "Content-Length": fim - ini + 1 });
    return createReadStream(f, { start: ini, end: fim }).pipe(r);
  }
  r.writeHead(200, { ...base, "Content-Type": tipo, "Content-Length": tam, "Accept-Ranges": "bytes" });
  createReadStream(f).pipe(r);
}).listen(PORTA, "127.0.0.1", () => console.log(`servindo ${R} em http://127.0.0.1:${PORTA} (PID ${process.pid})`));
