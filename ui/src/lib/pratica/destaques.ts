// Ritfer: destaques que voltam (a ideia do Readwise, para o idioma). Uma frase marcada no leitor
// volta espaçada (1, 3, 7, 14, 30, 60 e 120 dias) com uma palavra escondida para completar. É uma
// fila separada do FSRS: não cria cartão nem mexe nas revisões. Fica neste aparelho (kv da prática).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { lerKv, mudarKv } from "./armazem";

export interface Destaque {
  id: string;
  frase: string;
  fonte: string;
  /** áudio da frase, quando o texto tem */
  url?: string | null;
  criado: number;
  /** índice em PASSOS do próximo intervalo */
  passo: number;
  vence: number;
  vezes: number;
}

const CHAVE = "destaques";
const PASSOS = [1, 3, 7, 14, 30, 60, 120];
const DIA = 86_400_000;

export const destaques = () => lerKv<Destaque[]>(CHAVE, []);

export async function destacar(frase: string, fonte: string, url?: string | null): Promise<boolean> {
  const id = frase.trim().toLowerCase();
  // ler e gravar na mesma transação: dois destaques seguidos não apagam um ao outro
  let novo = false;
  await mudarKv<Destaque[]>(CHAVE, (l = []) => {
    novo = !l.some((d) => d.id === id);
    return novo ? [...l, { id, frase: frase.trim(), fonte, url: url ?? null, criado: Date.now(), passo: 0, vence: Date.now() + DIA, vezes: 0 }] : l;
  });
  return novo;
}

export async function vencidos(agora = Date.now()): Promise<Destaque[]> {
  return (await destaques()).filter((d) => d.vence <= agora).sort((a, b) => a.vence - b.vence);
}

/** Lembrou: o próximo intervalo cresce. Não lembrou: volta amanhã, do começo da escada. */
export async function responderDestaque(id: string, lembrou: boolean): Promise<void> {
  await mudarKv<Destaque[]>(CHAVE, (l = []) => l.map((d) => {
    if (d.id !== id) return d;
    const passo = lembrou ? Math.min(d.passo + 1, PASSOS.length - 1) : 0;
    return { ...d, passo, vence: Date.now() + PASSOS[passo] * DIA, vezes: d.vezes + 1 };
  }));
}

export async function removerDestaque(id: string): Promise<void> {
  await mudarKv<Destaque[]>(CHAVE, (l = []) => l.filter((d) => d.id !== id));
}

const PEQUENAS = new Set(["the", "a", "an", "and", "but", "or", "to", "of", "in", "on", "at", "for", "with", "from", "by", "is", "are", "was", "were", "be", "it", "this", "that", "i", "you", "he", "she", "we", "they", "my", "your", "his", "her", "our", "their", "have", "has", "had", "do", "does", "did", "not"]);

/** A palavra escondida: uma das mais longas que não são palavrinhas, variando a cada volta. */
export function lacuna(frase: string, vez: number): { antes: string; palavra: string; depois: string } | null {
  const partes = [...frase.matchAll(/[A-Za-z][A-Za-z'-]*/g)];
  const boas = partes.filter((m) => m[0].length >= 4 && !PEQUENAS.has(m[0].toLowerCase()))
    .sort((a, b) => b[0].length - a[0].length).slice(0, 3);
  if (!boas.length) return null;
  const m = boas[vez % boas.length];
  return { antes: frase.slice(0, m.index), palavra: m[0], depois: frase.slice(m.index! + m[0].length) };
}
