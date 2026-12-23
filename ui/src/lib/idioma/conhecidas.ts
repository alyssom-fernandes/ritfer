// Ritfer: o motor de palavras conhecidas, uma conta por língua.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Recalculado em cada aparelho a partir do que sincroniza, para o PC e o iPhone darem o
// mesmo resultado:
// - os cartões dos baralhos daquela língua (lingua/baralhos.ts): a palavra em negrito da frente é
//   a palavra-ALVO do cartão. Com algum cartão maduro (intervalo de 21 dias ou mais), o lema conta
//   como aprendido; antes disso, como "estudando". As demais palavras das frentes já revisadas
//   contam como "vistas" (a pessoa as lê a cada revisão);
// - as marcas dos aparelhos (_ritfer-<aparelho>.jsonl na mídia): "já sei", o desfazer do "já sei"
//   e a semente do teste rápido (as N palavras mais frequentes, supostas). As marcas sem língua são
//   do tempo em que só havia inglês, e valem para ele.
// Nada disso mexe no agendamento: serve para ordenar frases, pintar textos e medir
// cobertura. Toda conclusão é visível e reversível (o "já sei" tem desfazer).

import { lingua } from "../lingua/atual.svelte";
import { linguasDosBaralhos, type DeQue } from "../lingua/baralhos";
import { apoio, tokensDe, type ApoioLingua } from "../lingua/conteudo";
import { baseDe, grafiasPorBase, type Formas } from "../lingua/lemas";
import type { IdLingua } from "../lingua/linguas";
import { nucleo, type Marca, type NotasEstudo } from "../nucleo";
import { formas, frequencia } from "./pacote";

export type EstadoPalavra = "aprendida" | "estudando" | "sei" | "vista" | "suposta" | "nova";

/** Conhecida para o i+1: tudo menos "nova". "estudando" conta como conhecida? Não: só lida. */
export const CONHECIDOS: EstadoPalavra[] = ["aprendida", "sei", "vista", "suposta"];

const AP = "ritfer:aparelho";
/** Identificador deste aparelho (nome do arquivo de marcas). Gerado uma vez. */
export function aparelho(): string {
  try {
    let a = localStorage.getItem(AP);
    if (!a) {
      a = `ap-${crypto.getRandomValues(new Uint32Array(2)).join("").slice(0, 12)}`;
      localStorage.setItem(AP, a);
    }
    return a;
  } catch {
    return "ap-sem-armazenamento";
  }
}

/** o que vem dos cartões: uma marca nova não precisa reler a coleção */
interface DosCartoes { estados: Map<string, EstadoPalavra>; alvos: Map<string, number> }
interface Guardado { formas: Formas; volta: Map<string, string[]>; voltaDe: Formas | null; atual: Promise<Conhecimento> | null; cartoes: DosCartoes | null }
const POR = new Map<IdLingua, Guardado>();
const de = (l: IdLingua): Guardado => POR.get(l) ?? POR.set(l, { formas: {}, volta: new Map(), voltaDe: null, atual: null, cartoes: null }).get(l)!;

/** Carrega só a tabela de formas (para o lema funcionar sem calcular o conhecimento). */
export async function prepararLemas(l: IdLingua = lingua.id): Promise<void> {
  const g = de(l);
  if (!Object.keys(g.formas).length) g.formas = await formas(l).catch(() => ({}));
}
/** O lema de uma forma: "built" -> "build", "children" -> "child", "corrió" -> "correr". */
export const lema = (w: string, l: IdLingua = lingua.id): string => baseDe(l, de(l).formas, w);
/** Todas as grafias de um lema, com ele na frente: "build" -> build, builds, built, building. */
export async function grafias(base: string, l: IdLingua = lingua.id): Promise<string[]> {
  await prepararLemas(l);
  const g = de(l);
  if (g.voltaDe !== g.formas) { g.volta = grafiasPorBase(g.formas); g.voltaDe = g.formas; }
  return [...new Set([base, ...(g.volta.get(base) ?? [])])];
}
/** As palavras de um texto com o lema de cada uma. */
export const comLema = (ap: ApoioLingua, texto: string): { t: string; lema: string }[] =>
  tokensDe(ap, texto.normalize("NFC")).filter((k) => k.palavra).map((k) => ({ t: k.t, lema: k.lema ?? lema(k.t, ap.l) }));

