// Ritfer: pares palavra -> português para espanhol, francês, alemão e japonês, tirados das tabelas
// de tradução do Wiktionary em inglês (extração Kaikki, CC BY-SA 4.0). Cada tabela é de um sentido só:
// as palavras das línguas que aparecem na mesma tabela que o português dizem a mesma coisa.
// Lê o arquivo em fluxo; nada do original fica no disco.
// Uso: node conteudo/ferramentas/pivo.mjs SAIDA.jsonl [URL]
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { createWriteStream } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
const [saida, url = "https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz"] = process.argv.slice(2);
const LINGUAS = ["pt", "es", "fr", "de", "ja"];
const r = await fetch(url);
if (!r.ok) throw new Error(`${url}: ${r.status}`);
const out = createWriteStream(saida);
let entradas = 0, tabelas = 0;
const conta = Object.fromEntries(LINGUAS.map((l) => [l, 0]));
for await (const linha of createInterface({ input: Readable.fromWeb(r.body).pipe(createGunzip()), crlfDelay: Infinity })) {
  entradas++;
  if (!linha.includes('"translations"') || !/"(?:lang_code|code)": ?"pt"/.test(linha)) continue;
  let j; try { j = JSON.parse(linha); } catch { continue; }
  const grupos = new Map();
  for (const t of [...(j.translations ?? []), ...(j.senses ?? []).flatMap((s) => (s.translations ?? []).map((x) => ({ ...x, sense: x.sense ?? s.glosses?.at(-1) })))]) {
    const c = t.lang_code ?? t.code;
    if (!LINGUAS.includes(c) || !t.word) continue;
    // português só do Brasil ou sem marca: "Portugal" fica de fora
    if (c === "pt" && (t.tags ?? []).includes("Portugal") && !(t.tags ?? []).includes("Brazil")) continue;
    const k = t.sense ?? "";
    if (!grupos.has(k)) grupos.set(k, {});
    const g = grupos.get(k);
    (g[c] ??= []).push({ w: t.word, ...(t.alt ? { alt: t.alt } : {}), ...(t.roman ? { r: t.roman } : {}), ...((t.tags ?? []).length ? { g: t.tags.filter((x) => ["masculine", "feminine", "neuter", "Brazil", "informal", "formal", "colloquial", "slang", "vulgar", "archaic", "rare"].includes(x)) } : {}) });
  }
  for (const [s, g] of grupos) {
    if (!g.pt || Object.keys(g).length < 2) continue;
    tabelas++;
    for (const l of Object.keys(g)) conta[l]++;
    out.write(JSON.stringify({ en: j.word, pos: j.pos, s, ...g }) + "\n");
  }
}
await new Promise((ok) => out.end(ok));
console.log(`${entradas} entradas lidas, ${tabelas} tabelas com português e outra língua:`, conta);
