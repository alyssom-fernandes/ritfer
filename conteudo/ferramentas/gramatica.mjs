// Ritfer: passa as frases do acervo pelo LanguageTool, que já tem de estar no ar (.github/workflows/gramatica.yml).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/gramatica.mjs ENTRADA.jsonl LÍNGUA SAIDA.jsonl [porta]
// ENTRADA vem de para-gramatica.mjs. SAIDA tem uma linha por apontamento: de onde é, a regra, o trecho e a sugestão.
// O corretor erra bastante: a saída é uma lista para ler, não uma nota.
import { readFileSync, writeFileSync } from "node:fs";

const [entrada, lingua, saida, porta = "8081"] = process.argv.slice(2);
const MARCA = { en: "en-US", es: "es", fr: "fr", de: "de-DE", pt: "pt-BR", ja: "ja-JP" };
/** o que é gosto, e não erro */
const FORA = "STYLE,REDUNDANCY,REPETITIONS_STYLE,PLAIN_ENGLISH,CREATIVE_WRITING,WIKIPEDIA,ESTILO,FORMAL_SPEECH,CREATIVITY";
const linhas = readFileSync(entrada, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x)).filter((x) => x.l === lingua);
// texto de fora do Brasil e dos Estados Unidos (StoryWeaver, African Storybook) escreve "colour"
const grupo = (x) => (lingua === "en" && /^(asp|pb)-/.test(x.id) ? "en-GB" : MARCA[lingua]);

const lotes = [];
for (const x of linhas) {
  const g = grupo(x), ult = lotes.findLast((l) => l.g === g);
  if (ult && ult.n < 12000) { ult.itens.push(x); ult.n += x.t.length; } else lotes.push({ g, itens: [x], n: x.t.length });
}
const achados = []; let feitos = 0, falhas = 0;
async function um(lote) {
  let texto = ""; const onde = [];
  for (const x of lote.itens) { onde.push([texto.length, x]); texto += x.t + "\n\n"; }
  for (let vez = 0; ; vez++) {
    try {
      const r = await fetch(`http://127.0.0.1:${porta}/v2/check`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ language: lote.g, text: texto, disabledCategories: FORA, level: "default" }), signal: AbortSignal.timeout(300_000) });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      for (const m of (await r.json()).matches) {
        const [de, x] = onde.findLast(([d]) => d <= m.offset), a = m.offset - de;
        achados.push({ id: x.id, regra: m.rule.id, tipo: m.rule.issueType, cat: m.rule.category.id, trecho: x.t.slice(a, a + m.length), troca: m.replacements.slice(0, 3).map((y) => y.value), diz: m.message, frase: m.sentence.trim() });
      }
      break;
    } catch (e) { if (vez >= 2) { falhas++; console.log("lote perdido:", String(e).slice(0, 200)); break; } await new Promise((r) => setTimeout(r, 3000)); }
  }
  if (++feitos % 50 === 0) console.log(`${feitos} de ${lotes.length} lotes, ${achados.length} apontamentos`);
}
const fila = [...lotes]; await Promise.all(Array.from({ length: 4 }, async () => { while (fila.length) await um(fila.shift()); }));
writeFileSync(saida, achados.map((x) => JSON.stringify(x)).join("\n") + "\n");
const conta = {}; for (const x of achados) conta[x.regra] = (conta[x.regra] ?? 0) + 1;
console.log(`${lingua}: ${linhas.length} trechos, ${achados.length} apontamentos, ${falhas} lotes perdidos`);
console.log(Object.entries(conta).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([r, n]) => `${n} ${r}`).join("\n"));
if (falhas) process.exit(1);
