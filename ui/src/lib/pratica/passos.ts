// Ritfer: os passos da trilha, com nome e destino, e qual é o próximo. Usado na Trilha e no fim de
// cada exercício aberto por ela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { textos } from "../lingua/conteudo";
import { lingua } from "../lingua/atual.svelte";
import { capacidades, contrastes, dialogos, perguntas, proprios, situacoes, type Capacidade, type Passo } from "./conteudo";
import { estadosDosPassos, eventosEmOrdem, feito, type EstadoPasso } from "./dominio";

export const TIPO: Record<Passo["tipo"], string> = { dialogo: "Diálogo", situacao: "Situação", contraste: "Gramática", fala: "Falar", texto: "Ler", proprio: "Exercício" };

const igual = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export async function nomesDosPassos(): Promise<Map<string, string>> {
  const [ct, dl, st, pg, pr, tx] = await Promise.all([contrastes(), dialogos(), situacoes(), perguntas(), proprios(), textos(lingua.id)]);
  return new Map([
    ...ct.map((x) => [`contraste:${x.id}`, x.titulo] as [string, string]),
    ...dl.map((x) => [`dialogo:${x.id}`, x.titulo] as [string, string]),
    ...st.map((x) => [`situacao:${x.id}`, x.titulo] as [string, string]),
    ...pg.map((x) => [`fala:${x.id}`, x.t] as [string, string]),
    // o exercício pode ter o nome da explicação ao lado dele ("Tú, usted, ustedes"): ele é o de treinar
    ...pr.map((x) => [`proprio:${x.ex}`, ct.some((y) => igual(y.titulo) === igual(x.titulo)) ? `Treinar ${x.titulo.charAt(0).toLowerCase()}${x.titulo.slice(1)}` : x.titulo] as [string, string]),
    ...tx.map((x) => [`texto:${x.id}`, x.titulo] as [string, string]),
  ]);
}
const idDo = (p: Passo) => (p.tipo === "proprio" ? p.ex : p.id);
export const nomeDoPasso = (p: Passo, nomes: Map<string, string>): string => nomes.get(`${p.tipo}:${idDo(p)}`) ?? idDo(p);
/** o nome do passo está na língua (e não em português) */
export const passoNaLingua = (p: Passo): boolean => p.tipo === "fala" || p.tipo === "texto";
/** o exercício e o argumento que abrem o passo no Praticar */
export function destinoDoPasso(p: Passo, c: Pick<Capacidade, "nivel">): [ex: string, arg?: string] {
  switch (p.tipo) {
    case "dialogo": return ["dialogos", p.id];
    case "situacao": return ["roleplay", p.id];
    case "contraste": return ["contrastes", p.id];
    case "fala": return ["fala", p.id];
    case "texto": return ["historias", p.id];
    case "proprio": return [p.ex, c.nivel];
  }
}
/** o primeiro passo que ainda não está firme, na ordem da trilha; `menos` pula um (o que acabou de ser feito) */
export function primeiroAberto(caps: Capacidade[], estados: Map<string, EstadoPasso[]>, menos?: string): { c: Capacidade; p: Passo } | null {
  for (const c of caps) {
    const es = estados.get(c.id) ?? [];
    for (let k = 0; k < c.passos.length; k++) {
      if (!feito(es[k]) && destinoDoPasso(c.passos[k], c).join("/") !== menos) return { c, p: c.passos[k] };
    }
  }
  return null;
}
export async function estadosDaTrilha(caps: Capacidade[]): Promise<Map<string, EstadoPasso[]>> {
  // os eventos lidos uma vez só para todas as capacidades
  const todos = await eventosEmOrdem();
  return new Map(await Promise.all(caps.map(async (c) => [c.id, await estadosDosPassos(c.passos, todos, c.nivel)] as const)));
}
export async function proximoPasso(menos: string): Promise<{ nome: string; ex: string; arg?: string } | null> {
  const [caps, nomes] = await Promise.all([capacidades(), nomesDosPassos()]);
  const x = primeiroAberto(caps, await estadosDaTrilha(caps), menos);
  if (!x) return null;
  const [ex, arg] = destinoDoPasso(x.p, x.c);
  return { nome: nomeDoPasso(x.p, nomes), ex, arg };
}
