// Ritfer: tira do pacote (ou dos lotes novos) a gravação de cada palavra dos pares de sons parecidos, com a palavra de
// que ela tem de se distinguir. Quem julga é o sotaque.py: "schon" tem de soar mais perto de "schon" que de "schön".
//   node conteudo/ferramentas/pares-som.mjs LINGUA PASTA [--levas PASTA]...
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ler, RAIZ } from "./conferir.mjs";
import { falar, fontesDeAudio } from "./montar-lingua.mjs";

const [lingua, pasta, ...resto] = process.argv.slice(2);
const levas = resto.flatMap((x, i) => (x === "--levas" ? [resolve(resto[i + 1])] : []));
const d = ler(lingua), porChave = new Map(falar(d).map((f) => [f.k, f]));
const fonte = fontesDeAudio(levas, join(RAIZ, "ui", "public", "pacotes", lingua));
mkdirSync(pasta, { recursive: true });
const lista = new Map();
let sem = 0;
for (const p of d.proprios.filter((x) => x.motor === "pares")) for (const x of p.itens) for (const [a, b, controle] of x.pares) {
  for (const [t, contra] of [[a, b], [b, a]]) for (const k of x.sons[t]) {
    if (!fonte.tem(k)) { sem++; continue; }
    writeFileSync(join(pasta, k + ".mp3"), fonte.mp3(k));
    lista.set(k + contra, { k, l: lingua, voz: porChave.get(k).voz, t, contra, item: `${p.ex}/${x.id}`, ...(controle ? { controle: true } : {}) });
  }
}
writeFileSync(join(pasta, "lista.jsonl"), [...lista.values()].map((x) => JSON.stringify(x)).join("\n") + "\n");
console.log(`${lingua}: ${lista.size} comparações, ${sem} palavras sem gravação`);
