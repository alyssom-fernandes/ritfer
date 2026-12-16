// Ritfer: domínio por passo da trilha e por habilidade, a partir dos eventos de prática.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// "Dominado" é evidência, não clique em "concluir": as últimas tentativas daquele passo com 80%
// ou mais de acerto (com um mínimo de tentativas). O progresso na trilha e o domínio por
// habilidade aparecem separados nos Relatórios.

import { eventos, type Evento, type TipoPratica } from "./armazem";
import type { PassoTrilha } from "./conteudo";

export type EstadoPasso = "nao-iniciado" | "praticando" | "dominado";

function avaliar(lista: Evento[], minimo: number, corte = 0.8): EstadoPasso {
  if (!lista.length) return "nao-iniciado";
  const ultimas = lista.slice(-10);
  const pct = ultimas.filter((e) => e.ok).length / ultimas.length;
  return ultimas.length >= minimo && pct >= corte ? "dominado" : "praticando";
}

/** O estado de cada passo, calculado com todos os eventos de uma vez. */
export async function estadosDosPassos(passos: PassoTrilha[]): Promise<EstadoPasso[]> {
  const todos = (await eventos()).sort((a, b) => a.em - b.em);
  return passos.map((p) => {
    switch (p.tipo) {
      case "contraste": return avaliar(todos.filter((e) => e.tipo === "contraste" && e.item.startsWith(`${p.id}:`)), 5);
      case "pares": return avaliar(todos.filter((e) => e.tipo === "pares" && e.item.startsWith(`${p.id}:`)), 10);
      case "dialogo": return avaliar(todos.filter((e) => e.tipo === "dialogo" && e.item === p.id), 1);
      case "roleplay": return avaliar(todos.filter((e) => e.tipo === "roleplay" && e.item === p.id), 1);
      case "fala": return avaliar(todos.filter((e) => e.tipo === "fala" && e.item === p.id), 1);
      case "conectada": return avaliar(todos.filter((e) => e.tipo === "conectada"), 5);
      case "historia": return avaliar(todos.filter((e) => e.tipo === "historia" && e.detalhe?.tema === p.tema && e.detalhe?.nivel === p.nivel), 3, 0.7);
    }
  });
}

export const HABILIDADES: { id: string; nome: string; tipos: TipoPratica[] }[] = [
  { id: "ouvir", nome: "Ouvir", tipos: ["ditado", "conectada", "ordem-ouvida", "pares", "radio", "transferencia"] },
  { id: "ler", nome: "Ler", tipos: ["historia", "tema"] },
  { id: "escrever", nome: "Escrever e gramática", tipos: ["contraste", "sistema", "escada", "escrita"] },
  { id: "falar", nome: "Falar", tipos: ["fala", "dialogo", "roleplay", "shadowing"] },
];

/** Acerto por habilidade nas últimas 4 semanas, com quantas tentativas. */
export async function dominioPorHabilidade(): Promise<{ id: string; nome: string; acertos: number; total: number; novoAcertos: number; novoTotal: number }[]> {
  const desde = Date.now() - 28 * 86400000;
  const lista = await eventos({ desde });
  return HABILIDADES.map((h) => {
    const daqui = lista.filter((e) => h.tipos.includes(e.tipo));
    const novos = daqui.filter((e) => e.novo);
    return { id: h.id, nome: h.nome, acertos: daqui.filter((e) => e.ok).length, total: daqui.length,
      novoAcertos: novos.filter((e) => e.ok).length, novoTotal: novos.length };
  });
}
