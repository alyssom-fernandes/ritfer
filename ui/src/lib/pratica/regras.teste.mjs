// Ritfer: teste do revisor de escrita (regras.ts). Frases corretas não podem gerar marca de
// "erro" (nem de dica, exceto os falsos cognatos, que são só lembrete); frases com o erro típico
// têm de gerar a marca certa. Rodar com Node 24 (tira os tipos do TypeScript sozinho), na pasta ui:
//   node src/lib/pratica/regras.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { revisar } from "./regras.ts";

/** corretas: nenhuma marca */
const CORRETAS = [
  // as da tabela do relatório 04
  "I have 5 years of experience in software.",
  "Have a nice day!",
  "Have some water.",
  "I work for a big company.",
  "I know for sure that it works.",
  "I have lived here since last year.",
  "I have grown a lot in the last year.",
  "The money is on the table.",
  "It is a more long-term plan.",
  // outras comuns no trabalho e no dia a dia
  "I have worked here for the last year.",
  "I work for 8 hours a day.",
  "When you go there, call me.",
  "What you need is a good night of sleep.",
  "How we work matters more than where.",
  "Has anyone seen my keys?",
  "I have lost the keys I bought last week.",
  "I have been there, but I went last year.",
  "My friends don't like coffee.",
  "She is married with two kids.",
  "I read a news story about it.",
  "We need a feedback loop in the team.",
  "I have more old books than new ones.",
  "Why did the mistakes happen?",
  "Let it go.",
  "Does she have a car?",
  "I made him work late.",
  "In the next week we will finish the project.",
  "I feel better in spring.",
  "He is good at math.",
  "I am an engineer.",
  "She has 30 days to finish the report.",
  "I have been working here since 2020.",
  "Since I need money, I work on weekends.",
  "I'm looking forward to seeing you.",
  "They have two kids and a dog.",
  "It depends on the weather.",
  "I have a meeting at 3 pm.",
  "We discussed the plan yesterday.",
  "Life is short.",
  "I'm a software developer.",
  "I'm a developer-friendly designer.",
  "We have two years.",
  "I have 2 years left to finish.",
  "I have 30 years to pay the house.",
  "We have two years and a lot of work.",
  "When do you work?",
  // passado (E1): o presente é o certo quando o momento passado é de outro verbo
  "I went to the beach yesterday.",
  "Did you go to the beach yesterday?",
  "I didn't see him last night.",
  "I saw them play last night.",
  "I go to the gym they opened last year.",
  "I go to the gym opened last year.",
  "I work with people I met last year.",
  "We use last year's numbers.",
  "I watch last night's game again.",
  "I go there every day, but yesterday I stayed home.",
  "Yesterday I went to work late.",
  "They call it yesterday's news.",
  "You make it look easy.",
  "The indigenous peoples of Brazil speak many languages.",
  "The peoples of the Amazon need the river.",
  "Many people live here.",
  "I am of Italian descent.",
  "The company was founded in 1990.",
  "I need speed.",
];

/** com erro: a marca esperada (padrão) e, se dado, um pedaço da sugestão */
const ERRADAS = [
  ["I have 30 years.", "be-have", "I am 30 years old"],
  // a frase do varrer-erros: a idade seguida de "and" também é erro
  ["I have 30 years and I live here.", "be-have", "I am 30 years old"],
  ["He has 40 years and two kids.", "be-have", "He is 40 years old"],
  ["She has 25 years old.", "be-have", "is 25 years old"],
  ["They have 40 years old.", "be-have", "are 40 years old"],
  ["I am looking forward to see you.", "ing", "seeing"],
  ["I'm looking forward to have lunch with you.", "ing", "having"],
  ["Has a lot of people here.", "there-is", "There are"],
  ["I live here since 2019.", "pp-past", "have lived"],
  ["I work here for two years.", "pp-past", "have worked"],
  ["I have seen him yesterday.", "pp-past"],
  ["She is more tall than me.", "comparativos", "taller"],
  ["I will travel in next week.", "preposicoes-tempo", "next week"],
  ["It depends of the weather.", "regencia", "depends on"],
  ["He don't like it.", "terceira", "doesn't"],
  ["She work here.", "terceira", "works"],
  ["Where you live?", "auxiliares", "do you live"],
  ["Did you went there?", "auxiliares", "go"],
  ["I need an advice about it.", "incontaveis"],
  ["I am engineer.", "artigos", "an engineer"],
  ["He said me the truth.", "say-tell", "told me"],
  ["I did a mistake.", "make-do", "made"],
  ["I am here since two years.", "for-since", "for two years"],
  // E1: passavam em silêncio, e a tela dizia "nenhum erro"
  ["I go to the beach yesterday.", "passado", "went to the beach yesterday"],
  ["Yesterday I go to the beach.", "passado", "I went"],
  ["We buy a car last week.", "passado", "bought"],
  ["They travel to Bahia two years ago.", "passado", "traveled"],
  ["I eated rice and beans.", "passado", "ate"],
  ["She goed home.", "passado", "went"],
  ["There are many peoples in my city.", "plural", "people"],
  ["The peoples are friendly.", "plural", "people"],
  ["I am of Brazil.", "regencia", "from Brazil"],
];

