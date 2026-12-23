// Ritfer: os passos da trilha, com nome e destino, e qual é o próximo. Usado na Trilha e no fim de
// cada exercício aberto por ela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { contrastes, dialogos, pares, perguntas, roleplays, trilha, type Capacidade, type PassoTrilha } from "./conteudo";
import { estadosDosPassos, eventosEmOrdem, feito, type EstadoPasso } from "./dominio";

export const TIPO: Record<PassoTrilha["tipo"], string> = { dialogo: "Diálogo", roleplay: "Situação", contraste: "Gramática", fala: "Falar", historia: "História", pares: "Sons", conectada: "Fala conectada" };

export async function nomesDosPassos(): Promise<Map<string, string>> {
  const [ct, dl, rp, pg, pr] = await Promise.all([contrastes(), dialogos(), roleplays(), perguntas(), pares()]);
  return new Map([
    ...ct.map((x) => [`contraste:${x.id}`, x.titulo] as [string, string]),
    ...dl.map((x) => [`dialogo:${x.id}`, x.titulo] as [string, string]),
    ...rp.map((x) => [`roleplay:${x.id}`, x.titulo] as [string, string]),
    ...pg.map((x) => [`fala:${x.id}`, x.en] as [string, string]),
    ...pr.contrastes.map((x) => [`pares:${x.id}`, x.titulo] as [string, string]),
  ]);
}
export function nomeDoPasso(p: PassoTrilha, nomes: Map<string, string>): string {
  if (p.tipo === "historia") return `Uma história de ${p.tema} (${p.nivel})`;
  if (p.tipo === "conectada") return "Frases da fala rápida";
  return nomes.get(`${p.tipo}:${p.id}`) ?? p.id;
}
/** o exercício e o argumento que abrem o passo no Praticar */
export function destinoDoPasso(p: PassoTrilha): [ex: string, arg?: string] {
  switch (p.tipo) {
    case "dialogo": return ["dialogos", p.id];
    case "roleplay": return ["roleplay", p.id];
    case "contraste": return ["contrastes", p.id];
    case "fala": return ["fala", p.id];
    case "pares": return ["pares", p.id];
    case "conectada": return ["conectada"];
    case "historia": return ["historias", `${p.tema}|${p.nivel}`];
  }
}
/** o primeiro passo que ainda não está firme, na ordem da trilha; `menos` pula um (o que acabou de ser feito) */
export function primeiroAberto(caps: Capacidade[], estados: Map<string, EstadoPasso[]>, menos?: string): { c: Capacidade; p: PassoTrilha } | null {
  for (const c of caps) {
    const es = estados.get(c.id) ?? [];
    for (let k = 0; k < c.passos.length; k++) {
      if (!feito(es[k]) && destinoDoPasso(c.passos[k]).join("/") !== menos) return { c, p: c.passos[k] };
    }
  }
  return null;
}
export async function proximoPasso(menos: string): Promise<{ nome: string; ex: string; arg?: string } | null> {
  const [caps, nomes, todos] = await Promise.all([trilha(), nomesDosPassos(), eventosEmOrdem()]);
  const ests = await Promise.all(caps.map((c) => estadosDosPassos(c.passos, todos)));
  const x = primeiroAberto(caps, new Map(caps.map((c, n) => [c.id, ests[n]])), menos);
  if (!x) return null;
  const [ex, arg] = destinoDoPasso(x.p);
  return { nome: nomeDoPasso(x.p, nomes), ex, arg };
}
