// Ritfer: o conteúdo de um pacote de língua, com os tipos do formato 1 (docs/pacote-de-lingua.md).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Quem escreve o conteúdo não põe chave de áudio nem leitura: as duas vêm do montador
// (conteudo/ferramentas/montar-lingua.mjs). `a` é sempre a chave da fala do item (lib/lingua/som.ts).

import type { IdLingua } from "./linguas";
import { abrir, instalado } from "./pacotes";
import { buscas, tokens, type Token } from "./texto";

export type Nivel = "A1" | "A2" | "B1" | "B2";
/** a frase, a tradução e a chave do áudio */
export type FraseTexto = [string, string, string?];
export interface PerguntaLida { tipo?: "assunto" | "detalhe" | "conclusao"; q: string; o: string[]; c: number; onde?: number }
export interface Texto {
  id: string; nivel: Nivel; tema: string; capacidade: string; genero: string; titulo: string; titulo_pt: string;
  paragrafos: { q?: string; f: FraseTexto[] }[]; palavras: { t: string; pt: string }[]; perguntas: PerguntaLida[]; /** quantas palavras (no japonês, letras) */ n: number;
}
export interface ItemEscolha { id?: string; nivel?: Nivel; f?: string; palavra?: string; pergunta?: string; o: string[]; c: number; pt: string; e: string; par?: { t?: string; pt?: string; f?: string; a?: string }; a?: string }
export interface Contraste { id: string; nivel: Nivel; titulo: string; regra: string; contraste: [string, string]; itens: ItemEscolha[] }
export interface Dialogo { id: string; nivel: Nivel; capacidade: string; titulo: string; nomes: Record<string, string>; eu: string; falas: { q: string; t: string; pt: string; a?: string }[]; perguntas: PerguntaLida[] }
export interface NoSituacao { t: string; pt: string; a?: string; opcoes?: { t: string; pt?: string; vai: string; quase?: string; motivo?: string; a?: string }[]; livre?: { pede: string; aceita: string[]; recusa?: string[]; modelo: string; vai: string; a?: string }; fim?: boolean }
export interface Situacao { id: string; nivel: Nivel; capacidade: string; titulo: string; papel: string; inicio: string; nos: Record<string, NoSituacao> }
export interface Transformar { id: string; nivel: Nivel; f: string; pede: string; r: string[]; padrao: string; a?: string }
export interface Corrigir { id: string; nivel: Nivel; f: string; r: string[]; padrao: string; e: string; a?: string }
export interface Natural { id: string; nivel: Nivel; a: string; b: string; c: "a" | "b"; e: string }
export interface Pergunta { id: string; nivel: Nivel; capacidade: string; t: string; pt: string; ajuda: string; modelo: string; a?: string; am?: string }
export interface FraseDitado { id: string; nivel: Nivel; t: string; pt: string; fonte: string; ids?: number[]; autores?: string[]; a?: string }
export type Passo = { tipo: "dialogo" | "contraste" | "situacao" | "fala" | "texto"; id: string } | { tipo: "proprio"; ex: string; tags?: string[] };
export interface Capacidade { id: string; nivel: Nivel; titulo: string; consigo: string; passos: Passo[] }
export interface Proprio { ex: string; titulo: string; motor: "escolha" | "duplo" | "pares" | "tocar" | "montar" | "escrita"; frente: "entender" | "produzir" | "estudar" | "fluencia"; como: string; /** uma instrução por motor, quando o exercício mistura dois */ comoPor?: Record<string, string>; /** a tradução aparece antes da resposta */ verPt?: boolean; vozes?: string[]; itens: Record<string, unknown>[] }
export interface Pratica { contrastes: Contraste[]; dialogos: Dialogo[]; situacoes: Situacao[]; sistema: { transformar: Transformar[]; corrigir: Corrigir[]; natural: Natural[] }; perguntas: Pergunta[]; ditado: FraseDitado[]; capacidades: Capacidade[]; proprios: Proprio[] }
export interface Sentido { classe: string; genero?: string; pt: string[]; via?: string; defs?: string[]; certo?: 1 }
export interface Verbete { t?: string; leitura?: string; ipa: string | null; /** verbete raro com a grafia de uma flexão comum: cede a vez à palavra de origem */ depois?: 1; sentidos: Sentido[] }

