// Ritfer: corrige a tabela forma -> lema (formas.json) que sai do Wiktionary.
// Copyright (C) 2026 Alyssom Fernandes
// Licença do script: GNU AGPL-3.0-or-later. O formas.json leva a licença dos dados (CC BY-SA 4.0).
//
// Uso: node conteudo/ferramentas/formas.mjs [--conferir]
//   corrige ui/public/pacotes/en/formas.json no lugar (sem baixar o Kaikki de novo);
//   com --conferir, só mostra as 200 palavras mais frequentes que têm lema e o que mudaria.
// O pacote.mjs chama corrigirFormas() antes de gravar, então o erro não volta na próxima geração.
//
// Por que existe: o Kaikki junta numa entrada só todas as classes de uma palavra, e o gerador
// guardava o primeiro "form of" que aparecia. Assim "is" virou o plural da letra "i", "his" o
// plural de "hi", "did" uma forma de "de", "come" de "cum", "book" o passado dialetal de
// "bake", e as formas listadas noutras entradas puxavam pronomes ("they" -> "it",
// "he" -> "himself"). No leitor, tocar "is" abria o verbete da letra "i", e as contas de
// palavras conhecidas juntavam palavras diferentes.

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** Palavras gramaticais: cada uma é o próprio lema (o verbete delas é o delas). */
export const FECHADAS = new Set(`
i me my mine myself you your yours yourself yourselves he him his himself she her hers herself
it its itself we us our ours ourselves they them their theirs themselves one ones
this that these those a an the some any no every each either neither all both few many much more most less least
other another such what which who whom whose where when why how whatever whoever
in on at as of to for from with by about into onto over under up down out off than then so
but or and nor if because while during before after since until till through without within
among between against near across along around behind beyond below above upon toward towards via
can could may might must shall should will would ought need dare
not never also just only even still yet already ever very too quite rather
able well good old new here there now
`.trim().split(/\s+/));

/** Lemas certos que o Wiktionary atrapalha (verbos auxiliares e irregulares muito comuns). */
const CERTOS = {
  is: "be", am: "be", are: "be", was: "be", were: "be", been: "be", being: "be", "isn't": "be",
  has: "have", had: "have", having: "have",
  does: "do", did: "do", done: "do", doing: "do",
  came: "come", comes: "come", coming: "come",
  feels: "feel", felt: "feel", feeling: "feel",
  went: "go", gone: "go", goes: "go", going: "go",
  better: "good", best: "good", worse: "bad", worst: "bad",
};

/** Palavras com verbete próprio que a regra de frequência não pega (o lema errado é comum). */
const ERRADAS = new Set(["pen", "low", "shore", "spice", "thou"]);

/**
 * Tira os lemas errados: palavra gramatical, lema que não é palavra ("@"), pronome reflexivo
 * como lema, lema que é ele mesmo uma flexão da forma ("feel" -> "feels") e, para uma forma
 * que tem verbete próprio, um lema raro e sem parentesco de grafia ("come" -> "cum").
 * Devolve a tabela nova e a lista do que mudou.
 */
export function corrigirFormas(formas, dic, freq) {
  const posicao = new Map(freq.map((w, i) => [w, i]));
  const rank = (w) => posicao.get(w) ?? Infinity;
  const mudou = [];
  const nova = {};
  for (const [forma, lema] of Object.entries(formas)) {
    let certo = lema;
    if (CERTOS[forma]) certo = CERTOS[forma];
    else if (FECHADAS.has(forma) || ERRADAS.has(forma)) certo = null;
    else if (!/^[a-z][a-z'-]*$/.test(lema)) certo = null;
    else if (/(self|selves)$/.test(lema)) certo = null;
    else if (lema.startsWith(forma) && /^(s|es|ed|d|ing|er|est)$/.test(lema.slice(forma.length))) certo = null;
    else if (dic[forma]) {
      // a forma tem verbete: o lema só vale se for comum ou parente na grafia (o radical)
      const parente = forma.slice(0, 3) === lema.slice(0, 3) || lema.length <= 3 && forma.startsWith(lema.slice(0, 2));
      if (!parente && rank(lema) > rank(forma) * 3) certo = null;
      if (rank(lema) === Infinity) certo = null;
    }
    if (certo !== lema) mudou.push([forma, lema, certo]);
    if (certo && certo !== forma) nova[forma] = certo;
  }
  // as formas certas que o Wiktionary não trouxe
  for (const [forma, lema] of Object.entries(CERTOS)) if (!(forma in formas)) { nova[forma] = lema; mudou.push([forma, null, lema]); }
  return { formas: nova, mudou };
}

// uso direto: corrige o arquivo do pacote
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pasta = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "ui", "public", "pacotes", "en");
  const ler = (n) => JSON.parse(readFileSync(join(pasta, n), "utf8"));
  const formas = ler("formas.json");
  const dic = ler("dicionario.json");
  const freq = ler("frequencia.json");
  const { formas: nova, mudou } = corrigirFormas(formas, dic, freq);
  if (process.argv.includes("--conferir")) {
    const top = freq.slice(0, 200).filter((w) => w in nova || w in formas);
    console.log("as 200 mais frequentes com lema (forma: antes -> depois):");
    for (const w of top) console.log(`  ${w}: ${formas[w] ?? "-"} -> ${nova[w] ?? "(ela mesma)"}`);
    console.log(`${mudou.length} mudanças no total`);
  } else {
    writeFileSync(join(pasta, "formas.json"), JSON.stringify(nova));
    console.log(`formas.json: ${Object.keys(formas).length} -> ${Object.keys(nova).length} formas; ${mudou.length} mudanças`);
  }
}
