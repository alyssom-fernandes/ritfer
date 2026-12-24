// Ritfer: que palavras dos pares de sons regravar. Lê a medida de sotaque.py (que=pares) e escreve a lista que ele grava de
// novo várias vezes, para ficar com a gravação que mais separa a palavra da vizinha (que=regravar).
//   node conteudo/ferramentas/pares-regravar.mjs LINGUA MEDIDA.jsonl LISTA.jsonl
//   node conteudo/ferramentas/pares-regravar.mjs juntar MEDIDA.jsonl NOVA.jsonl SAIDA.jsonl   (a nova vale por cima)
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { readFileSync, writeFileSync } from "node:fs";
import { julgar } from "./pares-fora.mjs";

const linhas = (f) => readFileSync(f, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
const grava = (f, l) => writeFileSync(f, l.map((x) => JSON.stringify(x)).join("\n") + "\n");
/** as palavras de todo par que uma voz não separa, cada uma com todas as vizinhas de que precisa se distinguir */
export function aRegravar(medida) {
  const quer = new Set(julgar(medida).flatMap((p) => p.fora.flatMap((x) => [p.a, p.b].map((w) => x.v + "|" + w)))), r = new Map();
  for (const x of medida) {
    if (!quer.has(x.voz + "|" + x.t)) continue;
    const y = r.get(x.k) ?? { k: x.k, l: x.l, voz: x.voz, t: x.t, contras: [] };
    y.contras.push({ contra: x.contra, item: x.item, ...(x.controle ? { controle: true } : {}), margem: x.margem, palavra: x.palavra ?? 0 }); r.set(x.k, y);
  }
  return [...r.values()];
}
export function juntar(velha, nova) {
  const n = new Map(nova.map((x) => [x.k + "|" + x.contra, x]));
  return velha.map((x) => n.get(x.k + "|" + x.contra) ?? x);
}

if (process.argv[1]?.endsWith("pares-regravar.mjs")) {
  const [a, b, c, d] = process.argv.slice(2);
  if (a === "juntar") { const r = juntar(linhas(b), linhas(c)); grava(d, r); console.log(`${r.length} medidas, ${linhas(c).length} novas`); }
  else {
    const { ler } = await import("./conferir.mjs"), { falar } = await import("./montar-lingua.mjs");
    const porChave = new Map(falar(ler(a)).map((f) => [f.k, f])), r = aRegravar(linhas(b)).filter((x) => porChave.has(x.k)).map((x) => ({ ...porChave.get(x.k), ...x }));
    grava(c, r); console.log(`${a}: ${r.length} gravações para refazer`);
  }
}
