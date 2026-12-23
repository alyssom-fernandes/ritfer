// Ritfer: a fábrica de cartões (método i+1).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Vale para as cinco línguas. Para uma palavra-alvo, acha frases do Tatoeba que a contêm (em qualquer forma: build,
// built, building) e as ordena para a primeira ser a mais compreensível: menos palavras
// novas além do alvo, depois o tamanho mais próximo de 6 a 12 palavras. O cartão sai no
// formato da coleção do Alyssom:
//   frente: a frase com a palavra em negrito (+ [sound:] quando há voz)
//   verso nível 1: a tradução com o significado em negrito
//   verso nível 2: <b>palavra</b> /IPA/<br>(definição, só no inglês) significado / significado
// No japonês a leitura vai junto, em cima dos kanji: no formato do Anki (今日[きょう]) na nota de idioma,
// cujo modelo a desenha, e em <ruby> na nota Básica.
// Cada nota leva a etiqueta da fonte (tatoeba::<id da frase>), que a licença CC BY pede.

import { lingua } from "../lingua/atual.svelte";
import { apoioDaTela } from "../lingua/apoio.svelte";
import { achar, tokensDe } from "../lingua/conteudo";
import type { IdLingua } from "../lingua/linguas";
import { semSinais, type Token } from "../lingua/texto";
import { comLema, lema, novasDe, type Conhecimento } from "./conhecidas";
import { dicionario, formas, frases, palavras, type Frase, type Verbete } from "./pacote";

const indices = new Map<IdLingua, Map<string, number[]>>();
async function indicePorLema(k: Conhecimento): Promise<{ lista: Frase[]; idx: Map<string, number[]> }> {
  const lista = await frases(k.l);
  let idx = indices.get(k.l);
  if (!idx) {
    indices.set(k.l, (idx = new Map()));
    for (const [i, f] of lista.entries()) for (const l of new Set(comLema(k.ap, f.t).map((w) => w.lema))) (idx.get(l) ?? idx.set(l, []).get(l)!).push(i);
  }
  return { lista, idx };
}

export interface Candidata { frase: Frase; forma: string; novas: string[]; tamanho: number }

/** As frases com o lema, das mais fáceis para as mais difíceis (todas; a tela pagina de 5 em 5). */
export async function candidatas(alvo: string, k: Conhecimento): Promise<Candidata[]> {
  const { lista, idx } = await indicePorLema(k);
  const l = lema(alvo, k.l);
  const out: Candidata[] = [];
  for (const i of idx.get(l) ?? []) {
    const f = lista[i], ws = comLema(k.ap, f.t), forma = ws.find((w) => w.lema === l)?.t;
    if (forma) out.push({ frase: f, forma, novas: novasDe(f.t, k, [l]), tamanho: ws.length });
  }
  const distancia = (n: number) => (n < 6 ? 6 - n : n > 12 ? n - 12 : 0);
  return out.sort((a, b) => a.novas.length - b.novas.length || distancia(a.tamanho) - distancia(b.tamanho) || Number(b.frase.nativo) - Number(a.frase.nativo) || a.tamanho - b.tamanho);
}

/** A definição escrita com as palavras mais comuns (o Wiktionary lista os sentidos por
 *  história, não por uso: "train" começa pela cauda do vestido). */
export function definicaoMaisSimples(defs: string[], freq: Map<string, number>): string {
  // as definições do dicionário são em inglês: só ajudam quem estuda inglês
  if (!defs.length || lingua.id !== "en") return "";
  const custo = (d: string) => {
    const ws = palavras(d.replace(/\([^)]*\)/g, ""));
    if (!ws.length) return Infinity;
    const postos = ws.map((w) => Math.min(freq.get(w) ?? 30000, 30000));
    return postos.reduce((a, b) => a + b, 0) / ws.length + (ws.length > 18 ? 2000 : 0);
  };
  return [...defs].sort((a, b) => custo(a) - custo(b))[0];
}

