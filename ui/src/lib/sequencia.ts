// Ritfer: a sequência de dias, sem penhasco (docs/pesquisa-engajamento.md).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Um dia conta com qualquer estudo (uma resposta de cartão ou um exercício de língua); quem
// monta os dias é lib/dias.ts. Aqui só a regra, olhando a história inteira, do dia mais antigo
// até hoje:
// - cada 7 dias estudados na sequência guardam 1 folga (no máximo 2). Um dia sem estudo gasta
//   uma folga e a sequência segue: o dia fica "guardado";
// - sem folga, a volta: estudar no próximo dia guarda o dia que faltou. Vale uma vez a cada 30
//   dias. Faltar de novo antes de voltar recomeça a sequência;
// - dias de descanso planejados não contam nem quebram;
// - hoje ainda não é falta: o dia não acabou;
// - o recorde e o total de dias estudados nunca zeram.
// Os dias guardados (folga ou volta) não somam: a sequência conta os dias estudados.
// Sem importações: roda também no teste de ui/tools/testar-sequencia.ts.

export const POR_FOLGA = 7;
export const MAX_FOLGAS = 2;
export const INTERVALO_VOLTA = 30;
/** os marcos da sequência e do total de dias estudados */
export const MARCOS_SEQUENCIA = [3, 7, 14, 30, 100, 180, 365, 500, 1000];
export const MARCOS_TOTAL = [100, 365, 1000];

/** Os títulos da sequência, como níveis que sobem com o fogo (pedido do dono em 22/12/2026, como a
 *  conquista "Wildfire" do Duolingo): cada um vem no marco do mesmo número de dias seguidos. Saem do
 *  recorde, então ficam: a sequência que recomeça não tira o título já ganho. */
export const TITULOS: readonly (readonly [number, string])[] = [
  [3, "Faísca"], [7, "Chama"], [14, "Labareda"], [30, "Fogueira"], [100, "Forja"],
  [180, "Farol"], [365, "Sol"], [500, "Estrela"], [1000, "Constelação"],
];

/** O título de quem já chegou a `dias` seguidos (use o recorde) e o próximo, com os dias dele. */
export function tituloDe(dias: number): { atual: string | null; proximo: { nome: string; dias: number } | null } {
  let atual: string | null = null;
  for (const [n, nome] of TITULOS) {
    if (dias < n) return { atual, proximo: { nome, dias: n } };
    atual = nome;
  }
  return { atual, proximo: null };
}

/**
 * - estudado: o dia teve estudo;
 * - folga / volta: sem estudo, mas guardado (por uma folga ou pela volta no dia seguinte);
 * - espera: sem estudo, esperando a volta (estudar no próximo dia o guarda);
 * - descanso: dia de descanso planejado, sem estudo;
 * - parado: sem estudo e sem nada que o guardasse;
 * - hoje: hoje, ainda sem estudo.
 */
export type EstadoDia = "estudado" | "folga" | "volta" | "espera" | "descanso" | "parado" | "hoje";

export interface Marco { tipo: "sequencia" | "total"; n: number; dia: number }

export interface Sequencia {
  /** dias estudados na sequência atual */
  dias: number;
  /** dias sem estudo guardados por folga ou pela volta, na sequência atual */
  guardados: number;
  /** folgas guardadas agora (0 a MAX_FOLGAS) */
  folgas: number;
  hojeFeito: boolean;
  /** um dia sem estudo espera a volta: estudar hoje o guarda e a sequência segue */
  espera: boolean;
  /** daqui a quantos dias a volta pode ser usada de novo (0 = já pode) */
  voltaEm: number;
  /** a maior sequência já feita (dias estudados) */
  recorde: number;
  /** dias estudados no total */
  total: number;
  /** o estado de cada dia, do primeiro com estudo até hoje */
  estados: Map<number, EstadoDia>;
  /** a primeira vez que cada marco foi alcançado (o dia) */
  marcos: Marco[];
}

