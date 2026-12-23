// Ritfer: as frases de uma palavra, achadas direto no texto, são as mesmas que sairiam de cortar todas as
// frases em palavras, e a busca não corta o que não precisa.
// Uso: node src/lib/lingua/frases.teste.mjs (com os pacotes montados em public/pacotes)
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import assert from "node:assert/strict";
import "../../../tools/ts-no-node.mjs";
import { pacote } from "../../../tools/pacote-no-teste.mjs";
const { Frases } = await import("./frases.ts");
const { baseDe, grafiasPorBase } = await import("./lemas.ts");
const { tokensDe } = await import("./conteudo.ts");

/** sorteio que sai igual toda vez */
const sorte = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
/** as que dão trabalho: contração, nome que também é verbo, apóstrofo, hífen, grafia que também é palavra portuguesa */
const DIFICEIS = {
  en: ["do", "be", "can", "will", "have", "leave", "a", "no", "o'clock", "mother-in-law", "see", "saw", "well", "I", "found"],
  es: ["ser", "ir", "vino", "venir", "talla", "tallar", "no", "qué", "año", "como", "hablar", "él", "sí"],
};
const CASOS = { en: { umaEm: 5, sorteadas: 90 }, es: { umaEm: 2, sorteadas: 90 } };

for (const [l, { umaEm, sorteadas }] of Object.entries(CASOS)) {
  const p = pacote(l), formas = p.ler("formas"), linhas = p.bruto("frases").split("\n").filter(Boolean);
  const tsv = [linhas[0], ...linhas.slice(1).filter((_, i) => i % umaEm === 0)].join("\n") + "\n";
  const frases = new Frases(l, tsv), todas = frases.todas(), ap = { l, cortes: null, formas, leituraDe: () => undefined };
  const lemas = (t) => new Set(tokensDe(ap, t.normalize("NFC")).filter((k) => k.palavra).map((k) => k.lema ?? baseDe(l, formas, k.t)));

  // o jeito antigo, que serve de gabarito: cortar tudo
  const indice = new Map(), cortadas = new Map();
  for (const f of todas) { const s = lemas(f.t); cortadas.set(f.id + f.ptId, s); for (const x of s) (indice.get(x) ?? indice.set(x, []).get(x)).push(f.id + f.ptId); }

  const volta = grafiasPorBase(formas), r = sorte(7), comuns = p.ler("frequencia").slice(0, 6000);
  const alvos = [...DIFICEIS[l].map((w) => baseDe(l, formas, w)), ...Array.from({ length: sorteadas }, () => baseDe(l, formas, comuns[Math.floor(r() * comuns.length)]))];
  let achadas = 0, olhadas = 0;
  for (const alvo of new Set(alvos)) {
    const grossas = frases.com([alvo, ...(volta.get(alvo) ?? [])]);
    const finas = grossas.filter((f) => cortadas.get(f.id + f.ptId).has(alvo)).map((f) => f.id + f.ptId);
    assert.deepEqual(finas, indice.get(alvo) ?? [], `${l}: as frases de "${alvo}" não batem`);
    achadas += finas.length; olhadas += grossas.length;
  }
  assert.ok(achadas > 1000, `${l}: poucas frases para valer como prova (${achadas})`);
  // o que fazia a tela travar: olhar o acervo inteiro para achar as frases de uma palavra
  assert.ok(olhadas < achadas * 1.6, `${l}: a peneira deixou passar demais (${olhadas} para ${achadas})`);
  assert.equal(frases.com(["zzzz"]).length, 0);
  assert.equal(frases.com([alvos[0]], () => true, 3).length, 3);
  console.log(`${l}: ${new Set(alvos).size} palavras, ${achadas} frases iguais às do corte inteiro; ${olhadas} olhadas de ${todas.length}`);
}

// a tradução e o autor não contam, e o fim do arquivo sem quebra de linha também se lê
const f = new Frases("en", "t\tpt\tid\taut\tptId\tptAut\tn\nI see.\tEu vejo o no.\t1\tno\t2\tb\t1\nThere is no way, don’t go.\tNão há como.\t3\ta\t4\tb\t0");
assert.deepEqual(f.com(["no"]).map((x) => x.id), ["3"]);
assert.deepEqual(f.com(["do"]).map((x) => [x.id, x.nativo]), [["3", false]]);
const ja = new Frases("ja", "t\tpt\n今日は学校へ行きました。\tHoje fui à escola.\n");
assert.equal(ja.com(["学校"]).length, 1);
console.log("frases: tudo certo");
