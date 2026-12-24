// Ritfer: comparar o que a pessoa escreveu com a resposta, em qualquer língua do app.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Palavra por palavra, sem contar pontuação nem caixa. Cada troca diz o que foi:
// - "acento": só falta (ou sobra) um sinal: nino × niño;
// - "grafia": soa igual ou quase (parler × parlé, ss × ß) ou é um erro de digitação;
// - "escuta": é outra palavra.
// No japonês não há palavras separadas: a resposta vale em kana ou em kanji (あした = 明日), e o que
// se compara é a leitura. Quem não tem teclado japonês escreve em letras latinas (ashita). O inglês tem regras próprias (contrações): lib/pratica/comparar.ts.

import type { IdLingua } from "./linguas";
import { comoSoa, paraKana, soar } from "./romaji";
import { lerCorte, paraHiragana, semSinais, type Token } from "./texto";

export type Op =
  | { tipo: "ok"; esperado: string; digitado: string; mostra?: string; fim?: string }
  | { tipo: "troca"; esperado: string; digitado: string; causa: "acento" | "grafia" | "escuta"; mostra?: string; fim?: string }
  | { tipo: "falta"; esperado: string; mostra?: string; fim?: string }
  | { tipo: "sobra"; digitado: string };
export interface Resultado { certo: boolean; ops: Op[]; acertos: number; total: number; escuta: number; grafia: number }
/** Quase nada bateu: marcar cada palavra só confunde, e a tela mostra as duas frases inteiras (Correcao.svelte). */
export const longe = (ops: Op[]) => {
  const pedidas = ops.filter((o) => o.tipo !== "sobra").length;
  return pedidas > 2 && ops.filter((o) => o.tipo === "ok").length / pedidas < 0.4;
};
export interface Apoio { cortes?: Record<string, string> | null; leituraDe?: (w: string) => string | null | undefined; conhece?: (w: string) => boolean }

