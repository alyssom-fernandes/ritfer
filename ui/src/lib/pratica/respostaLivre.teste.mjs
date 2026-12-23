// Ritfer: a resposta livre das situações, com frases escritas à mão e, nas cinco línguas, com o modelo de cada
// situação do acervo (que a própria regra tem de aceitar).
// Uso: node src/lib/pratica/respostaLivre.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { valeLivre } = await import("./respostaLivre.ts");

let certas = 0; const erradas = [];
const quer = (l, escrito, livre, esperado) => { if (valeLivre(escrito, livre, l) === esperado) certas++; else erradas.push(`${l}: "${escrito}" devia ${esperado ? "valer" : "não valer"}`); };
const agua = { aceita: ["water", "a glass of"], recusa: ["don't want"] };
quer("en", "Some water, please", agua, true); quer("en", "WATERS please", agua, true); quer("en", "water", agua, false);
quer("en", "I don't want water", agua, false); quer("en", "underwater basket", agua, false);
quer("en", "I know people", { aceita: ["know", "good"] }, false); quer("en", "I know a good place", { aceita: ["know", "good"] }, true);
quer("es", "que es esto", { aceita: ["qué es"] }, true); quer("fr", "je voudrais un cafe", { aceita: ["café"] }, true); quer("de", "ich möchte zahlen", { aceita: ["mochte"] }, true);
// sem espaço entre as palavras, em kana ou kanji, com pontuação larga
const cafe = { aceita: ["コーヒー", "珈琲"], recusa: ["いりません"] };
quer("ja", "コーヒーをください。", cafe, true); quer("ja", "こーひーを お願いします", cafe, true); quer("ja", "コーヒーはいりません", cafe, false); quer("ja", "お", cafe, false); quer("ja", "お茶をください", cafe, false);

for (const l of ["en", "es", "fr", "de", "ja"]) {
  const f = fileURLToPath(new URL(`../../../../conteudo/${l}/pratica/situacoes.json`, import.meta.url));
  if (!existsSync(f)) continue;
  for (const s of JSON.parse(readFileSync(f, "utf8"))) for (const [k, n] of Object.entries(s.nos)) if (n.livre) {
    if (valeLivre(n.livre.modelo, n.livre, l)) certas++; else erradas.push(`${l} ${s.id}/${k}: o próprio modelo não vale: "${n.livre.modelo}" (${n.livre.aceita.join(", ")})`);
  }
}
if (erradas.length) console.log(erradas.join("\n"));
console.log(`${certas} respostas certas, ${erradas.length} erradas`);
process.exit(erradas.length ? 1 : 0);
