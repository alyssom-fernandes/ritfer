// Ritfer: as matérias desta coleção (lib/materias.ts), lidas num lugar só para a lateral, o Hoje, a lista e a sessão.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo, type Baralho } from "./nucleo";
import { semOPlano } from "./hoje";
import { ditos, linguaDe } from "./lingua/baralhos";
import { LINGUAS, type IdLingua } from "./lingua/linguas";
import { instalado } from "./lingua/pacotes";
import { lingua } from "./lingua/atual.svelte";
import { ordenar, separar, type Materia } from "./materias";

let lista = $state.raw<Materia[]>([]);
let pronto = $state(false);
let vez = 0;
export const nomeDaLingua = (l: IdLingua): string => LINGUAS[l].nome[0].toUpperCase() + LINGUAS[l].nome.slice(1);

export const materias = {
  get lista() { return lista; },
  /** já foi lida uma vez: antes disso, a lista vazia não quer dizer "nenhuma" */
  get pronto() { return pronto; },
  achar: (id: string | null | undefined): Materia | null => lista.find((m) => m.id === id) ?? null,
  /** a matéria em que este baralho está, em qualquer altura */
  doBaralho: (id: number | null | undefined): Materia | null => {
    const tem = (b: Baralho): boolean => b.id === id || b.filhos.some(tem);
    return (id && lista.find((m) => m.partes.some((p) => p.id === id || tem(p.baralho)))) || null;
  },
};

/** O nome curto de um baralho, pelo número. */
export function nomeDoBaralho(id: number): string | null {
  const achar = (b: Baralho): string | null => { if (b.id === id) return b.nome.split("::").at(-1) ?? b.nome; for (const f of b.filhos) { const n = achar(f); if (n) return n; } return null; };
  for (const m of lista) for (const p of m.partes) { const n = achar(p.baralho); if (n) return n; }
  return null;
}

/** O mesmo, para um baralho que pode ter acabado de nascer: lê de novo antes. */
export async function materiaDoBaralho(id: number): Promise<Materia | null> {
  await lerMaterias();
  return materias.doBaralho(id);
}

/** Lê de novo. `arvore`: os baralhos, para quem acabou de pedi-los ao núcleo. */
export async function lerMaterias(arvore?: Baralho[]): Promise<Materia[]> {
  const minha = ++vez, raizes = arvore ?? await semOPlano((await nucleo.baralhos()).baralhos), ids: number[] = [];
  const andar = (l: Baralho[]) => { for (const b of l) { if (b.total > b.filhos.reduce((s, f) => s + f.total, 0)) ids.push(b.id); andar(b.filhos); } };
  andar(raizes);
  const todas = Object.keys(LINGUAS) as IdLingua[];
  const [linguas, ditas, pacotes] = await Promise.all([linguaDe(ids), ditos(), Promise.all(todas.map((l) => instalado(l).catch(() => null)))]);
  const novas = separar(raizes, (id) => linguas.get(id) ?? null, (id) => ditas[id], nomeDaLingua);
  // a língua que a pessoa estuda aparece mesmo sem cartões: tem a trilha, os textos e os exercícios
  todas.forEach((l, i) => {
    if (!novas.some((m) => m.lingua === l) && (pacotes[i] || (lingua.escolhida && lingua.id === l))) novas.push({ id: l, nome: nomeDaLingua(l), lingua: l, partes: [], n: 0, total: 0 });
  });
  if (minha === vez) { lista = ordenar(novas); pronto = true; }
  return lista;
}
