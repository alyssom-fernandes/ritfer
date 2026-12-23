// Ritfer: o conteúdo da prática na língua que está na tela, lido do pacote dela (lib/lingua/conteudo.ts).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Os exercícios não sabem de que língua são: pedem aqui e recebem os tipos do formato 1. `a` é a chave
// da gravação de cada fala (lib/lingua/tocador.ts); sem ela, quem lê é a voz do aparelho.

import { lingua } from "../lingua/atual.svelte";
import { pratica, type Contraste, type ItemEscolha, type Nivel, type Pratica } from "../lingua/conteudo";
import type { IdLingua } from "../lingua/linguas";

export { NADA, completar } from "../lingua/conteudo";
export type { Capacidade, Contraste, Corrigir, Dialogo, FraseDitado, ItemEscolha, Natural, Nivel, NoSituacao, Passo, Pergunta, Pratica, Proprio, Situacao, Transformar } from "../lingua/conteudo";

const parte = <K extends keyof Pratica>(k: K) => async (l: IdLingua = lingua.id): Promise<Pratica[K]> => (await pratica(l))[k];
export const contrastes = parte("contrastes");
export const dialogos = parte("dialogos");
export const situacoes = parte("situacoes");
export const sistema = parte("sistema");
export const perguntas = parte("perguntas");
export const ditado = parte("ditado");
export const capacidades = parte("capacidades");
export const proprios = parte("proprios");
export const proprio = async (ex: string, l: IdLingua = lingua.id) => (await proprios(l)).find((p) => p.ex === ex) ?? null;

/** Os quatro níveis, do 1 ao 4 que a pessoa escolhe nos exercícios de frase. */
export const NIVEIS: Nivel[] = ["A1", "A2", "B1", "B2"];
export const NOME_NIVEL: Record<string, string> = { A1: "iniciante", A2: "básico", B1: "intermediário", B2: "avançado" };
export const nivelDe = (n: number): Nivel => NIVEIS[Math.min(4, Math.max(1, n)) - 1];
export const numeroDo = (n: Nivel): number => NIVEIS.indexOf(n) + 1;

/** A chave do histórico. `k` é a do inglês de antes dos pacotes: com ela, o que já se estudou continua valendo. */
export const chaveContraste = (p: Pick<Contraste, "id">, x: ItemEscolha) => `${p.id}:${x.k ?? x.f}`;
export const chaveSistema = (modo: "transformar" | "corrigir" | "natural", x: { k?: string; f?: string; a?: string }) => `${modo[0]}:${x.k ?? (modo === "natural" ? x.a : x.f)}`;

/** Embaralha uma cópia (Fisher-Yates). */
export function embaralhar<T>(lista: readonly T[]): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
