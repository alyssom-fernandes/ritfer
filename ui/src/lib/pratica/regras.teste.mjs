// Ritfer: teste do revisor de escrita (regras.ts). Frases corretas não podem gerar marca de
// "erro" (nem de dica, exceto os falsos cognatos, que são só lembrete); frases com o erro típico
// têm de gerar a marca certa. Rodar com Node 24 (tira os tipos do TypeScript sozinho), na pasta ui:
//   node src/lib/pratica/regras.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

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
if (falhas) process.exitCode = 1;
