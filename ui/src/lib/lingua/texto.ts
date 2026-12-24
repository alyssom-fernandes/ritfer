// Ritfer: palavras de um texto em qualquer língua do app, para o leitor, o dicionário e a correção.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O japonês não tem espaço entre as palavras. O pacote traz cada frase já cortada e com a leitura
// ("今日[きょう]|は|雨[あめ]|です|。", ver conteudo/ferramentas/leituras.py); num texto de fora, o corte
// é o do sistema (Intl.Segmenter) e a leitura vem do dicionário, quando a palavra está nele.

import type { IdLingua } from "./linguas";

/** um pedaço do texto: a palavra ou o que está entre elas */
export interface Token {
  t: string;
  palavra: boolean;
  /** a forma de dicionário, quando se sabe que é outra */
  lema?: string;
  /** o texto em pedaços, com a leitura em cima dos que têm kanji: [["食","た"],["べます",null]] */
  leitura?: [string, string | null][];
}

const LATINA = /\p{L}[\p{L}\p{M}]*(?:['’·-]\p{L}[\p{L}\p{M}]*)*/gu;
// francês: em "l'eau" e "qu'il", o que se procura no dicionário é "eau" e "il"
const ELISAO = /^((?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu|quoiqu)['’])(\p{L}.*)$/iu;
const temKanji = (s: string) => /[\p{Script=Han}々〆ヵヶ]/u.test(s);
const temJapones = (s: string) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々]/u.test(s);
let segmentador: Intl.Segmenter | null = null;
const cortar = (s: string) => [...(segmentador ??= new Intl.Segmenter("ja", { granularity: "word" })).segment(s)];

/** Lê a linha do pacote: "食[た]べました>食べる" vira a palavra, a leitura e a forma de dicionário. */
export function lerCorte(linha: string): Token[] {
  return linha.split("|").filter(Boolean).map((p) => {
    const [corpo, lema] = p.split(">");
    const solta = /^(.+)\{(.+)\}$/.exec(corpo); // leitura que não se reparte pelos kanji
    const partes: [string, string | null][] = solta ? [[solta[1], solta[2]]]
      : [...corpo.matchAll(/([\p{Script=Han}々〆ヵヶ0-9０-９]+)\[([^\]]+)\]|([^[\]]+?)(?=[\p{Script=Han}々〆ヵヶ0-9０-９]+\[|$)/gu)]
        .map((m) => (m[1] ? [m[1], m[2]] : [m[3], null]) as [string, string | null]);
    const t = partes.map((x) => x[0]).join("");
    // uma letra ou um número soltos (o tamanho M, 302) não são palavra a aprender
    return { t, palavra: temJapones(t) || partes.some((x) => x[1]) || /\p{L}{2}/u.test(t), ...(lema ? { lema } : {}), ...(partes.some((x) => x[1]) ? { leitura: partes } : {}) };
  });
}

/** `cortes`: as frases já cortadas do pacote; `leituraDe`: a leitura de uma palavra pelo dicionário. */
export function tokens(l: IdLingua, texto: string, cortes?: Record<string, string> | null, leituraDe?: (w: string) => string | null | undefined): Token[] {
  if (l === "ja") {
    const pronto = cortes?.[texto];
    if (pronto) return lerCorte(pronto);
    return cortar(texto).map((s): Token => {
      const palavra = !!s.isWordLike && temJapones(s.segment);
      const r = palavra && temKanji(s.segment) ? leituraDe?.(s.segment) : null;
      return { t: s.segment, palavra, ...(r ? { leitura: [[s.segment, r]] } : {}) };
    });
  }
  const out: Token[] = [];
  let fim = 0;
  for (const m of texto.matchAll(LATINA)) {
    if (m.index > fim) out.push({ t: texto.slice(fim, m.index), palavra: false });
    const e = l === "fr" ? ELISAO.exec(m[0]) : null;
    if (e) out.push({ t: e[1], palavra: false }, { t: e[2], palavra: true });
    else out.push({ t: m[0], palavra: true });
    fim = m.index + m[0].length;
  }
  if (fim < texto.length) out.push({ t: texto.slice(fim), palavra: false });
  return out;
}

// O que não abre linha em japonês: a pontuação e as partículas, que se leem coladas na palavra de antes.
const COLA = /^(?:[。、，．！？!?…‥・：；:;）」』】〉》〕\])}”’ー〜～々]+|[はがをにでとのもへやかねよなわさぞぜ]|から|まで|より|など|だけ|しか|って|です|でした|でしょう|だ|だった)$/u;
const ABRE = /[（「『【〈《〔[({“‘]$/u;
/** Junta o que não pode se separar na quebra de linha: "J'" + "ai", palavra + pontuação, 友だち + が.
 *  Cada grupo vai inteiro para a linha seguinte. O espaço que separa os grupos vem sozinho. */
export function grupos(l: IdLingua, ts: Token[]): Token[][] {
  const out: Token[][] = [];
  let aberto = false; // o próximo pedaço continua no mesmo grupo
  const poe = (k: Token, junta: boolean) => { if (junta && out.length) out[out.length - 1].push(k); else out.push([k]); };
  for (const k of ts) {
    if (l === "ja") { poe(k, aberto || COLA.test(k.t)); aberto = ABRE.test(k.t); continue; }
    // só o espaço comum separa; o espaço fixo do francês (antes de ? ! : ») segura
    for (const t of k.palavra ? [k.t] : k.t.split(/([ \n\t]+)/).filter(Boolean)) {
      if (/^[ \n\t]+$/.test(t)) { out.push([{ t: " ", palavra: false }]); aberto = false; continue; }
      poe(k.palavra ? k : { t, palavra: false }, aberto); aberto = true;
    }
  }
  return out;
}

const larguraDe = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x250 ? 0.55 : 1), 0);
/** letras latinas, medidas na letra do sistema: "m" e "w" valem três "i" */
const larguraLatina = (s: string) => [...s].reduce((n, c) => n + ("mw".includes(c) ? 0.88 : "ijl'".includes(c) ? 0.28 : "frt".includes(c) ? 0.38 : 0.57), 0);
/** letras latinas em cima da palavra, para quem ainda não lê kana */
export const EM_LATINAS = /[a-z]/;
/** A leitura tem metade do tamanho da letra: três kana em cima de um kanji (私, わたし) passam dele. Por cima de um
 *  kana ela pode avançar um quarto de letra; por cima de outro kanji, nada, senão as duas leituras se encostam.
 *  Devolve, para cada pedaço de cada palavra, o vão que falta à esquerda e à direita, em letras. */
type Pedaco = { i: number; base: string; leitura: string | null };
export function vaos(ts: Token[]): [number, number][][] {
  const pedacos = ts.flatMap((k, i) => (k.leitura ?? [[k.t, null] as [string, string | null]]).map(([base, leitura]) => ({ i, base, leitura })));
  // a pontuação ocupa uma letra inteira sem nada em cima: quase toda ela serve, ou metade se a palavra do outro lado também avança
  const cede = (p?: Pedaco, outro?: Pedaco) => (!p || p.leitura || temKanji(p.base) ? 0 : /^[\p{P}\s]+$/u.test(p.base) ? (outro?.leitura ? 0.45 : 0.9) : 0.25);
  const out: [number, number][][] = ts.map(() => []);
  pedacos.forEach((p, n) => {
    // letras latinas vêm em cima de toda palavra: sem uma folga, "watashi" e "wa" viram uma só
    const latina = !!p.leitura && EM_LATINAS.test(p.leitura), passa = p.leitura ? Math.max(0, (latina ? larguraLatina(p.leitura) * 0.58 + 0.3 : larguraDe(p.leitura) / 2) - larguraDe(p.base)) / 2 : 0;
    const falta = (v?: Pedaco, outro?: Pedaco) => Math.round(Math.max(0, passa - cede(v, outro)) * 100) / 100;
    out[p.i].push([falta(pedacos[n - 1], pedacos[n - 2]), falta(pedacos[n + 1], pedacos[n + 2])]);
  });
  return out;
}

/** As palavras de um texto, em minúsculas, com o apóstrofo reto (como estão no dicionário e na frequência). */
export function palavras(l: IdLingua, texto: string, cortes?: Record<string, string> | null): string[] {
  return tokens(l, texto.normalize("NFC"), cortes).filter((t) => t.palavra).map((t) => t.t.toLowerCase().replace(/[’‘]/g, "'"));
}

/** Onde procurar a palavra: ela mesma, a forma de dicionário e as bases conhecidas (corrió → correr). */
export function buscas(palavra: string, lema: string | undefined, formas: Record<string, string | string[]>): string[] {
  const w = palavra.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'");
  return [...new Set([w, ...(lema ? [lema] : []), ...[formas[w] ?? []].flat()])];
}

export const paraHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const semSinais = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");

/** As palavras de um pedaço da frase, com o corte e a leitura que têm nela: cortado sozinho, "ございます" virava
 *  "go za i masu". Nulo quando o pedaço não é da frase ou começa no meio de uma palavra. */
export function pedaco(frase: Token[], p: string): Token[] | null {
  for (let i = 0; i < frase.length; i++) {
    let t = "";
    for (let j = i; j < frase.length && t.length < p.length; j++) { t += frase[j].t; if (t === p) return frase.slice(i, j + 1); }
  }
  return null;
}