export const NADA = "—";
/** A frase com a opção no lugar da lacuna ("—" quer dizer que não entra nada), igual à do montador
 *  (conteudo/ferramentas/conferir.mjs): é por ela que se acham o corte e a leitura do japonês. */
export function completar(f: string, o: string): string {
  const s = f.replace("___", o === NADA ? "" : o).replace(/ +/g, " ").replace(/ ([.,。、？！…])/g, "$1").trim();
  return s.replace(/^([¿¡«„"]?\s*)(\p{Ll})/u, (_m, a: string, b: string) => a + b.toUpperCase());
}

export const textos = (l: IdLingua) => abrir<Texto[]>(l, "textos");
export const pratica = (l: IdLingua) => abrir<Pratica>(l, "pratica");
export const dicionario = (l: IdLingua) => abrir<Record<string, Verbete>>(l, "dicionario");
export const formas = (l: IdLingua) => abrir<Record<string, string | string[]>>(l, "formas");
/** posição de cada palavra, da mais comum (1) para a menos */
export const posicoes = (l: IdLingua) => abrir<Map<string, number>>(l, "frequencia", (s) => new Map((JSON.parse(s) as string[]).map((w, i) => [w, i + 1])));
/** As frases do japonês já cortadas e com a leitura; nulo nas línguas que separam as palavras. */
export const cortes = async (l: IdLingua): Promise<Record<string, string> | null> => ((await instalado(l))?.arquivos.leituras ? abrir<Record<string, string>>(l, "leituras") : null);

export interface Exemplo { t: string; pt: string; id: string; autor: string; ptId: string; ptAutor: string; nativo: boolean }
export const frases = (l: IdLingua) => abrir<Exemplo[]>(l, "frases", (s) => s.split("\n").slice(1).filter(Boolean).map((x) => {
  const [t, pt, id, autor, ptId, ptAutor, nativo] = x.split("\t");
  return { t, pt, id, autor, ptId, ptAutor, nativo: nativo === "1" };
}));

/** O que é preciso para mostrar e corrigir um texto da língua: os cortes e a leitura pelo dicionário. */
export interface ApoioLingua { l: IdLingua; cortes: Record<string, string> | null; leituraDe: (w: string) => string | undefined }
export async function apoio(l: IdLingua): Promise<ApoioLingua> {
  const [c, d] = await Promise.all([cortes(l).catch(() => null), l === "ja" ? dicionario(l).catch(() => null) : null]);
  return { l, cortes: c, leituraDe: (w) => (d && Object.hasOwn(d, w) ? d[w].leitura : undefined) };
}
export const tokensDe = (a: ApoioLingua, texto: string): Token[] => tokens(a.l, texto, a.cortes, a.leituraDe);

export interface Achado { chave: string; verbete: Verbete; /** outras leituras da mesma grafia: "vino" é vinho e também forma de "venir" */ tambem: { chave: string; verbete: Verbete }[] }
/** O verbete de uma palavra do texto: por ela mesma, pela forma de dicionário ou pela base conhecida. */
export async function procurar(l: IdLingua, palavra: string, lema?: string): Promise<Achado | null> {
  const [d, f] = await Promise.all([dicionario(l), formas(l).catch(() => ({}))]);
  return achar(d, f, palavra, lema);
}
export function achar(d: Record<string, Verbete>, f: Record<string, string | string[]>, palavra: string, lema?: string): Achado | null {
  // a forma de dicionário vem antes quando a palavra é só flexão dela ("食べました" → "食べる")
  const lista = [...new Set(lema ? [lema, ...buscas(palavra, undefined, f)] : buscas(palavra, undefined, f))]
    .filter((w) => Object.hasOwn(d, w)).map((w) => ({ chave: w, verbete: d[w] }))
    .sort((a, b) => (a.verbete.depois ?? 0) - (b.verbete.depois ?? 0));
  return lista.length ? { ...lista[0], tambem: lista.slice(1, 3) } : null;
}
