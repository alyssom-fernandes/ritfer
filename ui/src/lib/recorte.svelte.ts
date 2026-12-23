// Ritfer: o assunto escolhido dentro da matéria aberta (um baralho de dentro). No computador, a lateral escolhe e a
// tabela dos cartões segue; ao trocar de matéria, volta para todos.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { Baralho } from "./nucleo";
import type { Materia } from "./materias";

let assunto = $state<number | null>(null);
/** o botão direito num assunto da lateral: quem responde é a tela dos cartões, que sabe o que fazer com ele */
let menu = $state.raw<{ id: number; x: number; y: number } | null>(null);

export const recorte = {
  get assunto() { return assunto; },
  escolher(id: number | null) { assunto = id; },
  get menu() { return menu; },
  pedirMenu(m: { id: number; x: number; y: number } | null) { menu = m; },
};

/** o que um cartão arrastado leva: a tabela escreve e a lateral lê */
export const CARTOES = "application/x-ritfer-cartoes";

/** A matéria que é um baralho só: o que se faz com ela é o que se faz com ele (o "Frases" de quem só tem ele em Inglês). */
export const baralhoUnico = (m: Materia): Baralho | null => (m.partes.length === 1 ? m.partes[0].baralho : null);

/** Os assuntos em linhas, com a profundidade: os baralhos de dentro ou, na língua com mais de um, eles mesmos. */
export function assuntosDe(m: Materia): { b: Baralho; nivel: number }[] {
  const saida: { b: Baralho; nivel: number }[] = [];
  const andar = (l: Baralho[], nivel: number) => { for (const b of l) { saida.push({ b, nivel }); andar(b.filhos, Math.min(nivel + 1, 3)); } };
  const so = baralhoUnico(m);
  andar(so ? so.filhos : m.partes.map((p) => p.baralho), 0);
  return saida;
}
