// Ritfer: comparar o que a pessoa escreveu com a resposta, palavra a palavra, na língua que está na tela.
// As regras do inglês estão aqui; as das outras línguas, em lib/lingua/comparar.ts.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Usada no ditado, na fala conectada e nos exercícios de escrever. Contrações e formas
// reduzidas viram a forma por extenso dos dois lados (I'm = I am, gonna = going to), a
// pontuação e a caixa não contam. As trocas são classificadas:
// - grafia: a palavra escrita soa igual (mesmo IPA no dicionário) ou é a certa com um erro de
//   digitação (poucas letras de diferença e não é outra palavra do dicionário);
// - escuta: é outra palavra, faltou ou sobrou.

import { lingua } from "../lingua/atual.svelte";
import * as L from "../lingua/comparar";
import { cortes, dicionario } from "../lingua/conteudo";
import type { IdLingua } from "../lingua/linguas";

export type { Op, Resultado } from "../lingua/comparar";
export { longe } from "../lingua/comparar";
type Op = L.Op;
type Resultado = L.Resultado;

const CONTRACOES: [RegExp, string][] = [
  [/\bcan't\b/g, "can not"], [/\bcannot\b/g, "can not"], [/\bwon't\b/g, "will not"], [/\bshan't\b/g, "shall not"],
  [/\bain't\b/g, "is not"], [/n't\b/g, " not"], [/'re\b/g, " are"], [/'ve\b/g, " have"], [/'ll\b/g, " will"],
  // 'd pode ser would ou had, e 's pode ser is ou has: ficam como "'d" e "'s", que casam com os dois
  [/\bi'm\b/g, "i am"], [/'d\b/g, " 'd"], [/\blet's\b/g, "let us"],
  [/\b(it|that|what|there|here|he|she|who|where|how)'s\b/g, "$1 's"],
  [/\bgonna\b/g, "going to"], [/\bwanna\b/g, "want to"], [/\bgotta\b/g, "got to"], [/\bkinda\b/g, "kind of"],
  [/\blotta\b/g, "lot of"], [/\bgimme\b/g, "give me"], [/\blemme\b/g, "let me"], [/\bdunno\b/g, "do not know"],
  [/'em\b/g, "them"], [/\bok\b/g, "okay"], [/\bcoulda\b/g, "could have"], [/\bshoulda\b/g, "should have"], [/\bwoulda\b/g, "would have"],
];
const UNIDADES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const DEZENAS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** 0 a 100 por extenso (21 = twenty one, como o hífen vira espaço) */
function porExtenso(n: number): string {
  if (n < 20) return UNIDADES[n];
  if (n === 100) return "one hundred";
  return DEZENAS[Math.floor(n / 10)] + (n % 10 ? " " + UNIDADES[n % 10] : "");
}
const ORDINAL_IRREGULAR: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
/** 4th = fourth, 21st = twenty first, 40th = fortieth */
function ordinal(n: number): string {
  const ws = porExtenso(n).split(" ");
  const u = ws.pop()!;
  const o = ORDINAL_IRREGULAR[u] ?? (u.endsWith("y") ? u.slice(0, -1) + "ieth" : u + "th");
  return [...ws, o].join(" ");
}
/** o que vale o mesmo dos dois lados: a contração ambígua e as duas formas por extenso */
const AMBIGUAS: Record<string, string[]> = { "'d": ["would", "had"], "'s": ["is", "has"] };
const iguais = (a: string, b: string) => a === b || !!AMBIGUAS[a]?.includes(b) || !!AMBIGUAS[b]?.includes(a);

/** Minúsculas, apóstrofos retos, contrações por extenso, números pequenos por extenso, sem pontuação. */
function normalizarEn(t: string): string[] {
  let s = t.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"');
  for (const [re, por] of CONTRACOES) s = s.replace(re, por);
  s = s.replace(/\b(\d{1,3})(st|nd|rd|th)?\b/g, (m, n, o) => (Number(n) <= 100 ? (o ? ordinal(Number(n)) : porExtenso(Number(n))) : m));
  return s.replace(/[^a-z0-9' -]/g, " ").replace(/-/g, " ").split(/\s+/).map((w) => (AMBIGUAS[w] ? w : w.replace(/^'+|'+$/g, ""))).filter(Boolean);
}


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

/** Põe em cada palavra esperada a caixa da frase original; a contração aberta (I'm = i am) não tem par e fica como está. */
function comCaixa(ops: Op[], original: string) {
  const brutas = original.replace(/[’‘`´]/g, "'").split(/[\s-]+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const ws = brutas.map((w) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""));
  let p = 0, primeira = true;
  for (const op of ops) {
    if (op.tipo === "sobra") continue;
    const k = ws.findIndex((w, j) => j >= p && j < p + 4 && w.toLowerCase() === op.esperado);
    if (k >= 0) { op.mostra = ws[k]; op.fim = /[.,!?;:]+$/.exec(brutas[k])?.[0]; p = k + 1; }
    else op.mostra = op.esperado === "i" || (primeira && /^[A-Z]/.test(ws[0] ?? "")) ? op.esperado[0].toUpperCase() + op.esperado.slice(1) : op.esperado;
    primeira = false;
  }
}

/** Quanto custa pôr uma palavra no lugar da outra: nada se são iguais; menos de 1 se uma parece a outra
 *  (want × wanted, there × their), quase 2 se não têm nada a ver. Com o custo fixo de 1, "I want ask you"
 *  contra "I wanted to ask you" punha "want" embaixo de "to" e dizia que "wanted" faltou. */
function custoDaTroca(a: string, b: string): number {
  if (iguais(a, b)) return 0;
  if (homofonas(a, b)) return 0.4;
  const parecida = 1 - distancia(a, b) / Math.max(a.length, b.length);
  return parecida >= 0.5 ? 1 - parecida / 2 : 1.6;
}

/** Alinha as palavras (distância de edição) e classifica cada troca. */
async function compararEn(esperado: string, digitado: string): Promise<Resultado> {
  const e = normalizarEn(esperado), d = normalizarEn(digitado);
  const n = e.length, m = d.length;
  const custo = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) custo[i][0] = i;
  for (let j = 0; j <= m; j++) custo[0][j] = j;
  const troca = e.map((a) => d.map((b) => custoDaTroca(a, b)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      custo[i][j] = Math.min(custo[i - 1][j] + 1, custo[i][j - 1] + 1, custo[i - 1][j - 1] + troca[i - 1][j - 1]);
  const ops: Op[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && custo[i][j] === custo[i - 1][j - 1] + troca[i - 1][j - 1]) {
      ops.unshift(iguais(e[i - 1], d[j - 1]) ? { tipo: "ok", esperado: e[i - 1], digitado: d[j - 1] }
        : { tipo: "troca", esperado: e[i - 1], digitado: d[j - 1], causa: "escuta" });
      i--; j--;
    } else if (i > 0 && custo[i][j] === custo[i - 1][j] + 1) {
      ops.unshift({ tipo: "falta", esperado: e[i - 1] }); i--;
    } else {
      ops.unshift({ tipo: "sobra", digitado: d[j - 1] }); j--;
    }
  }
  const dic = await dicionario("en").catch(() => ({} as Record<string, { ipa: string | null }>));
  for (const op of ops) {
    if (op.tipo !== "troca") continue;
    const ipaE = dic[op.esperado]?.ipa, ipaD = dic[op.digitado]?.ipa;
    const homofona = homofonas(op.esperado, op.digitado) || (!!ipaE && !!ipaD && semAcento(ipaE) === semAcento(ipaD));
    const digitacao = !dic[op.digitado] && distancia(op.esperado, op.digitado) <= Math.max(1, Math.floor(op.esperado.length / 4));
    op.causa = homofona || digitacao ? "grafia" : "escuta";
  }
  comCaixa(ops, esperado);
  const acertos = ops.filter((o) => o.tipo === "ok").length;
  return {
    certo: ops.every((o) => o.tipo === "ok"),
    ops, acertos, total: n,
    escuta: ops.filter((o) => o.tipo === "falta" || o.tipo === "sobra" || (o.tipo === "troca" && o.causa === "escuta")).length,
    grafia: ops.filter((o) => o.tipo === "troca" && o.causa === "grafia").length,
  };
}

export const normalizar = (t: string, l: IdLingua = lingua.id): string[] => (l === "en" ? normalizarEn(t) : L.normalizar(l, t));
async function apoioDe(l: IdLingua): Promise<L.Apoio> {
  const [c, d] = await Promise.all([cortes(l).catch(() => null), dicionario(l).catch(() => null)]);
  const tem = (w: string) => !!d && Object.hasOwn(d, w);
  return { cortes: c, leituraDe: (w) => (tem(w) ? d![w].leitura : undefined), conhece: tem };
}
export const comparar = async (esperado: string, digitado: string, l: IdLingua = lingua.id): Promise<Resultado> =>
  l === "en" ? compararEn(esperado, digitado) : L.comparar(l, esperado, digitado, await apoioDe(l));

/** Confere contra várias respostas aceitas e devolve a mais próxima. */
export async function compararVarias(aceitas: string[], digitado: string, l: IdLingua = lingua.id): Promise<Resultado & { resposta: string }> {
  if (l !== "en") return L.compararVarias(l, aceitas, digitado, await apoioDe(l));
  let melhor: (Resultado & { resposta: string }) | null = null;
  for (const a of aceitas) {
    const r = await compararEn(a, digitado);
    if (!melhor || r.certo || r.acertos - (r.total - r.acertos) > melhor.acertos - (melhor.total - melhor.acertos)) melhor = { ...r, resposta: a };
    if (r.certo) break;
  }
  return melhor!;
}