/** Tira o HTML, os [sound:] e as entidades de um campo. */
/** {{c1::texto::dica}} vira o texto; as de dentro primeiro, porque uma lacuna pode ter outra. */
function semLacunas(t: string): string {
  for (let antes = ""; antes !== t;) { antes = t; t = t.replace(/\{\{c[\d,]+::((?:(?!\{\{|\}\}|::)[\s\S])*)(?:::(?:(?!\{\{|\}\})[\s\S])*)?\}\}/g, "$1"); }
  return t;
}
export function textoDoCampo(html: string): string {
  return semLacunas(html).replace(/\[sound:[^\]]*\]/g, " ").replace(/<(rt|rp)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")
    // a leitura do japonês nos campos do Anki: 今日[きょう]
    .replace(/ ?([\p{Script=Han}々〆ヵヶ]+)\[[^\]]+\]/gu, "$1")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}

/** As palavras em negrito (<b> ou <strong>) de um campo, em texto. */
export function negritos(html: string): string[] {
  return [...html.matchAll(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => textoDoCampo(m[2])).filter(Boolean);
}

export interface Conhecimento {
  l: IdLingua;
  ap: ApoioLingua;
  estados: Map<string, EstadoPalavra>;
  /** lema -> quantos cartões têm esse lema como alvo */
  alvos: Map<string, number>;
  semente: number;
  marcas: Marca[];
  estado(w: string): EstadoPalavra;
  contagem(): Record<EstadoPalavra, number>;
}

/** O conhecimento atual da língua (calculado uma vez; `recalcular` força de novo). */
export function conhecimento(l: IdLingua = lingua.id): Promise<Conhecimento> {
  const g = de(l);
  // o que falhou (o pacote ainda não baixou) se tenta de novo na próxima
  return (g.atual ??= calcular(l).catch((e) => { g.atual = null; throw e; }));
}
export function recalcular(l: IdLingua = lingua.id): Promise<Conhecimento> {
  de(l).atual = null;
  return conhecimento(l);
}

const ORDEM: EstadoPalavra[] = ["nova", "suposta", "vista", "estudando", "sei", "aprendida"];
const subirEm = (estados: Map<string, EstadoPalavra>) => (l: string, e: EstadoPalavra) => {
  if (ORDEM.indexOf(e) > ORDEM.indexOf(estados.get(l) ?? "nova")) estados.set(l, e);
};

/** Baralho sem língua certa (só palavras soltas, por exemplo): é desta se quase tudo da frente está na lista dela. */
function parece(frentes: string[], ap: ApoioLingua, freq: Map<string, number>): boolean {
  const ws = frentes.flatMap((f) => comLema(ap, textoDoCampo(f)).map((k) => k.t.toLowerCase()));
  return ws.length > 0 && ws.filter((w) => freq.has(w)).length / ws.length >= 0.8;
}

async function calcular(l: IdLingua): Promise<Conhecimento> {
  const nada: NotasEstudo = { tipos: [], notas: [] };
  const [freq, fs, ap, notas, marcas] = await Promise.all([
    frequencia(l), formas(l), apoio(l), nucleo.notasEstudo().catch(() => nada), nucleo.marcasLer().catch(() => [] as Marca[]),
  ]);
  de(l).formas = fs;
  const donos = await linguasDosBaralhos(notas).catch(() => new Map<number, DeQue | null>());
  const daqui = new Map<number, boolean>();
  for (const [b, dono] of donos) if (dono) daqui.set(b, dono === l);
  const frentes = new Map<number, string[]>();
  for (const n of notas.notas) { const b = n.cartoes[0]?.baralho ?? 0; if (!daqui.has(b)) (frentes.get(b) ?? frentes.set(b, []).get(b)!).push(n.campos[0] ?? ""); }
  for (const [b, fr] of frentes) daqui.set(b, parece(fr.slice(0, 80), ap, freq));

  // alvo em negrito (estudando/aprendida) e palavras vistas nas frentes revisadas
  const estados = new Map<string, EstadoPalavra>();
  const alvos = new Map<string, number>();
  const subir = subirEm(estados);
  for (const n of notas.notas) {
    if (!daqui.get(n.cartoes[0]?.baralho ?? 0)) continue;
    const frente = n.campos[0] ?? "";
    const maduro = n.cartoes.some((c) => c.ivl >= 21);
    const revisado = n.cartoes.some((c) => c.reps > 0);
    const neg = negritos(frente);
    for (const expr of neg) {
      for (const k of comLema(ap, expr)) {
        alvos.set(k.lema, (alvos.get(k.lema) ?? 0) + 1);
        subir(k.lema, maduro ? "aprendida" : "estudando");
      }
    }
    if (revisado && neg.length) for (const k of comLema(ap, textoDoCampo(frente))) subir(k.lema, "vista");
  }
  const cartoes = { estados, alvos };
  de(l).cartoes = cartoes;
  return montar(l, ap, freq, cartoes, marcas);
}

/** Os cartões mais as marcas (o teste, o "já sei"): cada palavra fica com o estado mais alto. */
function montar(l: IdLingua, ap: ApoioLingua, freq: Map<string, number>, cartoes: DosCartoes, todas: Marca[]): Conhecimento {
  const estados = new Map(cartoes.estados), alvos = cartoes.alvos;
  const subir = subirEm(estados);
  const marcas = todas.filter((m) => (m.l ?? "en") === l);

  //  semente e "já sei", em ordem de data; o desfazer tira o "já sei"
  let semente = 0;
  const jaSei = new Map<string, boolean>();
  for (const m of [...marcas].sort((a, b) => a.em - b.em)) {
    if (m.t === "semente" && typeof m.faixa === "number") semente = m.faixa;
    else if (m.t === "ja_sei" && m.lema) jaSei.set(m.lema, true);
    else if (m.t === "nao_sei" && m.lema) jaSei.set(m.lema, false);
  }
  if (semente > 0) for (const [w, posto] of freq) if (posto <= semente) subir(lema(w, l), "suposta");
  for (const [x, sim] of jaSei) if (sim) subir(x, "sei");
  // antes, "building" era sempre "build": o "já sei" de quem tocou nela continua valendo para as duas
  if (l === "en") for (const [w, f] of Object.entries(de(l).formas)) if (Array.isArray(f) && f.includes(w) && !jaSei.has(w) && f.some((x) => x !== w && jaSei.get(x))) subir(w, "sei");

  return {
    l, ap, estados, alvos, semente, marcas,
    estado: (w) => estados.get(lema(w, l)) ?? "nova",
    contagem: () => {
      const c = { aprendida: 0, estudando: 0, sei: 0, vista: 0, suposta: 0, nova: 0 } as Record<EstadoPalavra, number>;
      for (const e of estados.values()) c[e]++;
      return c;
    },
  };
}

/** Grava marcas deste aparelho ("já sei", "não sei", "semente") e atualiza o conhecimento
 *  que já está na memória, sem reler as notas da coleção. */
export async function marcar(linhas: Omit<Marca, "em" | "aparelho" | "l">[], l: IdLingua = lingua.id): Promise<Conhecimento> {
  const agora = Date.now(), quem = aparelho(), g = de(l);
  const novas = linhas.map((x) => ({ ...x, em: agora, ...(l === "en" ? {} : { l }) }));
  await nucleo.marcasGravar(quem, novas);
  const antes = g.atual ? await g.atual.catch(() => null) : null;
  if (!antes || !g.cartoes) return recalcular(l);
  const k = montar(l, antes.ap, await frequencia(l), g.cartoes, [...antes.marcas, ...novas.map((x) => ({ ...x, aparelho: quem }) as Marca)]);
  g.atual = Promise.resolve(k);
  return k;
}

/** O último teste de vocabulário feito (a faixa 0 também é resultado: "está começando"), ou null. */
export function testeFeito(k: Conhecimento): { faixa: number; em: number } | null {
  let ultimo: { faixa: number; em: number } | null = null;
  for (const m of k.marcas) if (m.t === "semente" && typeof m.faixa === "number" && (!ultimo || m.em >= ultimo.em)) ultimo = { faixa: m.faixa, em: m.em };
  return ultimo;
}
/** com menos palavras que isto, sem o teste, a porcentagem de um texto mede o app, não a pessoa */
const EVIDENCIA = 200;
/** O app já sabe o bastante desta pessoa para dizer quanto de um texto ela conhece? Pelo teste, ou
 *  por pelo menos `EVIDENCIA` palavras nos cartões e no "já sei". Sem isso, as telas dizem o nível. */
export function appConhece(k: Conhecimento): boolean {
  if (k.semente > 0) return true;
  const c = k.contagem();
  return c.aprendida + c.estudando + c.sei + c.vista >= EVIDENCIA;
}

/** letra sozinha (I, a, y) e partícula de um kana não são vocabulário a medir */
const miuda = (w: string) => /^(?:\p{Script=Latin}|[\p{Script=Hiragana}\p{Script=Katakana}ー])$/u.test(w);
export interface Cobertura { total: number; conhecidas: number; estudando: number; novas: number; pct: number; novasLista: string[]; novasVezes: number[] }
/** As palavras de um texto já cortadas e contadas: a parte cara da cobertura, que não muda com o que a pessoa aprende. */
interface Contado { total: number; miudas: number; vezes: Map<string, number> }
function contar(texto: string, ap: ApoioLingua): Contado {
  const ws = comLema(ap, texto), vezes = new Map<string, number>();
  let miudas = 0;
  for (const w of ws) if (miuda(w.t)) miudas++; else vezes.set(w.lema, (vezes.get(w.lema) ?? 0) + 1);
  return { total: ws.length, miudas, vezes };
}
function medir(c: Contado, k: Conhecimento): Cobertura {
  let conhecidas = c.miudas, estudando = 0;
  const novas = new Map<string, number>();
  for (const [lema, n] of c.vezes) {
    const e = k.estados.get(lema) ?? "nova";
    if (CONHECIDOS.includes(e)) conhecidas += n;
    else if (e === "estudando") estudando += n;
    else novas.set(lema, n);
  }
  const total = c.total || 1;
  return {
    total: c.total, conhecidas, estudando, novas: c.total - conhecidas - estudando,
    pct: Math.round(((conhecidas + estudando) / total) * 1000) / 10,
    novasLista: [...novas.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l),
    novasVezes: [...novas.values()].sort((a, b) => b - a),
  };
}
/** Quanto de um texto a pessoa conhece (palavras repetidas contam cada vez). */
export const cobertura = (texto: string, k: Conhecimento): Cobertura => medir(contar(texto, k.ap), k);
const contados = new WeakMap<object, Contado>();
/** A de um texto da biblioteca, que não muda: as palavras dele se contam uma vez só. */
export function coberturaFixa(t: object, texto: () => string, k: Conhecimento): Cobertura {
  let c = contados.get(t);
  if (!c) contados.set(t, (c = contar(texto(), k.ap)));
  return medir(c, k);
}
/** Os lemas do texto (ou das palavras dele, já cortadas) que a pessoa ainda não conhece, fora os de `menos`. */
export const novasDe = (texto: string | ReturnType<typeof comLema>, k: Conhecimento, menos: string[] = []): string[] =>
  [...new Set((typeof texto === "string" ? comLema(k.ap, texto) : texto).filter((w) => !menos.includes(w.lema) && !miuda(w.t) && !CONHECIDOS.includes(k.estados.get(w.lema) ?? "nova")).map((w) => w.lema))];
/** Quantas palavras novas (as mais repetidas no texto primeiro) faltam para a cobertura chegar a `alvo`%. */
export function faltamPara(c: Cobertura, alvo: number): number {
  let cobertas = c.total - c.novas;
  const precisa = Math.ceil((alvo / 100) * c.total);
  let n = 0;
  for (const v of c.novasVezes) {
    if (cobertas >= precisa) break;
    cobertas += v;
    n++;
  }
  return cobertas >= precisa ? n : c.novasVezes.length;
}