let falhas = 0;
for (const f of CORRETAS) {
  const marcas = revisar(f).filter((a) => a.padrao !== "falsos-cognatos");
  if (marcas.length) { falhas++; console.log(`FALHA (marcou frase correta): "${f}" → ${marcas.map((a) => `${a.padrao} [${a.grau}] "${a.trecho}" → "${a.sugestao}"`).join("; ")}`); }
}
for (const [f, padrao, sug] of ERRADAS) {
  const a = revisar(f).find((x) => x.padrao === padrao && x.grau === "erro");
  if (!a) { falhas++; console.log(`FALHA (não marcou): "${f}" esperava ${padrao}; deu ${JSON.stringify(revisar(f).map((x) => x.padrao))}`); }
  else if (sug && !a.sugestao.includes(sug)) { falhas++; console.log(`FALHA (sugestão): "${f}" → "${a.sugestao}", esperava conter "${sug}"`); }
}
console.log(`${CORRETAS.length} corretas, ${ERRADAS.length} com erro: ${falhas ? `${falhas} falha(s)` : "tudo certo"}`);

// o conteúdo dos exercícios: o que a tela precisa para não ficar sem tradução, sem modelo ou injusta
const PASTA = process.env.RITFER_PRATICA ?? new URL("../../../public/pacotes/en/pratica/", import.meta.url);
const ler = (n) => JSON.parse(readFileSync(typeof PASTA === "string" ? join(PASTA, n) : new URL(n, PASTA), "utf8"));
const lista = (j) => (Array.isArray(j) ? j : Object.values(j).find(Array.isArray));
const conta = (nome, ruins) => { if (ruins.length) { falhas++; console.log(`FALHA (conteúdo): ${nome}: ${ruins.length}, como ${JSON.stringify(ruins[0]).slice(0, 140)}`); } };
const pontos = lista(ler("contrastes.json"));
conta("item de contraste sem tradução", pontos.flatMap((p) => p.itens).filter((i) => !i.pt));
conta("item de contraste com opção repetida ou certa fora da lista", pontos.flatMap((p) => p.itens).filter((i) => new Set(i.o).size !== i.o.length || !i.o[i.c]));
conta("fala conectada sem tradução", lista(ler("conectada.json")).filter((f) => !f.pt));
conta("pergunta de falar sem resposta modelo", lista(ler("fala.json")).filter((f) => !f.modelo));

// ouvir um cartão: cada trecho na voz dele, sem a fonética nem a definição em inglês
try {
  const { trechos } = await import("../trechos.ts");
  const en = new Set("the crocodile slept near river a large reptile that lives in water animal head part of body".split(" "));
  const ingles = (t) => { const ws = t.toLowerCase().match(/[\p{L}]+/gu) ?? []; return ws.filter((w) => en.has(w)).length / (ws.length || 1) > 0.5; };
  const semHtml = (h) => h.replace(/<[^>]+>/g, " ").trim();
  for (const [html, quer] of [
    ["<b>crocodile</b> /ˈkɹɒkədaɪl/<br>(a large (reptile) that lives in water) crocodilo / jacaré", [["en-US", "crocodile"], ["pt-BR", "crocodilo / jacaré"]]],
    ["<b>animal</b><br>(a large part of the body) animal", [["en-US", "animal"], ["pt-BR", "animal"]]],
    ["The crocodile slept near the river.", [["en-US", "The crocodile slept near the river."]]],
    ["<div>a cabeça</div><div>(parte do corpo)</div>", [["pt-BR", "a cabeça"], ["pt-BR", "parte do corpo"]]],
  ]) {
    const deu = trechos(html, semHtml, ingles).map((x) => [x.lang, x.texto]);
    if (JSON.stringify(deu) !== JSON.stringify(quer)) { falhas++; console.log(`FALHA (trechos): ${html} → ${JSON.stringify(deu)}`); }
  }
  const { detalhes } = await import("../digitada.ts");
  for (const [a, b, quer] of [["paris", "Paris", ["maiúscula ou minúscula"]], ["belem.", "Belém", ["pontuação", "acento", "maiúscula ou minúscula"]], ["Belém", "Belém", []], ["ano", "año", null], ["Lisboa", "Paris", null], ["it’s ok", "it's ok", ["pontuação"]], ["", "Paris", null]]) {
    const deu = detalhes(a, b);
    if (JSON.stringify(deu) !== JSON.stringify(quer)) { falhas++; console.log(`FALHA (digitada): "${a}" × "${b}" → ${JSON.stringify(deu)}`); }
  }
} catch (e) { falhas++; console.log(`FALHA (módulos): ${e.message}`); }
console.log(falhas ? `${falhas} falha(s) no total` : "conteúdo, trechos e resposta digitada: tudo certo");
if (falhas) process.exitCode = 1;
