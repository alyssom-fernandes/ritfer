// Ritfer: a conta do teste de gramática. O nível só vai até onde há perguntas para medir: com um contraste B2
// só, chamar 90% de acerto de "B2" era palpite.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** com quatro, quem chuta tudo saía com B1 em 5,6% das vezes; com cinco, em menos de 2% */
export const POR_NIVEL = 5;
/** Os níveis que dá para medir: os que têm perguntas bastantes, do primeiro em diante. */
export function niveisMedidos(ordem: readonly string[], quantos: (nivel: string) => number): string[] {
  const fim = ordem.findIndex((n) => quantos(n) < POR_NIVEL);
  return fim < 0 ? [...ordem] : ordem.slice(0, fim);
}
export interface RespostaDeNivel { nivel: string; /** nulo: "Não sei" */ certo: boolean | null; opcoes: number }
/** O nível mais alto com metade do que se podia acertar, já sem o que o chute daria, nele e na soma dos de antes:
 *  um tropeço no fácil não derruba quem acerta o difícil. */
export function nivelDaGramatica(niveis: readonly string[], respostas: readonly RespostaDeNivel[]): string {
  let nivel = "abaixo de A1", soma = 0, cabia = 0;
  for (const n of niveis) {
    const daqui = respostas.filter((r) => r.nivel === n);
    const liquido = daqui.reduce((s, r) => s + (r.certo === null ? 0 : r.certo ? 1 : -1 / (r.opcoes - 1)), 0);
    soma += liquido; cabia += daqui.length;
    if (daqui.length && liquido >= daqui.length / 2 && soma >= cabia / 2) nivel = n;
  }
  return nivel;
}
