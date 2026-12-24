// Ritfer: as contas do Progresso que não vêm prontas do núcleo: os cartões firmes de cada matéria e a prática de
// cada língua. Tudo é contado da coleção e da prática deste aparelho; nada é estimado.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo } from "../nucleo";
import { buscaDaMateria, type Materia } from "../materias";
import { lerMaterias, materias, nomeDaLingua } from "../materias.svelte";
import { HABILIDADES } from "../pratica/dominio";
import type { Evento } from "../pratica/armazem";
import type { IdLingua } from "../lingua/linguas";

/** o intervalo a partir do qual o Anki chama o cartão de maduro */
export const DIAS_FIRME = 21;

export interface Prateleira { materia: Materia; firmes: number; /** já começados, com os firmes */ vistos: number }

/** Os cartões firmes de cada matéria. Só entra matéria com cartão já começado: o que nunca foi visto não é progresso. */
export async function prateleiras(): Promise<Prateleira[]> {
  const lista = materias.pronto ? materias.lista : await lerMaterias();
  const saida = (await Promise.all(lista.filter((m) => m.partes.length && !m.partes.every((p) => p.baralho.filtrado)).map(async (m) => {
    const b = buscaDaMateria(m);
    const [vistos, firmes] = await Promise.all([nucleo.buscar(`-is:new -is:suspended ${b}`, 1), nucleo.buscar(`prop:ivl>=${DIAS_FIRME} -is:suspended ${b}`, 1)]);
    return { materia: m, vistos: vistos.total, firmes: Math.min(vistos.total, firmes.total) };
  }))).filter((x) => x.vistos);
  return saida.sort((a, b) => b.firmes - a.firmes || b.vistos - a.vistos);
}

/** Quantos cartões vale cada peça, para a maior matéria caber em `cabem` peças. */
export function porPeca(maior: number, cabem: number): number {
  const precisa = maior / Math.max(1, cabem);
  for (let d = 1; ; d *= 10) for (const x of d === 1 ? [1, 2, 3, 4, 5, 6, 8] : [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) if (x * d >= precisa) return Math.round(x * d);
}

export interface PraticaDaLingua { lingua: IdLingua; nome: string; n: number; certos: number; habilidades: { id: string; nome: string; n: number; certos: number }[] }

/** A prática de cada língua: o total e, com ao menos dez exercícios, cada habilidade (a de menor acerto primeiro). */
export function praticaPorLingua(eventos: (Evento & { lingua: IdLingua })[]): PraticaDaLingua[] {
  const m = new Map<IdLingua, typeof eventos>();
  for (const e of eventos) (m.get(e.lingua) ?? m.set(e.lingua, []).get(e.lingua)!).push(e);
  // a conversa com a IA é digitada: conta como escrita, igual à conta de "Mais números" (pratica/dominio.ts)
  const tipo = (e: Evento) => (e.tipo === "fala" && e.detalhe?.modo === "ia" ? "escrita" : e.tipo);
  return [...m].map(([lingua, l]) => ({
    lingua, nome: nomeDaLingua(lingua), n: l.length, certos: l.filter((e) => e.ok).length,
    habilidades: HABILIDADES.map((h) => { const d = l.filter((e) => h.tipos.includes(tipo(e))); return { id: h.id, nome: h.nome, n: d.length, certos: d.filter((e) => e.ok).length }; })
      .filter((h) => h.n >= 10).sort((a, b) => a.certos / a.n - b.certos / b.n),
  })).sort((a, b) => b.n - a.n);
}