export async function verbete(alvo: string): Promise<Verbete | null> {
  const [d, f] = await Promise.all([dicionario(), formas()]);
  // o lema já escolhido primeiro ("saw" num texto pode ser "see"); depois, a grafia e as outras bases
  return d[lema(alvo)] ?? achar(d, f, alvo)?.verbete ?? null;
}

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** a leitura do japonês: nenhuma, no formato do Anki ou desenhada */
type Leitura = "" | "anki" | "ruby";
function escrever(k: Token, com: Leitura): string {
  if (!com || !k.leitura) return escapar(k.t);
  return k.leitura.map(([base, r]) => (!r ? escapar(base) : com === "anki" ? ` ${escapar(base)}[${escapar(r)}]` : `<ruby>${escapar(base)}<rt>${escapar(r)}</rt></ruby>`)).join("");
}
/** A frase em HTML com a primeira ocorrência da forma do alvo trocada por `troca`. */
function trocarForma(frase: string, forma: string, com: Leitura, troca: (t: string) => string): string {
  let feito = false;
  return tokensDe(apoioDaTela(), frase).map((k) => {
    if (!feito && k.palavra && k.t === forma) { feito = true; return troca(escrever(k, com)); }
    return escrever(k, com);
  }).join("").trim();
}
/** A frase em HTML com a forma do alvo em negrito (só a primeira ocorrência). */
export const comNegrito = (frase: string, forma: string, com: Leitura = lingua.id === "ja" ? "ruby" : ""): string => trocarForma(frase, forma, com, (t) => `<b>${t}</b>`);

/** O índice do token da tradução que parece ser o significado (pela glosa do dicionário). */
export function adivinharSignificado(pt: string, v: Verbete | null): number {
  if (!v) return -1;
  const glosas = v.sentidos.flatMap((s) => s.pt).flatMap((g) => g.toLowerCase().split(/[\s,;/()]+/)).filter((g) => g.length >= 3);
  const raiz = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().slice(0, Math.max(3, Math.min(5, w.length - 1)));
  const ts = tokensPt(pt);
  for (const g of glosas) {
    const r = raiz(g);
    const i = ts.findIndex((t) => t.palavra && raiz(t.t) === r);
    if (i >= 0) return i;
  }
  return -1;
}

const semAcento = (w: string) => semSinais(w).toLowerCase();

/** O sentido que a palavra da tradução indica: "trem" -> o sentido "line of connected
 *  cars", pela tabela de traduções do Wiktionary. Devolve o índice do sentido e a definição. */
export function sentidoPelaTraducao(v: Verbete | null, palavraPt: string): { sentido: number; definicao: string } | null {
  if (!v || !palavraPt) return null;
  const alvo = semAcento(palavraPt);
  const raiz = alvo.slice(0, Math.max(3, alvo.length - 2));
  for (let i = 0; i < v.sentidos.length; i++) {
    const s = v.sentidos[i];
    for (const [pt, sentido] of s.trad ?? s.pt.map((x): [string, string] => [x, lingua.id === "en" ? s.defs?.[0] ?? "" : ""])) {
      const p = semAcento(pt);
      if (p === alvo || (p.length >= 4 && p.startsWith(raiz))) return { sentido: i, definicao: sentido };
    }
  }
  return null;
}

/** Tokens de uma frase em português (letras com acento contam como letras). */
/** As traduções curtas de uma palavra: o dicionário traz restos de pontuação ("dizer:"), várias numa
 *  entrada só e repetições. */
export function glosas(v: Verbete | null, quantas: number, sentidos = 1): string[] {
  const partes = (v?.sentidos.filter((s) => s.pt.length).slice(0, sentidos) ?? [])
    .flatMap((s) => s.pt.flatMap((g) => g.split(/[,;/]/)))
    .map((g) => g.replace(/[\s:;.]+$/, "").trim()).filter(Boolean);
  return [...new Set(partes)].slice(0, quantas);
}

