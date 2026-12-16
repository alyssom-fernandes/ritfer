// Ritfer: o objetivo da pessoa (perguntado uma vez, na primeira abertura; muda em Ajustes).
// Ajusta a prática recomendada (o foco vem antes do que menos foi feito) e o nível em que a
// biblioteca de textos abre. Fica neste aparelho.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export type Foco = "ler" | "ouvir" | "falar" | "tudo";
export type NivelObjetivo = "A1" | "A2" | "B1" | "B2+";
export interface Objetivo { foco: Foco; minutos: number; nivel: NivelObjetivo; em: number; nome?: string }

const CHAVE = "ritfer:objetivo";
const CHAVE_DISPENSADO = "ritfer:objetivo-dispensado";

export const FOCOS: { id: Foco; rotulo: string; texto: string }[] = [
  { id: "ler", rotulo: "Ler", texto: "Entender textos, notícias, livros." },
  { id: "ouvir", rotulo: "Ouvir", texto: "Entender vídeos, séries, conversas." },
  { id: "falar", rotulo: "Falar e escrever", texto: "Conseguir me expressar." },
  { id: "tudo", rotulo: "Um pouco de tudo", texto: "Equilibrar as quatro." },
];
export const NIVEIS_OBJETIVO: { id: NivelObjetivo; rotulo: string }[] = [
  { id: "A1", rotulo: "Começando (A1)" }, { id: "A2", rotulo: "Básico (A2)" },
  { id: "B1", rotulo: "Intermediário (B1)" }, { id: "B2+", rotulo: "Avançado (B2 ou mais)" },
];
export const MINUTOS = [5, 10, 20, 30, 45];

/** os grupos do catálogo da prática que vêm primeiro em cada foco */
export const GRUPOS_DO_FOCO: Record<Foco, string[]> = {
  ler: ["Ler"], ouvir: ["Ouvir"], falar: ["Falar", "Gramática e escrita"], tudo: [],
};

export function lerObjetivo(): Objetivo | null {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
    return o && FOCOS.some((f) => f.id === o.foco) ? o : null;
  } catch { return null; }
}
export function gravarObjetivo(o: Omit<Objetivo, "em">): Objetivo {
  const c = { ...o, em: Date.now() };
  try { localStorage.setItem(CHAVE, JSON.stringify(c)); } catch { /* vale só agora */ }
  return c;
}
/** a pergunta da primeira abertura aparece só uma vez: respondida ou dispensada */
export function perguntarObjetivo(): boolean {
  try { return !lerObjetivo() && !localStorage.getItem(CHAVE_DISPENSADO); } catch { return false; }
}
export function dispensarObjetivo(): void {
  try { localStorage.setItem(CHAVE_DISPENSADO, "1"); } catch { /* vale só agora */ }
}
