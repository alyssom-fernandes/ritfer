// Ritfer: destaques que voltam (a ideia do Readwise, para o idioma). Uma frase marcada no leitor
// volta espaçada (1, 3, 7, 14, 30, 60 e 120 dias) com uma palavra escondida para completar. É uma
// fila separada do FSRS: não cria cartão nem mexe nas revisões. Fica neste aparelho (kv da prática).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { frasesDe, leituras, tokensDe } from "../lingua/conteudo";
import { apoioDaTela } from "../lingua/apoio.svelte";
import { lingua } from "../lingua/atual.svelte";
import { lerKv, mudarKv } from "./armazem";
import { VAZIAS } from "./leitura";

export interface Destaque {
  id: string;
  frase: string;
  fonte: string;
  /** a chave da gravação da frase, quando o texto tem; os de antes dos pacotes não a guardavam */
  a?: string;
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

export async function destacar(frase: string, fonte: string, a?: string): Promise<boolean> {
  const id = frase.trim().toLowerCase();
  // ler e gravar na mesma transação: dois destaques seguidos não apagam um ao outro
  let novo = false;
  await mudarKv<Destaque[]>(CHAVE, (l = []) => {
    novo = !l.some((d) => d.id === id);
    return novo ? [...l, { id, frase: frase.trim(), fonte, ...(a ? { a } : {}), criado: Date.now(), passo: 0, vence: Date.now() + DIA, vezes: 0 }] : l;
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

/** A gravação de um destaque: a guardada, ou a da mesma frase nos textos do pacote. */
export async function gravacaoDe(d: Destaque): Promise<string | undefined> {
  if (d.a) return d.a;
  const igual = (x: string) => x.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const ts = await leituras(lingua.id).catch(() => []);
  for (const t of ts) for (const f of frasesDe(t)) if (igual(f[0]) === igual(d.frase)) return f[2];
}

/** A palavra escondida: uma das mais longas que não são palavrinhas, variando a cada volta. */
export function lacuna(frase: string, vez: number): { antes: string; palavra: string; depois: string } | null {
  const ja = lingua.id === "ja";
  let em = 0;
  const partes = tokensDe(apoioDaTela(), frase).map((k) => { const x = { 0: k.t, index: em, palavra: k.palavra }; em += k.t.length; return x; });
  const boas = partes.filter((m) => m.palavra && (ja ? m[0].length >= 2 : m[0].length >= 4 && !VAZIAS[lingua.id].has(m[0].toLowerCase())))
    .sort((a, b) => b[0].length - a[0].length).slice(0, 3);
  if (!boas.length) return null;
  const m = boas[vez % boas.length];
  return { antes: frase.slice(0, m.index), palavra: m[0], depois: frase.slice(m.index + m[0].length) };
}