export interface EntradaSequencia {
  /** o dia de hoje (um número que cresce um por dia, como o dia do Anki) */
  hoje: number;
  /** os dias com estudo */
  estudados: ReadonlySet<number>;
  /** o dia é de descanso planejado? */
  descanso?: (dia: number) => boolean;
}

export function calcularSequencia(e: EntradaSequencia): Sequencia {
  const descanso = e.descanso ?? (() => false);
  let inicio = e.hoje;
  for (const d of e.estudados) if (d < inicio) inicio = d;
  let dias = 0, guardados = 0, folgas = 0, recorde = 0, total = 0;
  let espera: number | null = null;
  let ultimaVolta: number | null = null;
  const estados = new Map<number, EstadoDia>();
  const marcos: Marco[] = [];
  const vistos = new Set<number>();
  const recomecar = () => { dias = 0; guardados = 0; folgas = 0; };

  for (let d = inicio; d <= e.hoje; d++) {
    if (e.estudados.has(d)) {
      if (espera !== null) {
        // a volta: o dia que faltou fica guardado
        estados.set(espera, "volta");
        guardados++;
        ultimaVolta = d;
        espera = null;
      }
      dias++;
      total++;
      if (dias % POR_FOLGA === 0 && folgas < MAX_FOLGAS) folgas++;
      estados.set(d, "estudado");
      if (dias > recorde) recorde = dias;
      if (MARCOS_SEQUENCIA.includes(dias) && !vistos.has(dias)) {
        vistos.add(dias);
        marcos.push({ tipo: "sequencia", n: dias, dia: d });
      }
      if (MARCOS_TOTAL.includes(total)) marcos.push({ tipo: "total", n: total, dia: d });
    } else if (d === e.hoje) {
      estados.set(d, "hoje");
    } else if (descanso(d)) {
      estados.set(d, "descanso");
    } else if (espera !== null) {
      // faltou de novo antes de voltar: a sequência recomeça (o recorde e o total ficam)
      estados.set(espera, "parado");
      estados.set(d, "parado");
      espera = null;
      recomecar();
    } else if (folgas > 0) {
      folgas--;
      guardados++;
      estados.set(d, "folga");
    } else if (dias > 0 && (ultimaVolta === null || d - ultimaVolta >= INTERVALO_VOLTA)) {
      espera = d;
      estados.set(d, "espera");
    } else {
      estados.set(d, "parado");
      recomecar();
    }
  }

  return {
    dias, guardados, folgas,
    hojeFeito: e.estudados.has(e.hoje),
    espera: espera !== null,
    voltaEm: ultimaVolta === null ? 0 : Math.max(0, ultimaVolta + INTERVALO_VOLTA - e.hoje),
    recorde, total, estados, marcos,
  };
}

/** A sequência que acabou enquanto a pessoa esteve fora (7 dias ou mais): quantos dias tinha e o
 *  último deles. Nula enquanto ela segue, ou se uma nova já começou antes de hoje. */
export function sequenciaQueAcabou(e: EntradaSequencia): { dias: number; ultimo: number } | null {
  const agora = calcularSequencia(e);
  if (agora.dias > (agora.hojeFeito ? 1 : 0)) return null;
  let ultimo = -Infinity;
  for (const d of e.estudados) if (d < e.hoje && d > ultimo) ultimo = d;
  if (!Number.isFinite(ultimo)) return null;
  const { dias } = calcularSequencia({ ...e, hoje: ultimo, estudados: new Set([...e.estudados].filter((d) => d <= ultimo)) });
  return dias >= 7 ? { dias, ultimo } : null;
}

/** Os próximos marcos da sequência acima de um número de dias (para escolher até onde ir). */
export function proximosMarcos(dias: number, quantos = 3): number[] {
  return [7, 14, 30, 50, 100, 180, 365, 500, 1000].filter((n) => n > dias).slice(0, quantos);
}
