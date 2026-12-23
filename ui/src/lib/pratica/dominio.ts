// Ritfer: domínio por passo da trilha e por habilidade, a partir dos eventos de prática.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Níveis no estilo da Khan Academy (Tentou, Familiar, Proficiente, Dominado), sempre a partir de
// evidência, nunca de um clique em "concluir", e calculados das últimas 10 tentativas: o nível
// sobe e também desce. Familiar: 60 a 79 % de acerto. Proficiente: 80 % ou mais, com um mínimo
// de tentativas (o passo conta como feito). Dominado: proficiente e confirmado em outro dia, ao
// menos 2 dias depois da primeira vez (a lembrança que resistiu ao tempo). Pontos por passo:
// 50, 80 e 100, como os da Khan.

import { eventos, type Evento, type TipoPratica } from "./armazem";
import type { Nivel, Passo } from "./conteudo";
import { doProprio } from "./proprios";

export type EstadoPasso = "nao-iniciado" | "tentou" | "familiar" | "proficiente" | "dominado";

/** O passo conta como feito na trilha (proficiente ou dominado). */
export const feito = (e: EstadoPasso | undefined) => e === "proficiente" || e === "dominado";
export const PONTOS: Record<EstadoPasso, number> = { "nao-iniciado": 0, tentou: 0, familiar: 50, proficiente: 80, dominado: 100 };

const DIA = 86_400_000;
function avaliar(lista: Evento[], minimo: number, corte = 0.8): EstadoPasso {
  if (!lista.length) return "nao-iniciado";
  const ultimas = lista.slice(-10);
  const pct = ultimas.filter((e) => e.ok).length / ultimas.length;
  if (ultimas.length < minimo || pct < corte - 0.2) return "tentou";
  if (pct < corte) return "familiar";
  const certos = ultimas.filter((e) => e.ok);
  const confirmado = certos.length > 1 && certos[certos.length - 1].em - certos[0].em >= 2 * DIA;
  return confirmado ? "dominado" : "proficiente";
}

/** Todos os eventos em ordem de data, para passar a estadosDosPassos (a Trilha lê uma vez só). */
export async function eventosEmOrdem(): Promise<Evento[]> {
  return (await eventos()).sort((a, b) => a.em - b.em);
}

/** O estado de cada passo, calculado com todos os eventos de uma vez (lidos aqui, se não vierem). O exercício
 *  próprio aparece em várias capacidades: em cada uma contam as respostas do nível dela. */
export async function estadosDosPassos(passos: Passo[], lidos?: Evento[], nivel?: Nivel): Promise<EstadoPasso[]> {
  const todos = lidos ?? await eventosEmOrdem();
  return passos.map((p) => {
    switch (p.tipo) {
      case "contraste": return avaliar(todos.filter((e) => e.tipo === "contraste" && e.item.startsWith(`${p.id}:`)), 5);
      case "dialogo": return avaliar(todos.filter((e) => e.tipo === "dialogo" && e.item === p.id), 1);
      case "situacao": return avaliar(todos.filter((e) => e.tipo === "roleplay" && e.item === p.id), 1);
      case "fala": return avaliar(todos.filter((e) => e.tipo === "fala" && e.item === p.id), 1);
      case "texto": return avaliar(todos.filter((e) => e.tipo === "historia" && e.item === p.id), 1, 0.7);
      case "proprio": return avaliar(todos.filter((e) => doProprio(e) === p.ex && (!nivel || !e.detalhe?.nivel || e.detalhe.nivel === nivel)), 6);
    }
  });
}

export const HABILIDADES: { id: string; nome: string; tipos: TipoPratica[] }[] = [
  // legenda (o vídeo frase a frase) e acento (ouvir a sílaba tônica) também são escuta
  { id: "ouvir", nome: "Ouvir", tipos: ["ditado", "conectada", "ordem-ouvida", "pares", "radio", "transferencia", "reconstruir", "legenda", "acento"] },
  { id: "ler", nome: "Ler", tipos: ["historia", "tema"] },
  { id: "escrever", nome: "Escrever e gramática", tipos: ["contraste", "sistema", "escada", "escrita"] },
  { id: "falar", nome: "Falar", tipos: ["fala", "dialogo", "roleplay", "shadowing"] },
];

/** Acerto por habilidade nas últimas 4 semanas, com quantas tentativas. */
export async function dominioPorHabilidade(): Promise<{ id: string; nome: string; acertos: number; total: number; novoAcertos: number; novoTotal: number }[]> {
  const desde = Date.now() - 28 * 86400000;
  const lista = await eventos({ desde });
  // a conversa com a IA é digitada: registra "fala" com modo "ia", mas conta como escrita
  const tipo = (e: Evento): TipoPratica => (e.tipo === "fala" && e.detalhe?.modo === "ia" ? "escrita" : e.tipo);
  return HABILIDADES.map((h) => {
    const daqui = lista.filter((e) => h.tipos.includes(tipo(e)));
    const novos = daqui.filter((e) => e.novo);
    return { id: h.id, nome: h.nome, acertos: daqui.filter((e) => e.ok).length, total: daqui.length,
      novoAcertos: novos.filter((e) => e.ok).length, novoTotal: novos.length };
  });
}