export function tokensPt(texto: string): { t: string; palavra: boolean }[] {
  const out: { t: string; palavra: boolean }[] = [];
  let fim = 0;
  for (const m of texto.matchAll(/[\p{L}]+(?:[-'][\p{L}]+)*/gu)) {
    if (m.index! > fim) out.push({ t: texto.slice(fim, m.index), palavra: false });
    out.push({ t: m[0], palavra: true });
    fim = m.index! + m[0].length;
  }
  if (fim < texto.length) out.push({ t: texto.slice(fim), palavra: false });
  return out;
}

export interface Rascunho {
  alvo: string;
  frase: Frase;
  forma: string;
  /** índices (em tokensPt) das palavras da tradução em negrito */
  destaquePt: number[];
  nivel: 1 | 2;
  /** sentido escolhido no nível 2 (índice em verbete.sentidos) */
  sentido: number;
  /** definição e significados do nível 2 (editáveis) */
  definicao: string;
  significados: string;
  ipa: string;
}

export function versoHtml(r: Rascunho): string {
  if (r.nivel === 2) {
    const ipa = r.ipa ? ` ${escapar(r.ipa)}` : "";
    const def = r.definicao.trim() ? `(${escapar(r.definicao.trim())}) ` : "";
    return `<b>${escapar(lema(r.forma) === r.alvo ? r.alvo : r.forma.toLowerCase())}</b>${ipa}<br>${def}${escapar(r.significados.trim())}`;
  }
  return tokensPt(r.frase.pt).map((t, i) => (r.destaquePt.includes(i) ? `<b>${escapar(t.t)}</b>` : escapar(t.t))).join("");
}

export function frenteHtml(r: Rascunho, som?: string): string {
  return comNegrito(r.frase.t, r.forma) + (som ? ` [sound:${som}]` : "");
}

/** A frente do cartão de ouvir: só o áudio. Sem arquivo gravado, a marca de voz do Anki
 *  ([anki:tts]) faz o app e o Anki lerem a frase com a voz do sistema. */
export function frenteAudioHtml(r: Rascunho, som?: string): string {
  const fala = som ? `[sound:${som}]` : `[anki:tts lang=${lingua.tag.replace("-", "_")}]${escapar(r.frase.t)}[/anki:tts]`;
  return `${fala}<div style="opacity:.7;font-size:.8em">Ouça. O que a frase diz?</div>`;
}
export function versoAudioHtml(r: Rascunho): string {
  return `${comNegrito(r.frase.t, r.forma)}<br><br>${versoHtml(r)}`;
}

export function etiquetasDe(r: Rascunho): string[] {
  return ["ritfer-fabrica", r.frase.id.startsWith("ia-") ? "fonte::ia" : `tatoeba::${r.frase.id}`, `nivel-${r.nivel}`];
}

/** a preferência da fábrica: criar a nota de idioma (4 cartões liberados aos poucos) em vez do Básico */
export const CHAVE_NOTA_IDIOMA = "ritfer:nota-idioma";
export function usarNotaIdioma(): boolean {
  try { return localStorage.getItem(CHAVE_NOTA_IDIOMA) !== "0"; } catch { return true; }
}
/** Os campos da nota de idioma da língua da tela: a frase com a palavra em negrito, a frase com lacuna, a
 *  palavra, o significado (o verso de sempre), o sentido em português (a tradução da frase com a
 *  palavra em negrito, ou os significados) e o áudio. */
export function camposIdioma(r: Rascunho, som?: string) {
  const com: Leitura = lingua.id === "ja" ? "anki" : "";
  const lacuna = trocarForma(r.frase.t, r.forma, com, () => "<b>_____</b>");
  const portugues = r.frase.pt
    ? tokensPt(r.frase.pt).map((t, i) => (r.destaquePt.includes(i) ? `<b>${escapar(t.t)}</b>` : escapar(t.t))).join("")
    : escapar(r.significados.trim() || r.definicao.trim());
  return {
    frase: comNegrito(r.frase.t, r.forma, com), lacuna, palavra: escapar(lema(r.forma) === r.alvo ? r.alvo : r.forma.toLowerCase()),
    significado: versoHtml({ ...r, nivel: 2 }), portugues, audio: som ? `[sound:${som}]` : "", lingua: lingua.id,
  };
}
