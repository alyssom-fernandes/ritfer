// Ritfer: o motor de palavras conhecidas.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Recalculado em cada aparelho a partir do que sincroniza, para o PC e o iPhone darem o
// mesmo resultado:
// - os cartões da coleção: a palavra em negrito da frente é a palavra-ALVO do cartão.
//   Com algum cartão maduro (intervalo de 21 dias ou mais), o lema conta como aprendido;
//   antes disso, como "estudando". As demais palavras das frentes já revisadas contam
//   como "vistas" (a pessoa as lê a cada revisão);
// - as marcas dos aparelhos (_ritfer-<aparelho>.jsonl na mídia): "já sei", o desfazer
//   do "já sei" e a semente do teste rápido (as N palavras mais frequentes, supostas).
// Nada disso mexe no agendamento: serve para ordenar frases, pintar textos e medir
// cobertura. Toda conclusão é visível e reversível (o "já sei" tem desfazer).

import { nucleo, type Marca } from "../nucleo";
import { formas, frequencia, palavras } from "./pacote";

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

let mapaFormas: Record<string, string> = {};
/** Carrega só a tabela de formas (para o lema funcionar sem calcular o conhecimento). */
export async function prepararLemas(): Promise<void> {
  if (!Object.keys(mapaFormas).length) mapaFormas = await formas().catch(() => ({}));
}
/** O lema de uma forma: "built" -> "build", "children" -> "child", "houses" -> "house". */
export function lema(w: string): string {
  const p = w.toLowerCase().replace(/[’']s$/, "").replace(/[’']/g, "'");
  if (mapaFormas[p]) return mapaFormas[p];
  if (p.endsWith("n't")) return lema(p.slice(0, -3));
  return p;
}

/** Tira o HTML, os [sound:] e as entidades de um campo. */
/** {{c1::texto::dica}} vira o texto; as de dentro primeiro, porque uma lacuna pode ter outra. */
function semLacunas(t: string): string {
  for (let antes = ""; antes !== t;) { antes = t; t = t.replace(/\{\{c[\d,]+::((?:(?!\{\{|\}\}|::)[\s\S])*)(?:::(?:(?!\{\{|\}\})[\s\S])*)?\}\}/g, "$1"); }
  return t;
}
export function textoDoCampo(html: string): string {
  return semLacunas(html).replace(/\[sound:[^\]]*\]/g, " ").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}