export function distancia(a: string, b: string): number {
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const lin = [i];
    for (let j = 1; j <= b.length; j++) lin.push(Math.min(ant[j] + 1, lin[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    ant = lin;
  }
  return ant[b.length];
}

// ---------------------------------------------------------------- números por extenso, de 0 a 100
const ES = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(" ");
const ES10 = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const FR = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(" ");
const FR10 = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
const DE = "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn".split(" ");
const DE10 = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
export function porExtenso(l: IdLingua, n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 100) return null;
  const d = Math.floor(n / 10), u = n % 10;
  if (l === "es") return n === 100 ? "cien" : n < 30 ? ES[n] : ES10[d] + (u ? " y " + ES[u] : "");
  if (l === "fr") {
    if (n === 100) return "cent";
    if (n < 20) return FR[n];
    if (n === 80) return "quatre-vingts";
    const resto = d === 7 || d === 9 ? u + 10 : u;
    return resto ? `${FR10[d]}${(u === 1 && d < 8) ? " et " : "-"}${FR[resto]}` : FR10[d];
  }
  if (l === "de") return n === 100 ? "hundert" : n < 20 ? DE[n] : (u ? (u === 1 ? "ein" : DE[u]) + "und" : "") + DE10[d];
  return null;
}

/** Só o que conta: minúsculas, sem pontuação, números por extenso, elisões separadas (j'ai = j' ai). */
export function normalizar(l: IdLingua, t: string): string[] {
  let s = t.normalize("NFC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[\u00a0\u202f]/g, " ");
  s = s.replace(/(?<![\p{L}\d.,:])\d{1,3}(?![\p{L}\d]|[.,:]\d)/gu, (n) => porExtenso(l, Number(n)) ?? n);
  if (l === "fr") s = s.replace(/(?<!\p{L})([ldjmtsnc]|qu|jusqu|lorsqu|puisqu|quoiqu)'/gu, "$1' ").replace(/œ/g, "oe");
  // quem não tem ß nem trema no teclado escreve ss, ae, oe e ue
  if (l === "de") s = s.replace(/ß/g, "ss");
  return s.replace(/[^\p{L}\p{M}\p{N}' ]/gu, " ").split(/\s+/).map((w) => w.replace(/^'+/, "").replace(/(?<!^\p{L}{1,7})'+$/u, "")).filter(Boolean);
}
const semTrema = (w: string) => w.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue");
const mesma = (l: IdLingua, a: string, b: string) => a === b || (l === "de" && semTrema(a) === semTrema(b));

/** Como soa, grosso modo: só para dizer se o erro foi de grafia; nunca decide se está certo. */
function som(l: IdLingua, w: string): string {
  if (l === "es") return semSinais(w.replace(/ñ/g, "ny")).replace(/h/g, "").replace(/v/g, "b").replace(/ll/g, "y").replace(/z|c(?=[ei])/g, "s").replace(/qu(?=[ei])|c(?!h)/g, "k").replace(/g(?=[ei])/g, "j");
  if (l === "fr") return w.replace(/(?:er|ez|ée?s?|és?)$/, "é").replace(/(?:aient|ait|ais|et|êt)$/, "è").replace(/(?:eaux?|aux?|ots?|os)$/, "o").replace(/(?<=.)(?:ent|es|e|s|t|d|x|p)$/, "").replace(/ph/g, "f").replace(/ç/g, "s").replace(/[èêë]/g, "è").replace(/[àâ]/g, "a").replace(/[ùû]/g, "u").replace(/[îï]/g, "i").replace(/ô/g, "o").replace(/(.)\1/g, "$1");
  if (l === "de") return semTrema(w).replace(/ie|ih/g, "i").replace(/([aeou])h(?![aeiou])/g, "$1").replace(/dt|d$/g, "t").replace(/b$/, "p").replace(/g$/, "k").replace(/v/g, "f").replace(/tz/g, "z").replace(/ck/g, "k").replace(/(.)\1/g, "$1");
  return w;
}
function causa(l: IdLingua, certo: string, dito: string, conhece?: (w: string) => boolean): "acento" | "grafia" | "escuta" {
  if (semSinais(certo) === semSinais(dito)) return "acento";
  if (som(l, certo) === som(l, dito)) return "grafia";
  return !conhece?.(dito) && distancia(certo, dito) <= Math.max(1, Math.floor(certo.length / 4)) ? "grafia" : "escuta";
}

/** Põe em cada palavra esperada a caixa e a pontuação da frase original (só para a tela). */
function comCaixa(ops: Op[], original: string) {
  const brutas = original.normalize("NFC").replace(/[’‘`´]/g, "'").match(/\S+/g) ?? [];
  const limpas = brutas.flatMap((b) => { const p = b.match(/[\p{L}\p{M}\p{N}]+'?/gu) ?? []; return p.map((w, i) => ({ w, fim: i === p.length - 1 ? /[.,!?;:…]+$/.exec(b)?.[0] : undefined })); });
  let p = 0;
  for (const op of ops) {
    if (op.tipo === "sobra") continue;
    const k = limpas.findIndex((x, j) => j >= p && j < p + 4 && x.w.toLowerCase().replace(/ß/g, "ss").replace(/œ/g, "oe") === op.esperado);
    if (k >= 0) { op.mostra = limpas[k].w; op.fim = limpas[k].fim; p = k + 1; } else op.mostra = op.esperado;
  }
}

const fecha = (ops: Op[]): Resultado => ({
  certo: ops.every((o) => o.tipo === "ok"), ops, acertos: ops.filter((o) => o.tipo === "ok").length, total: ops.filter((o) => o.tipo !== "sobra").length,
  escuta: ops.filter((o) => o.tipo === "falta" || o.tipo === "sobra" || (o.tipo === "troca" && o.causa === "escuta")).length,
  grafia: ops.filter((o) => o.tipo === "troca" && o.causa !== "escuta").length,
});

/** Alinha duas listas pelo menor custo e devolve o que virou o quê. */
function alinhar(e: string[], d: string[], custoTroca: (a: string, b: string) => number): [number, number][] {
  const n = e.length, m = d.length, c = Array.from({ length: n + 1 }, (_, i) => [i, ...Array<number>(m).fill(0)]);
  for (let j = 0; j <= m; j++) c[0][j] = j;
  const t = e.map((a) => d.map((b) => custoTroca(a, b)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) c[i][j] = Math.min(c[i - 1][j] + 1, c[i][j - 1] + 1, c[i - 1][j - 1] + t[i - 1][j - 1]);
  const out: [number, number][] = [];
  for (let i = n, j = m; i > 0 || j > 0;) {
    if (i > 0 && j > 0 && c[i][j] === c[i - 1][j - 1] + t[i - 1][j - 1]) out.unshift([--i, --j]);
    else if (i > 0 && c[i][j] === c[i - 1][j] + 1) out.unshift([--i, -1]);
    else out.unshift([-1, --j]);
  }
  return out;
}

export function comparar(l: IdLingua, esperado: string, digitado: string, apoio: Apoio = {}): Resultado {
  if (l === "ja") return compararJa(esperado, digitado, apoio);
  const e = normalizar(l, esperado), d = normalizar(l, digitado);
  const custo = (a: string, b: string) => { if (mesma(l, a, b)) return 0; if (semSinais(a) === semSinais(b)) return 0.3; const p = 1 - distancia(a, b) / Math.max(a.length, b.length); return p >= 0.5 ? 1 - p / 2 : 1.6; };
  const ops = alinhar(e, d, custo).map(([i, j]): Op => (i < 0 ? { tipo: "sobra", digitado: d[j] } : j < 0 ? { tipo: "falta", esperado: e[i] }
    : mesma(l, e[i], d[j]) ? { tipo: "ok", esperado: e[i], digitado: d[j] } : { tipo: "troca", esperado: e[i], digitado: d[j], causa: causa(l, e[i], d[j], apoio.conhece) }));
  comCaixa(ops, esperado);
  return fecha(ops);
}

// ---------------------------------------------------------------- japonês
const limpoJa = (s: string) => s.normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, (c) => (c === "ー" ? c : ""));
const lido = (t: Token) => paraHiragana(limpoJa((t.leitura ?? [[t.t, null]]).map(([a, b]) => b ?? a).join("")));
/** O que a pessoa escreveu, cortado pelo sistema e em kana onde o dicionário sabe a leitura. */
function emKana(s: string, leituraDe?: Apoio["leituraDe"]): string {
  return [...new Intl.Segmenter("ja", { granularity: "word" }).segment(limpoJa(s))].map((x) => paraHiragana(leituraDe?.(x.segment) ?? x.segment)).join("");
}
function compararJa(esperado: string, digitado: string, { cortes, leituraDe }: Apoio): Resultado {
  const corte = cortes?.[esperado];
  const ts: Token[] = (corte ? lerCorte(corte) : [...new Intl.Segmenter("ja", { granularity: "word" }).segment(esperado)].map((s): Token => ({ t: s.segment, palavra: !!s.isWordLike, leitura: leituraDe?.(s.segment) ? [[s.segment, leituraDe(s.segment)!]] : undefined }))).filter((t) => limpoJa(t.t));
  const d = limpoJa(paraKana(digitado)), n = ts.length, m = d.length;
  // cada palavra vale escrita como na frase, em kana, ou com outros kanji de mesma leitura
  const formas = ts.map((t) => [limpoJa(t.t), lido(t)]), sons = ts.map((t, i) => [soar(formas[i][1]), soar(comoSoa(formas[i][1]))]);
  const guardado = new Map<string, string>();
  const kana = (s: string) => guardado.get(s) ?? (guardado.set(s, emKana(s, leituraDe)), guardado.get(s)!);
  const INF = 1e9, c = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(INF)), de: ([number, number, Op | null] | null)[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  c[0][0] = 0;
  const poe = (i: number, j: number, v: number, oi: number, oj: number, op: Op | null) => { if (v < c[i][j] - 1e-9) { c[i][j] = v; de[i][j] = [oi, oj, op]; } };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const v = c[i][j];
    if (v >= INF) continue;
    if (j < m) poe(i, j + 1, v + 0.55, i, j, { tipo: "sobra", digitado: d[j] });
    if (i === n) continue;
    const t = ts[i], alvo = formas[i][1];
    poe(i + 1, j, v + 1, i, j, { tipo: "falta", esperado: t.t, mostra: t.t });
    for (let k = 1; k <= Math.min(m - j, alvo.length + 4); k++) {
      const s = d.slice(j, j + k);
      // pelo som também vale: "wa" para a partícula は, こおひい para コーヒー
      if (formas[i].includes(s) || paraHiragana(s) === alvo || kana(s) === alvo || sons[i].includes(soar(s))) poe(i + 1, j + k, v, i, j, { tipo: "ok", esperado: t.t, digitado: s, mostra: t.t });
      else {
        const x = kana(s), dist = distancia(alvo, x) / Math.max(alvo.length, x.length);
        // outra partícula no lugar (が por と) não tem nada em comum e ainda é uma troca
        if (dist < 1 || Math.abs(alvo.length - x.length) <= 1) poe(i + 1, j + k, v + 0.35 + dist, i, j, { tipo: "troca", esperado: t.t, digitado: s, causa: x.replace(/[ーっ]|う(?=$|.)/g, "") === alvo.replace(/[ーっ]|う(?=$|.)/g, "") || dist <= 0.26 ? "grafia" : "escuta", mostra: t.t });
      }
    }
  }
  const ops: Op[] = [];
  for (let i = n, j = m; i > 0 || j > 0;) { const [a, b, op] = de[i][j]!; if (op) { const ult = ops[0]; if (op.tipo === "sobra" && ult?.tipo === "sobra") ult.digitado = op.digitado + ult.digitado; else ops.unshift(op); } i = a; j = b; }
  return fecha(ops);
}

/** Contra várias respostas aceitas: devolve a mais próxima. */
export function compararVarias(l: IdLingua, aceitas: string[], digitado: string, apoio: Apoio = {}): Resultado & { resposta: string } {
  let melhor: (Resultado & { resposta: string }) | null = null;
  const nota = (r: Resultado) => r.acertos - r.ops.filter((o) => o.tipo !== "ok").length;
  for (const a of aceitas) {
    const r = comparar(l, a, digitado, apoio);
    if (!melhor || r.certo || nota(r) > nota(melhor)) melhor = { ...r, resposta: a };
    if (r.certo) break;
  }
  return melhor!;
}
