// Ritfer: a rodada dos exercícios próprios de cada língua: que itens entram, em que ordem, quando o errado
// volta e o que conta no resultado. Sem Svelte e sem DOM: prova em rodada.teste.mjs.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Oito itens: primeiro os nunca vistos do nível da pessoa ou abaixo; depois os que ela mais erra, do visto
// há mais tempo para o mais recente; depois os outros vistos, na mesma ordem. Só se faltar item entram os
// de nível acima. O errado volta depois de três, uma vez só, e só a primeira tentativa conta.
// "Sons parecidos" (motor pares) tem a rodada do exercício do inglês: treino e, no fim, o par de controle.

import { NADA, completar, type Nivel } from "../conteudo";

export type Motor = "escolha" | "duplo" | "pares" | "tocar" | "montar";
/** a palavra que a pessoa queria dizer, com a frase dela (falsos amigos) */
export interface ParItem { t?: string; pt?: string; f?: string; a?: string }
interface Base { id: string; nivel?: Nivel; motor: Motor; a?: string }
export interface ItemEscolhaP extends Base { motor: "escolha"; f?: string; palavra?: string; pergunta?: string; o: string[]; c: number; pt: string; e: string; par?: ParItem;
  /** a fala que prova a resposta de uma pergunta de sentido: aparece no verso */ prova?: string; /** a pergunta é só o som de `a` */ ouvido?: boolean; /** as opções estão em português (sem isto, a frase diz) */ emPt?: boolean }
export interface ItemDuplo extends Base { motor: "duplo"; f: string; o: string[]; c: number; o2: string[]; c2: number; pt: string; e: string }
export interface ItemTocar extends Base { motor: "tocar"; palavra?: string; f?: string; partes: string[]; certas: number[]; pt: string; e: string; /** o áudio da palavra sozinha */ ap?: string }
export interface ItemMontar extends Base { motor: "montar"; pt: string; f?: string; pecas: string[]; r: string[]; /** a gravação de cada resposta aceita */ ar?: string[]; e: string; /** lugares marcados na frase, a partir de 0; -1 é o último */ casas?: number[] }
export interface GrupoPares extends Base { motor: "pares"; titulo: string; dica: string; pares: string[][]; /** as chaves do áudio de cada palavra, uma por voz; vazio onde aquela voz não separa bem o som */ sons?: Record<string, (string | null)[]> }
export type Item = ItemEscolhaP | ItemDuplo | ItemTocar | ItemMontar;
export type Visto = { n: number; certas: number; em: number };

export const POR_RODADA = 8, VOLTA_DEPOIS = 3;
const ORDEM: Nivel[] = ["A1", "A2", "B1", "B2"];