/** As palavras em negrito (<b> ou <strong>) de um campo, em texto. */
export function negritos(html: string): string[] {
  return [...html.matchAll(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => textoDoCampo(m[2])).filter(Boolean);
}

export interface Conhecimento {
  estados: Map<string, EstadoPalavra>;
  /** lema -> quantos cartões têm esse lema como alvo */
  alvos: Map<string, number>;
  semente: number;
  marcas: Marca[];
  estado(w: string): EstadoPalavra;
  contagem(): Record<EstadoPalavra, number>;
}

let atual: Promise<Conhecimento> | null = null;
/** O conhecimento atual (calculado uma vez; `recalcular` força de novo). */
export function conhecimento(): Promise<Conhecimento> {
  atual ??= calcular();
  return atual;
}
export function recalcular(): Promise<Conhecimento> {
  atual = calcular();
  return atual;
}

const ORDEM: EstadoPalavra[] = ["nova", "suposta", "vista", "estudando", "sei", "aprendida"];
const subirEm = (estados: Map<string, EstadoPalavra>) => (l: string, e: EstadoPalavra) => {
  if (ORDEM.indexOf(e) > ORDEM.indexOf(estados.get(l) ?? "nova")) estados.set(l, e);
};
/** o que veio dos cartões na última leitura: uma marca nova não precisa reler a coleção */
let dosCartoes: { estados: Map<string, EstadoPalavra>; alvos: Map<string, number> } | null = null;

async function calcular(): Promise<Conhecimento> {
  const [freq, fs, notas, marcas] = await Promise.all([
    frequencia(), formas(), nucleo.notasEstudo().catch(() => ({ tipos: [], notas: [] })), nucleo.marcasLer().catch(() => [] as Marca[]),
  ]);
  mapaFormas = fs;
  // alvo em negrito (estudando/aprendida) e palavras vistas nas frentes revisadas
  const estados = new Map<string, EstadoPalavra>();
  const alvos = new Map<string, number>();
  const subir = subirEm(estados);
  for (const n of notas.notas) {
    const frente = n.campos[0] ?? "";
    const maduro = n.cartoes.some((c) => c.ivl >= 21);
    const revisado = n.cartoes.some((c) => c.reps > 0);
    const neg = negritos(frente);
    for (const expr of neg) {
      for (const w of palavras(expr)) {
        const l = lema(w);
        alvos.set(l, (alvos.get(l) ?? 0) + 1);
        subir(l, maduro ? "aprendida" : "estudando");
      }
    }
    if (revisado && neg.length) {
      for (const w of palavras(textoDoCampo(frente))) subir(lema(w), "vista");
    }
  }
  dosCartoes = { estados, alvos };
  return montar(freq, dosCartoes, marcas);
}

/** Os cartões mais as marcas (o teste, o "já sei"): cada palavra fica com o estado mais alto. */
function montar(freq: Map<string, number>, cartoes: NonNullable<typeof dosCartoes>, marcas: Marca[]): Conhecimento {
  const estados = new Map(cartoes.estados), alvos = cartoes.alvos;
  const subir = subirEm(estados);

  //  semente e "já sei", em ordem de data; o desfazer tira o "já sei"
  let semente = 0;
  const jaSei = new Map<string, boolean>();
  for (const m of [...marcas].sort((a, b) => a.em - b.em)) {
    if (m.t === "semente" && typeof m.faixa === "number") semente = m.faixa;
    else if (m.t === "ja_sei" && m.lema) jaSei.set(m.lema, true);
    else if (m.t === "nao_sei" && m.lema) jaSei.set(m.lema, false);
  }
  if (semente > 0) for (const [w, posto] of freq) if (posto <= semente) subir(lema(w), "suposta");
  for (const [l, sim] of jaSei) if (sim) subir(l, "sei");

  return {
    estados, alvos, semente, marcas,
    estado: (w) => estados.get(lema(w)) ?? "nova",
    contagem: () => {
      const c = { aprendida: 0, estudando: 0, sei: 0, vista: 0, suposta: 0, nova: 0 } as Record<EstadoPalavra, number>;
      for (const e of estados.values()) c[e]++;
      return c;
    },
  };
}

/** Grava marcas deste aparelho ("já sei", "não sei", "semente") e atualiza o conhecimento
 *  que já está na memória, sem reler as notas da coleção. */
export async function marcar(linhas: Omit<Marca, "em" | "aparelho">[]): Promise<Conhecimento> {
  const agora = Date.now(), quem = aparelho();
  await nucleo.marcasGravar(quem, linhas.map((l) => ({ ...l, em: agora })));
  const antes = atual ? await atual.catch(() => null) : null;
  if (!antes || !dosCartoes) return recalcular();
  const k = montar(await frequencia(), dosCartoes, [...antes.marcas, ...linhas.map((l) => ({ ...l, em: agora, aparelho: quem }) as Marca)]);
  atual = Promise.resolve(k);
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

export interface Cobertura { total: number; conhecidas: number; estudando: number; novas: number; pct: number; novasLista: string[]; novasVezes: number[] }
/** Quanto de um texto a pessoa conhece (palavras repetidas contam cada vez). */
export function cobertura(texto: string, k: Conhecimento): Cobertura {
  const ws = palavras(texto);
  let conhecidas = 0, estudando = 0;
  const novas = new Map<string, number>();
  for (const w of ws) {
    const e = k.estado(w);
    if (CONHECIDOS.includes(e) || w.length <= 1) conhecidas++;
    else if (e === "estudando") estudando++;
    else novas.set(lema(w), (novas.get(lema(w)) ?? 0) + 1);
  }
  const total = ws.length || 1;
  return {
    total: ws.length, conhecidas, estudando, novas: ws.length - conhecidas - estudando,
    pct: Math.round(((conhecidas + estudando) / total) * 1000) / 10,
    novasLista: [...novas.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l),
    novasVezes: [...novas.values()].sort((a, b) => b - a),
  };
}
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
