// Ritfer: o que se faz com os cartões propostos antes de criar: trocar os lados, dividir, juntar, e pôr ou tirar uma lacuna
// tocando no texto de origem. Módulo puro, com teste (lote.teste.mjs). Frente e verso são HTML do campo do Anki.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { comLacunas, frasesDe, type Proposta, type Regra } from "./propor";
import { lacunas, numerosDeLacuna } from "./previa";

export interface Item { id: number; tipo: "basico" | "lacuna"; frente: string; verso: string; etiquetas: string[]; regra: Regra; ini: number; fim: number; marcado: boolean }

let proximo = 1;
export const novoId = () => proximo++;
/** os itens que voltam de um rascunho trazem os números deles */
export const aPartirDe = (l: Item[]) => { proximo = Math.max(proximo, 1 + Math.max(0, ...l.map((i) => i.id))); };
export const paraHtml = (t: string) => t.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[ \t]*\r?\n[ \t]*/g, "<br>");
export const paraTexto = (h: string) => h.replace(/<br\s*\/?>|<\/li>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
export const emItem = (p: Proposta): Item => ({ id: novoId(), tipo: p.tipo, frente: paraHtml(p.frente), verso: paraHtml(p.verso), etiquetas: p.etiquetas, regra: p.regra, ini: p.ini, fim: p.fim, marcado: true });

export const trocar = (i: Item): Item => (i.tipo === "basico" ? { ...i, frente: i.verso, verso: i.frente } : i);

/** Um cartão em vários: uma lacuna em cada, ou um item da resposta em cada. Nulo se não há o que dividir. */
export function dividir(i: Item): Item[] | null {
  const outro = (m: Partial<Item>): Item => ({ ...i, ...m, id: novoId() });
  if (i.tipo === "lacuna") {
    const nums = numerosDeLacuna(i.frente);
    return nums.length < 2 ? null : nums.map((n) => outro({ frente: lacunas(i.frente, (k, dentro, dica) => (k === n ? `{{c1::${dentro}${dica ? `::${dica}` : ""}}}` : dentro)) }));
  }
  const li = [...i.verso.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  const partes = (li.length > 1 ? li : i.verso.split(/<br\s*\/?>/i).length > 1 ? i.verso.split(/<br\s*\/?>/i) : i.verso.split(/;\s+|(?<=[.!?])\s+(?=\p{Lu})/u)).map((p) => p.trim()).filter(Boolean);
  if (partes.length < 2) return null;
  const base = i.frente.replace(/ \(\d+\)$/, "");
  return partes.map((p, k) => outro({ frente: `${base} (${k + 1} de ${partes.length})`, verso: p }));
}
/** Este e o seguinte num só: o que o texto partiu em dois. */
export function juntar(a: Item, b: Item): Item {
  const base = { ...a, ini: Math.min(a.ini, b.ini), fim: Math.max(a.fim, b.fim), etiquetas: [...new Set([...a.etiquetas, ...b.etiquetas])] };
  if (a.tipo === "lacuna") {
    const maior = Math.max(0, ...numerosDeLacuna(a.frente));
    const resto = b.tipo === "lacuna" ? lacunas(b.frente, (n, dentro, dica) => `{{c${n + maior}::${dentro}${dica ? `::${dica}` : ""}}}`) : [b.frente, b.verso].filter(Boolean).join(": ");
    return { ...base, frente: `${a.frente.replace(/([^.!?])$/, "$1.")} ${resto}`, verso: [a.verso, b.tipo === "lacuna" ? b.verso : ""].filter(Boolean).join("<br>") };
  }
  const deB = b.tipo === "lacuna" ? lacunas(b.frente, (_n, dentro) => dentro) : [b.frente, b.verso].filter(Boolean).join(": ");
  return { ...base, verso: [a.verso, deB].filter(Boolean).join("<br>") };
}

// ------------------------------------------------------------------ a lacuna tocada no texto
export interface Trecho { a: number; b: number }
/** Onde estão as lacunas deste cartão no texto de origem; nulo se a pessoa já mudou a frase. */
export function trechosDe(texto: string, i: Item): Trecho[] | null {
  if (i.tipo !== "lacuna") return null;
  const l: Trecho[] = [], cru = paraTexto(i.frente), de = texto.slice(i.ini, i.fim), partes = cru.split(/(\{\{c\d+::[^{}]*?\}\})/);
  let em = 0, limpo = "";
  for (const p of partes) { const m = /^\{\{c\d+::([^{}]*?)\}\}$/.exec(p), t = m ? m[1] : p; if (m) l.push({ a: i.ini + em, b: i.ini + em + t.length }); em += t.length; limpo += t; }
  // a proposta pode ter ganhado o título na frente ("Bolo: 2 xícaras de fubá") ou o artigo atrás
  if (de.startsWith(limpo)) return l;
  const k = limpo.indexOf(de.replace(/[.;,\s]+$/, ""));
  return k < 0 ? null : l.map((t) => ({ a: t.a - k, b: t.b - k }));
}
export const PALAVRA = /[\p{L}\p{M}\p{N}]+(?:[’'.,/-][\p{L}\p{M}\p{N}]+)*[%º°ª]?/gu;
export function palavraEm(texto: string, em: number): Trecho | null {
  const a0 = texto.lastIndexOf("\n", em - 1) + 1, fim = texto.indexOf("\n", em), linha = texto.slice(a0, fim < 0 ? undefined : fim);
  for (const m of linha.matchAll(PALAVRA)) if (a0 + m.index <= em && em <= a0 + m.index + m[0].length) return { a: a0 + m.index, b: a0 + m.index + m[0].length };
  return null;
}
export function fraseEm(texto: string, em: number): { ini: number; fim: number } {
  const a0 = texto.lastIndexOf("\n", em - 1) + 1, f = texto.indexOf("\n", em), linha = texto.slice(a0, f < 0 ? undefined : f);
  const frase = frasesDe(linha, a0).find((x) => em >= x.ini && em <= x.fim);
  return frase ? { ini: frase.ini, fim: frase.fim } : { ini: a0, fim: a0 + linha.length };
}
/** Toca num trecho do texto: vira lacuna; numa lacuna, deixa de ser; encostado em outra, cresce com ela.
 *  Devolve a lista nova e o cartão em que mexeu. */
export function tocar(texto: string, lista: Item[], t: Trecho): { lista: Item[]; id: number | null } {
  const { ini, fim } = fraseEm(texto, t.a), ate = Math.max(fim, t.b);
  const dono = lista.find((i) => i.tipo === "lacuna" && i.ini <= t.a && i.fim >= t.b && i.regra !== "ia" && trechosDe(texto, i));
  const antes = dono ? trechosDe(texto, dono)! : [];
  const dentro = antes.find((x) => t.a < x.b && t.b > x.a);
  let novas: Trecho[];
  if (dentro && dentro.a <= t.a && dentro.b >= t.b) novas = antes.filter((x) => x !== dentro);
  else {
    const encosta = antes.filter((x) => (t.a < x.b && t.b > x.a) || !/[^\s]/.test(texto.slice(Math.min(x.b, t.b), Math.max(x.a, t.a))));
    novas = [...antes.filter((x) => !encosta.includes(x)), { a: Math.min(t.a, ...encosta.map((x) => x.a)), b: Math.max(t.b, ...encosta.map((x) => x.b)) }];
  }
  if (dono) {
    if (!novas.length) return { lista: lista.filter((i) => i !== dono), id: null };
    const feito: Item = { ...dono, frente: escrever(texto, dono.ini, dono.fim, novas), regra: "mao", marcado: true };
    return { lista: lista.map((i) => (i === dono ? feito : i)), id: feito.id };
  }
  const novo: Item = { id: novoId(), tipo: "lacuna", frente: escrever(texto, ini, ate, novas), verso: "", etiquetas: [], regra: "mao", ini, fim: ate, marcado: true };
  const k = lista.findIndex((i) => i.ini > ini);
  return { lista: k < 0 ? [...lista, novo] : [...lista.slice(0, k), novo, ...lista.slice(k)], id: novo.id };
}
const escrever = (texto: string, ini: number, fim: number, l: Trecho[]) =>
  paraHtml(comLacunas(texto.slice(ini, fim).replace(/[.;,\s]+$/, ""), l.map((x) => ({ a: x.a - ini, b: x.b - ini }))));

/** Os pedaços de uma linha do texto, para desenhar: em cartão, lacuna, ou nada. */
export function pedacos(ini: number, linha: string, usados: (Trecho & { id: number })[], lacs: Trecho[], cursor: Trecho | null): { a: number; t: string; id: number | null; lacuna: boolean; cursor: boolean }[] {
  const fim = ini + linha.length, cortes = new Set([ini, fim]);
  const perto = usados.filter((u) => u.a < fim && u.b > ini), l = lacs.filter((u) => u.a < fim && u.b > ini);
  for (const u of [...perto, ...l, ...(cursor ? [cursor] : [])]) { if (u.a > ini && u.a < fim) cortes.add(u.a); if (u.b > ini && u.b < fim) cortes.add(u.b); }
  const c = [...cortes].sort((a, b) => a - b), saida = [];
  for (let i = 0; i < c.length - 1; i++) { const a = c[i], b = c[i + 1], tem = (x: Trecho) => x.a <= a && x.b >= b; saida.push({ a, t: linha.slice(a - ini, b - ini), id: perto.find(tem)?.id ?? null, lacuna: l.some(tem), cursor: !!cursor && tem(cursor) }); }
  return saida;
}
