// Ritfer: comparar o que a pessoa escreveu com a resposta, palavra a palavra.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Usada no ditado, na fala conectada e nos exercícios de escrever. Contrações e formas
// reduzidas viram a forma por extenso dos dois lados (I'm = I am, gonna = going to), a
// pontuação e a caixa não contam. As trocas são classificadas:
// - grafia: a palavra escrita soa igual (mesmo IPA no dicionário) ou é a certa com um erro de
//   digitação (poucas letras de diferença e não é outra palavra do dicionário);
// - escuta: é outra palavra, faltou ou sobrou.

import { dicionario } from "../idioma/pacote";

const CONTRACOES: [RegExp, string][] = [
  [/\bcan't\b/g, "can not"], [/\bcannot\b/g, "can not"], [/\bwon't\b/g, "will not"], [/\bshan't\b/g, "shall not"],
  [/\bain't\b/g, "is not"], [/n't\b/g, " not"], [/'re\b/g, " are"], [/'ve\b/g, " have"], [/'ll\b/g, " will"],
  [/\bi'm\b/g, "i am"], [/'d\b/g, " would"], [/\blet's\b/g, "let us"],
  [/\b(it|that|what|there|here|he|she|who|where|how)'s\b/g, "$1 is"],
  [/\bgonna\b/g, "going to"], [/\bwanna\b/g, "want to"], [/\bgotta\b/g, "got to"], [/\bkinda\b/g, "kind of"],
  [/\blotta\b/g, "lot of"], [/\bgimme\b/g, "give me"], [/\blemme\b/g, "let me"], [/\bdunno\b/g, "do not know"],
  [/'em\b/g, "them"], [/\bok\b/g, "okay"], [/\bcoulda\b/g, "could have"], [/\bshoulda\b/g, "should have"], [/\bwoulda\b/g, "would have"],
];
const NUMEROS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** Minúsculas, apóstrofos retos, contrações por extenso, números pequenos por extenso, sem pontuação. */
export function normalizar(t: string): string[] {
  let s = t.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"');
  for (const [re, por] of CONTRACOES) s = s.replace(re, por);
  s = s.replace(/\b(\d{1,2})\b/g, (m, n) => NUMEROS[Number(n)] ?? m);
  return s.replace(/[^a-z0-9' -]/g, " ").replace(/-/g, " ").split(/\s+/).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);
}

export type Op =
  | { tipo: "ok"; esperado: string; digitado: string }
  | { tipo: "troca"; esperado: string; digitado: string; causa: "grafia" | "escuta" }
  | { tipo: "falta"; esperado: string }
  | { tipo: "sobra"; digitado: string };

export interface Resultado { certo: boolean; ops: Op[]; acertos: number; total: number; escuta: number; grafia: number }

function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** homófonos comuns que o IPA do dicionário às vezes separa (their × there) */
const HOMOFONOS = ["their there they're", "your you're", "its it's", "to too two", "hear here", "know no", "write right", "by buy bye", "for four", "one won", "weak week", "meet meat", "see sea", "whose who's", "wear where", "weather whether", "knew new", "peace piece", "sun son", "red read", "then than", "buy by"].map((g) => g.split(" "));
const homofonas = (a: string, b: string) => HOMOFONOS.some((g) => g.includes(a) && g.includes(b));
const semAcento = (ipa: string) => ipa.replace(/[/\[\]ˈˌ.ː]/g, "");

/** Alinha as palavras (distância de edição) e classifica cada troca. */
export async function comparar(esperado: string, digitado: string): Promise<Resultado> {
  const e = normalizar(esperado), d = normalizar(digitado);
  const n = e.length, m = d.length;
  const custo = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) custo[i][0] = i;
  for (let j = 0; j <= m; j++) custo[0][j] = j;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      custo[i][j] = Math.min(custo[i - 1][j] + 1, custo[i][j - 1] + 1, custo[i - 1][j - 1] + (e[i - 1] === d[j - 1] ? 0 : 1));
  const ops: Op[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && custo[i][j] === custo[i - 1][j - 1] + (e[i - 1] === d[j - 1] ? 0 : 1)) {
      ops.unshift(e[i - 1] === d[j - 1] ? { tipo: "ok", esperado: e[i - 1], digitado: d[j - 1] }
        : { tipo: "troca", esperado: e[i - 1], digitado: d[j - 1], causa: "escuta" });
      i--; j--;
    } else if (i > 0 && custo[i][j] === custo[i - 1][j] + 1) {
      ops.unshift({ tipo: "falta", esperado: e[i - 1] }); i--;
    } else {
      ops.unshift({ tipo: "sobra", digitado: d[j - 1] }); j--;
    }
  }
  const dic = await dicionario().catch(() => ({} as Record<string, { ipa: string | null }>));
  for (const op of ops) {
    if (op.tipo !== "troca") continue;
    const ipaE = dic[op.esperado]?.ipa, ipaD = dic[op.digitado]?.ipa;
    const homofona = homofonas(op.esperado, op.digitado) || (!!ipaE && !!ipaD && semAcento(ipaE) === semAcento(ipaD));
    const digitacao = !dic[op.digitado] && distancia(op.esperado, op.digitado) <= Math.max(1, Math.floor(op.esperado.length / 4));
    op.causa = homofona || digitacao ? "grafia" : "escuta";
  }
  const acertos = ops.filter((o) => o.tipo === "ok").length;
  return {
    certo: ops.every((o) => o.tipo === "ok"),
    ops, acertos, total: n,
    escuta: ops.filter((o) => o.tipo === "falta" || o.tipo === "sobra" || (o.tipo === "troca" && o.causa === "escuta")).length,
    grafia: ops.filter((o) => o.tipo === "troca" && o.causa === "grafia").length,
  };
}

/** Confere contra várias respostas aceitas e devolve a mais próxima. */
export async function compararVarias(aceitas: string[], digitado: string): Promise<Resultado & { resposta: string }> {
  let melhor: (Resultado & { resposta: string }) | null = null;
  for (const a of aceitas) {
    const r = await comparar(a, digitado);
    if (!melhor || r.certo || r.acertos - (r.total - r.acertos) > melhor.acertos - (melhor.total - melhor.acertos)) melhor = { ...r, resposta: a };
    if (r.certo) break;
  }
  return melhor!;
}