/** Números de 0 a 1 que se repetem com a mesma semente. */
export function sorteio(semente: number): () => number {
  let s = semente | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function misturar<T>(l: readonly T[], acaso: () => number): T[] {
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(acaso() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Os itens do pacote com o motor de cada um; o que esta versão não sabe mostrar fica de fora. */
export function itensDe(p: { motor: string; itens: Record<string, unknown>[] }): (Item | GrupoPares)[] {
  return p.itens.map((x) => ({ ...x, motor: x.motor ?? p.motor }) as unknown as Item | GrupoPares).filter((x) => ["escolha", "duplo", "pares", "tocar", "montar"].includes(x.motor));
}

/** Ainda escapa: menos de dois acertos para cada erro. */
export const escapa = (v: Visto) => v.certas < 2 * (v.n - v.certas);

export function escolherItens<T extends { id: string; nivel?: Nivel }>(itens: readonly T[], { nivel = "A1", so, vistos = {}, acaso = Math.random, quantos = POR_RODADA }: {
  nivel?: Nivel; so?: string[]; vistos?: Record<string, Visto>; acaso?: () => number; quantos?: number;
} = {}): T[] {
  // a lição pronta diz quais e em que ordem
  if (so) return so.flatMap((id) => itens.find((x) => x.id === id) ?? []);
  const alto = (x: T) => ORDEM.indexOf(x.nivel ?? "A1"), teto = ORDEM.indexOf(nivel);
  const antigo = (a: T, b: T) => vistos[a.id].em - vistos[b.id].em;
  const fila = (l: T[]) => {
    const m = misturar(l, acaso), ja = m.filter((x) => vistos[x.id]?.n);
    return [...m.filter((x) => !vistos[x.id]?.n), ...ja.filter((x) => escapa(vistos[x.id])).sort(antigo), ...ja.filter((x) => !escapa(vistos[x.id])).sort(antigo)];
  };
  const dentro = fila(itens.filter((x) => alto(x) <= teto));
  const acima = dentro.length < quantos ? ORDEM.slice(teto + 1).flatMap((n) => fila(itens.filter((x) => x.nivel === n))) : [];
  return misturar([...dentro, ...acima].slice(0, quantos), acaso);
}

export interface Vez<T> { item: T; /** o errado que voltou: já não conta */ volta: boolean }
export interface Rodada<T> { fila: Vez<T>[]; i: number; /** o resultado da primeira tentativa, na ordem em que aconteceu */ feitas: { item: T; ok: boolean }[]; total: number }

export const comecar = <T>(itens: T[]): Rodada<T> => ({ fila: itens.map((item) => ({ item, volta: false })), i: 0, feitas: [], total: itens.length });
export const vezDe = <T>(r: Rodada<T>): Vez<T> | undefined => r.fila[r.i];
/** Anota a resposta da vez. O errado da primeira tentativa entra de novo depois de três (ou no fim). */
export function responder<T>(r: Rodada<T>, ok: boolean): Rodada<T> {
  const v = r.fila[r.i];
  if (!v || v.volta) return r;
  const fila = [...r.fila];
  if (!ok) fila.splice(Math.min(fila.length, r.i + 1 + VOLTA_DEPOIS), 0, { item: v.item, volta: true });
  return { ...r, fila, feitas: [...r.feitas, { item: v.item, ok }] };
}
export const avancar = <T>(r: Rodada<T>): Rodada<T> => ({ ...r, i: r.i + 1 });
/** "3 de 8"; o que voltou não aumenta a conta */
export function progresso<T>(r: Rodada<T>): string {
  const v = r.fila[r.i];
  if (!v) return "";
  const antes = r.fila.slice(0, r.i).filter((x) => !x.volta).length;
  return `${Math.min(r.total, antes + 1)} de ${r.total}${v.volta ? ", de novo" : ""}`;
}

// ---------------------------------------------------------------- sons parecidos
export interface Tentativa { par: [string, string]; certa: string; voz: number; teste: boolean }
/** As vozes que dizem bem as duas palavras do par: a resposta compara as duas na mesma voz. Sem nenhuma, as da palavra certa. */
export function vozesDoPar(g: GrupoPares, a: string, b: string): number[] {
  const [x, y] = [g.sons?.[a] ?? [], g.sons?.[b] ?? []], tem = (l: (string | null)[]) => l.flatMap((k, i) => (k ? [i] : []));
  const duas = tem(x).filter((i) => y[i]);
  return duas.length ? duas : tem(x);
}
/** 16 de treino e 4 com o par de controle, que nunca se treina; na lição, menos. Duas vozes ou mais, quando há. */
export function rodadaDePares(g: GrupoPares, vozes: number, acaso: () => number = Math.random, { treino = 16, teste = 4 } = {}): Tentativa[] {
  const dois = (p: string[]): [string, string] => [p[0], p[1]];
  const treinaveis = g.pares.filter((p) => p[2] !== "controle"), controles = g.pares.filter((p) => p[2] === "controle");
  // as vozes passam em roda, em ordem sorteada, só entre as que servem ao par: nenhuma rodada fica numa voz só
  let roda: number[] = [];
  const voz = (certa: string, outra: string) => {
    const servem = g.sons ? vozesDoPar(g, certa, outra) : [...Array(Math.max(1, vozes)).keys()];
    let k = roda.findIndex((v) => servem.includes(v));
    if (k < 0) { roda = [...misturar(servem, acaso), ...roda]; k = 0; }
    return roda.splice(k, 1)[0] ?? 0;
  };
  // em cada par, metade das vezes é a primeira palavra; nunca dá para adivinhar pela conta
  const tentativa = (p: string[], t: boolean): Tentativa => { const c = acaso() < 0.5 ? 0 : 1; return { par: dois(p), certa: p[c], voz: voz(p[c], p[1 - c]), teste: t }; };
  const out: Tentativa[] = [];
  while (treinaveis.length && out.length < treino) {
    const l = misturar(treinaveis, acaso);
    if (l.length > 1 && l[0][0] === out.at(-1)?.par[0]) l.push(l.shift()!);
    out.push(...l.map((p) => tentativa(p, false)));
  }
  return [...out.slice(0, treino), ...Array.from({ length: controles.length ? teste : 0 }, () => tentativa(controles[Math.floor(acaso() * controles.length)], true))];
}

// ---------------------------------------------------------------- frases, peças e respostas
export { NADA, completar as completa };
/** Em que língua estão as opções: numa frase inteira, o que se escolhe é o sentido, em português. */
export const opcoesEmPortugues = (x: ItemEscolhaP): boolean => x.emPt ?? (!!x.f && !x.f.includes("___") && !x.o.some((o) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(o)));

/** "Compro [el pan] hoy." → o texto limpo e os trechos marcados, em posições do texto. */
export function trechos(f: string): { t: string; marcas: [number, number][] } {
  const marcas: [number, number][] = [];
  let t = "", abre = -1;
  for (const c of f) { if (c === "[") abre = t.length; else if (c === "]" && abre >= 0) { marcas.push([abre, t.length]); abre = -1; } else t += c; }
  return { t, marcas };
}

/** Junta as peças numa frase. "-lo" cola na de antes, "an-" na de depois; o japonês não tem espaço. */
export function juntar(l: string, pecas: string[]): string {
  let s = "", cola = true;
  for (const p of pecas) { s += (cola || p.startsWith("-") || l === "ja" ? "" : /['’]$/.test(s) ? "" : " ") + p.replace(/^-|-$/g, ""); cola = p.endsWith("-") && p.length > 1; }
  return s;
}
const letras = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** Quantas peças tem a resposta: é o que diz onde fica o último lugar. */
export function pecasDaResposta(pecas: string[], r: string): number {
  const usa = (resto: string, livres: string[]): number => {
    if (!resto) return 0;
    for (let k = 0; k < livres.length; k++) { const y = livres[k]; if (y && resto.startsWith(y)) { const n = usa(resto.slice(y.length), livres.filter((_, q) => q !== k)); if (n >= 0) return n + 1; } }
    return -1;
  };
  const n = usa(letras(r), pecas.map(letras));
  return n > 0 ? n : pecas.length;
}
/** Errou por quê: as mesmas peças em outra ordem, ou alguma peça a mais, a menos ou trocada. */
export function erroDeMontar(l: string, montadas: string[], r: string[]): "ordem" | "peca" {
  const conta = (s: string) => [...letras(s)].sort().join("");
  const feito = conta(juntar(l, montadas));
  return r.some((x) => conta(x) === feito) ? "ordem" : "peca";
}
/** A frase da resposta: a que a tela mostra no verso, a que se ouve e a que se relê no fim. */
export function fraseDe(x: Item): string {
  if (x.motor === "montar") return x.r[0];
  if (x.motor === "tocar") return x.f ?? x.palavra ?? "";
  if (x.motor === "escolha" && x.prova) return x.prova;
  return x.f ? (x.f.includes("___") ? completar(x.f, x.o[x.c]) : x.f) : (x as ItemEscolhaP).palavra ?? x.o[x.c];
}
/** As partes de uma palavra ou frase, com o espaço que havia antes de cada uma. */
export function fatias(alvo: string, partes: string[]): { t: string; espaco: boolean }[] {
  let i = 0;
  return partes.map((p) => {
    const ini = i;
    while (/\s/.test(alvo[i] ?? "")) i++;
    const espaco = i > ini && ini > 0;
    for (const c of p.replace(/\s/g, "")) { while (/\s/.test(alvo[i] ?? "")) i++; if (alvo[i] === c) i++; }
    return { t: p.trim(), espaco };
  });
}
