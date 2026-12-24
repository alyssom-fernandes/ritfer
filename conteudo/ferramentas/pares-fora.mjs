// Ritfer: que voz não serve para que par de sons. Lê a medida de sotaque.py (que=pares) e grava conteudo/<l>/pares-fora.json,
// { palavra: [vozes] }, que o montador usa. Uso: node conteudo/ferramentas/pares-fora.mjs LINGUA MEDIDA.jsonl [gravar]
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
//
// Duas máquinas dizem o quanto cada gravação soa mais como a palavra do que como a vizinha: uma ouve sons (margem) e a outra,
// palavras (palavra). As duas puxam para um dos lados (Whisper escreve sempre a palavra mais comum), então vale a média dos dois
// lados do par: o puxão se cancela e sobra a diferença que a voz fez de verdade.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;
/** a voz separa o par? as duas ouvem a diferença, ou uma delas a ouve muito bem e a outra não a nega */
export const separa = (sons, palavras) => (sons > 0.6 && palavras > 0.6) || (sons >= 2 && palavras > -0.5) || (palavras >= 2.5 && sons > 0.3);
/** por par: que vozes separam e quais não */
export function julgar(linhas) {
  const pares = new Map();
  for (const x of linhas) {
    const nome = [x.item, ...[x.t, x.contra].sort()].join("|"), p = pares.get(nome) ?? { item: x.item, a: x.t, b: x.contra, vozes: {} };
    pares.set(nome, p); (p.vozes[x.voz] ??= {})[x.t] = x;
  }
  return [...pares.values()].map((p) => {
    const boas = [], fora = [];
    for (const [v, lados] of Object.entries(p.vozes)) {
      const l = Object.values(lados), s = media(l.map((x) => x.margem)), w = media(l.map((x) => x.palavra ?? 0));
      (l.length === 2 && separa(s, w) ? boas : fora).push({ v, s: +s.toFixed(1), w: +w.toFixed(1) });
    }
    return { ...p, boas, fora };
  });
}

if (process.argv[1]?.endsWith("pares-fora.mjs")) {
  const [l, arq, gravar] = process.argv.slice(2), r = julgar(readFileSync(arq, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x)));
  const fora = {}, sem = [];
  for (const p of r) {
    if (p.boas.length < 2) { sem.push(`${p.item} ${p.a} × ${p.b}: ${[...p.boas, ...p.fora].map((x) => `${x.v} ${x.s}/${x.w}`).join(", ")}`); }
    for (const x of p.fora) for (const w of [p.a, p.b]) (fora[w] ??= new Set()).add(x.v);
  }
  console.log(`${l}: ${r.length} pares, ${r.reduce((s, p) => s + p.fora.length, 0)} de ${r.reduce((s, p) => s + p.boas.length + p.fora.length, 0)} gravações de par fora; ${sem.length} pares com menos de duas vozes boas`);
  for (const x of sem) console.log("  " + x);
  if (gravar === "gravar") writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", l, "pares-fora.json"), JSON.stringify(Object.fromEntries(Object.entries(fora).sort(([a], [b]) => a < b ? -1 : 1).map(([w, v]) => [w, [...v].sort()])), null, 1) + "\n");
}
