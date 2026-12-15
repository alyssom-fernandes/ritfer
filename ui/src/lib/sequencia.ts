// Ritfer: sequência de dias, com folgas guardadas e sem punição (escopo 5, item 5).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Regra: cada 7 dias de estudo na sequência guardam 1 folga (no máximo 2). Um dia
// sem estudo gasta uma folga, se houver, e a sequência segue. Sem folga, ela
// recomeça, sem aviso vermelho nem perda de nada além do número. Hoje ainda não
// conta como falta: o dia não acabou.

import type { DiaHistorico } from "./nucleo";

export const POR_FOLGA = 7;
export const MAX_FOLGAS = 2;

export interface Sequencia {
  dias: number;
  folgas: number;
  hojeFeito: boolean;
}

export function calcularSequencia(historico: DiaHistorico[], janela = 365): Sequencia {
  const estudou = new Set(historico.filter((d) => d.revisoes > 0).map((d) => d.dias_atras));
  let dias = 0;
  let folgas = 0;
  for (let atras = janela - 1; atras >= 0; atras--) {
    if (estudou.has(atras)) {
      dias++;
      if (dias % POR_FOLGA === 0 && folgas < MAX_FOLGAS) folgas++;
    } else if (atras === 0) {
      // hoje ainda não acabou
    } else if (folgas > 0) {
      folgas--;
    } else {
      dias = 0;
    }
  }
  return { dias, folgas, hojeFeito: estudou.has(0) };
}
