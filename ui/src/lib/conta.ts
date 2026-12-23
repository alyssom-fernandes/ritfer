// Ritfer: a conta do dia, uma só, para o Hoje, o Progresso e o número no ícone do app.
// Diz o que há para hoje (novos dentro do limite, aprendendo e para rever), em cada baralho e no
// total, o que o limite do dia segurou e, só para quem escolheu, a cota do plano de atrasados.
//
// Atrasado é o que venceu antes de hoje. Sem plano, o dia é tudo o que há. Com o plano, é o que
// vence hoje mais a fatia dos atrasados. O agendamento não muda: isto só conta.
//
// Sem importações: roda também no teste de ui/tools/testar-conta.ts.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface BaralhoDaConta {
  id: number; nome: string; novos: number; aprendizado: number; revisao: number;
  novos_segurados?: number; revisoes_seguradas?: number;
}
/** "tudo": já houve um plano e a pessoa o desligou (ou ele terminou) */
export interface PlanoDeAtrasados {
  modo: "prazo" | "tempo" | "tudo"; dias: number; minutos: number;
  /** o dia do Anki em que o plano começou: com ele, a data do fim não foge */
  inicio_dia?: number;
}
export interface Entrada {
  /** os baralhos do topo (cada um já soma os de dentro), sem o que o plano monta */
  baralhos: BaralhoDaConta[];
  /** revisões que venceram antes de hoje */
  atrasados: number;
  /** todas as revisões vencidas, com as de hoje */
  vencidas: number;
  /** aprendendo que só volta mais tarde, ainda hoje */
  maisTarde?: number;
  feitasHoje: number;
  msHoje: number;
  /** tempo médio por resposta; nulo sem histórico */
  mediaMs: number | null;
  /** respostas por dia de estudo */
  mediaPorDia: number;
  plano: PlanoDeAtrasados | null;
  diaAnki: number;
  /** quantos atrasados havia quando o dia começou (sem isso, vale o de agora) */
  atrasadosNoComeco?: number;
  /** quantas revisões vencidas havia quando o dia começou */
  vencidasNoComeco?: number;
}
export interface PlanoDoDia {
  modo: "prazo" | "tempo";
  /** revisões que faltam para fechar a cota de hoje */
  falta: number;
  /** a fatia dos atrasados de hoje */
  fatia: number;
  /** dias até o último, contando hoje; nulo: neste ritmo os atrasados não acabam */
  diasRestantes: number | null;
  /** plano por tempo: quanto falta estudar hoje */
  faltaMs: number;
}
export interface Conta {
  novos: number; aprendendo: number; rever: number; total: number;
  minutos: number;
  baralhos: { id: number; nome: string; n: number }[];
  novosSegurados: number; revisoesSeguradas: number;
  atrasados: number;
  maisTarde: number;
  /** vale a pena oferecer o plano? */
  oferecePlano: boolean;
  plano: PlanoDoDia | null;
  /** nada para rever, nada aprendendo e nenhum novo dentro do limite */
  feito: boolean;
}

/** sem histórico, 8 s por resposta */
const MS_SEM_HISTORICO = 8000;
export const minutosDe = (cartoes: number, mediaMs: number | null) =>
  cartoes ? Math.max(1, Math.round((cartoes * (mediaMs ?? MS_SEM_HISTORICO)) / 60_000)) : 0;

/** O que a pessoa costuma responder: a média dos últimos 30 dias em que estudou, sem hoje. Quem
 *  parou por meses continua com o ritmo que tinha, e não com zero. */
export function mediaPorDia(dias: { dias_atras: number; revisoes: number }[]): number {
  const l = dias.filter((d) => d.dias_atras > 0 && d.revisoes > 0).sort((a, b) => a.dias_atras - b.dias_atras).slice(0, 30);
  return l.length ? l.reduce((s, d) => s + d.revisoes, 0) / l.length : 0;
}

/** Quantos dias o plano ainda tem, contando hoje. */
export function diasDoPlano(p: PlanoDeAtrasados, diaAnki: number): number {
  return Math.max(1, p.dias - Math.max(0, diaAnki - (p.inicio_dia ?? diaAnki)));
}

export function contaDoPlano(e: Entrada, p: PlanoDeAtrasados): PlanoDoDia | null {
  if (p.modo === "tudo") return null;
  const atrasados0 = Math.max(e.atrasadosNoComeco ?? 0, e.atrasados);
  if (!atrasados0) return null;
  const vencidas0 = Math.max(e.vencidasNoComeco ?? 0, e.vencidas);
  const media = e.mediaMs ?? MS_SEM_HISTORICO;
  if (p.modo === "tempo") {
    const cabem = Math.floor((p.minutos * 60_000) / media);
    // o que vence num dia come parte do tempo; o que sobra é que diminui os atrasados
    const fatia = Math.max(0, Math.min(atrasados0, cabem - (vencidas0 - atrasados0)));
    const faltaMs = Math.max(0, p.minutos * 60_000 - e.msHoje);
    return { modo: "tempo", fatia, faltaMs, falta: faltaMs ? Math.min(e.vencidas, Math.max(1, Math.ceil(faltaMs / media))) : 0,
             diasRestantes: fatia ? Math.ceil(atrasados0 / fatia) : null };
  }
  const diasRestantes = diasDoPlano(p, e.diaAnki);
  const fatia = Math.ceil(atrasados0 / diasRestantes);
  // o que pode sobrar no fim do dia: não importa em que ordem os cartões vieram
  const podeSobrar = atrasados0 - fatia;
  return { modo: "prazo", fatia, faltaMs: 0, falta: Math.max(0, e.vencidas - podeSobrar), diasRestantes };
}

export function contaDoDia(e: Entrada): Conta {
  const soma = (f: (b: BaralhoDaConta) => number) => e.baralhos.reduce((s, b) => s + f(b), 0);
  const plano = e.plano ? contaDoPlano(e, e.plano) : null;
  const novos = soma((b) => b.novos), aprendendo = soma((b) => b.aprendizado);
  const rever = plano ? plano.falta : soma((b) => b.revisao);
  const total = novos + aprendendo + rever;
  return {
    novos, aprendendo, rever, total,
    minutos: minutosDe(total, e.mediaMs),
    baralhos: e.baralhos.map((b) => ({ id: b.id, nome: b.nome, n: b.novos + b.aprendizado + b.revisao }))
      .filter((b) => b.n > 0).sort((a, b) => b.n - a.n),
    novosSegurados: soma((b) => b.novos_segurados ?? 0),
    // com plano, o que fica para depois é escolha, não limite
    revisoesSeguradas: plano ? 0 : soma((b) => b.revisoes_seguradas ?? 0),
    atrasados: e.atrasados,
    maisTarde: e.maisTarde ?? 0,
    oferecePlano: !plano && e.atrasados > 40 && e.atrasados > 2 * e.mediaPorDia,
    plano,
    feito: total === 0,
  };
}

/** O conselho de diminuir os novos: só para quem já estuda há uma semana e está com as revisões
 *  acumulando. No dia em que a pessoa começou 50 de uma vez para a prova, seria bronca. */
export function avisaNovosDemais(o: { novos7: number; antigos7: number; diasComEstudo: number; atrasados: number; mediaPorDia: number }): boolean {
  return o.diasComEstudo >= 7 && o.novos7 >= 30 && o.novos7 > o.antigos7 && o.atrasados > o.mediaPorDia;
}
