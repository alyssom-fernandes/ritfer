// Ritfer: os dias de estudo, do jeito que a semana, a sequência e os lembretes contam.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O dia é o do Anki: vira na hora escolhida no Anki (4h por padrão), então estudar à meia-noite e
// meia ainda conta para o dia anterior, como as revisões. Um dia conta com uma resposta de cartão
// (o revlog, que sincroniza) ou com um exercício de inglês. A prática fica no aparelho
// (IndexedDB); para o iPhone e o computador verem os mesmos dias, o número de cada dia com prática
// vai também numa chave da coleção, "ritfer:dias-pratica", que sincroniza pelo AnkiWeb. Vão só os
// números dos dias, nada do que foi praticado.

import { nucleo, type DiaHistorico } from "./nucleo";
import { eventosDeTodas } from "./pratica/armazem";
import { lerHabito, type Habito } from "./habito";
import { calcularSequencia, type Sequencia } from "./sequencia";

const DIA = 86_400_000;
const CHAVE_PRATICA = "ritfer:dias-pratica";
/** quantos dias de prática ficam na coleção (os mais antigos saem) */
const GUARDAR = 1500;

export interface Dias {
  /** o dia do Anki de hoje (dias desde a criação da coleção) */
  hoje: number;
  /** quando o dia de hoje acaba (ms), pela virada do Anki */
  fimDeHoje: number;
  /** respostas de cartão por dia */
  cartoes: Map<number, number>;
  /** dias com exercício de inglês */
  pratica: Set<number>;
  /** os dias que contam: cartão ou prática */
  estudados: Set<number>;
}
type Base = Pick<Dias, "hoje" | "fimDeHoje">;

/** O dia do Anki de um instante (ms), do mesmo jeito que o núcleo conta o revlog. */
export const diaDe = (ms: number, b: Base) => b.hoje - Math.floor((b.fimDeHoje - ms) / DIA);
/** Quando um dia do Anki começa (ms). */
export const inicioDe = (dia: number, b: Base) => b.fimDeHoje - (b.hoje - dia + 1) * DIA;
/** O dia da semana em que um dia do Anki começa (0 = domingo), pelo relógio deste aparelho. */
export const semanaDe = (dia: number, b: Base) => new Date(inicioDe(dia, b)).getDay();
/** A data (AAAA-MM-DD) em que um dia do Anki começa, pelo relógio deste aparelho. */
export function dataDe(dia: number, b: Base): string {
  const d = new Date(inicioDe(dia, b));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function montarDias(base: Base, historico: DiaHistorico[], pratica: Iterable<number>): Dias {
  const cartoes = new Map<number, number>();
  for (const x of historico) if (x.revisoes > 0) cartoes.set(base.hoje - x.dias_atras, x.revisoes);
  const p = new Set([...pratica].filter((d) => d <= base.hoje));
  return { ...base, cartoes, pratica: p, estudados: new Set([...cartoes.keys(), ...p]) };
}

async function praticaGuardada(): Promise<number[]> {
  try {
    const v = (await nucleo.lerConfig(CHAVE_PRATICA)) as { dias?: unknown } | null;
    return Array.isArray(v?.dias) ? v.dias.filter((d): d is number => Number.isInteger(d)) : [];
  } catch {
    return [];
  }
}

// uma gravação por vez: dois exercícios seguidos não disputam a mesma chave
let gravando: Promise<void> = Promise.resolve();
function guardarPratica(novos: number[]): Promise<void> {
  gravando = gravando.then(async () => {
    const atuais = await praticaGuardada();
    const ja = new Set(atuais);
    if (novos.every((d) => ja.has(d))) return;
    const todos = [...new Set([...atuais, ...novos])].sort((a, b) => a - b).slice(-GUARDAR);
    await nucleo.gravarConfig(CHAVE_PRATICA, { dias: todos });
  }).catch(() => { /* fica para a próxima prática ou abertura do Hoje */ });
  return gravando;
}

/**
 * Os dias de estudo. Quem já pediu o resumo e o histórico ao núcleo (o Hoje) os passa, para não
 * pedir duas vezes. O histórico vai até 3.650 dias (o teto do núcleo): a sequência e o recorde
 * olham a história inteira.
 */
export async function lerDias(r?: { proximo_dia_ms: number; dia_do_anki: number }, h?: { dia_do_anki: number; dias: DiaHistorico[] }): Promise<Dias> {
  const [resumo, hist, guardada] = await Promise.all([r ?? nucleo.resumo(), h ?? nucleo.historico(3650), praticaGuardada()]);
  const base: Base = { hoje: hist.dia_do_anki, fimDeHoje: resumo.proximo_dia_ms };
  // a prática deste aparelho que ainda não chegou à coleção: na primeira vez, toda (os dias de
  // antes desta versão); depois, só as duas últimas semanas
  let primeira = false;
  try { primeira = localStorage.getItem("ritfer:dias-pratica-juntados") !== "1"; } catch { /* sem localStorage */ }
  let local: number[] = [];
  try { local = (await eventosDeTodas({ desde: inicioDe(base.hoje - (primeira ? 3650 : 14), base) })).map((e) => diaDe(e.em, base)); } catch { /* sem prática */ }
  const guardadaSet = new Set(guardada);
  const faltam = [...new Set(local)].filter((d) => !guardadaSet.has(d) && d <= base.hoje);
  if (faltam.length) void guardarPratica(faltam);
  if (primeira) { try { localStorage.setItem("ritfer:dias-pratica-juntados", "1"); } catch { /* vale só agora */ } }
  return montarDias(base, hist.dias, [...guardada, ...local]);
}

let base: Base | null = null;
let marcado: number | null = null;
/** Chamada a cada exercício registrado: o dia com prática vai para a coleção (uma vez por dia). */
export async function marcarPratica(em = Date.now()): Promise<void> {
  try {
    if (!base || em >= base.fimDeHoje) {
      const r = await nucleo.resumo();
      base = { hoje: r.dia_do_anki, fimDeHoje: r.proximo_dia_ms };
    }
    const dia = diaDe(em, base);
    if (dia === marcado) return;
    marcado = dia;
    await guardarPratica([dia]);
    const { avisarEstudo } = await import("./lembrete");
    void avisarEstudo(dataDe(dia, base));
  } catch { /* sem núcleo aberto: a abertura seguinte do Hoje junta este dia */ }
}

/** Os dias de descanso planejados, pelo período que valia em cada dia. */
export function descansoDe(h: Habito, b: Base): (dia: number) => boolean {
  const periodos = [...(h.descanso ?? [])].sort((x, y) => x.desde - y.desde);
  if (!periodos.some((p) => p.dias.length)) return () => false;
  return (dia) => {
    let valem: number[] = [];
    for (const p of periodos) {
      if (p.desde > dia) break;
      valem = p.dias;
    }
    return valem.includes(semanaDe(dia, b));
  };
}

export function sequenciaDe(d: Dias, h: Habito): Sequencia {
  return calcularSequencia({ hoje: d.hoje, estudados: d.estudados, descanso: descansoDe(h, d) });
}

export async function lerSequencia(): Promise<{ dias: Dias; habito: Habito; seq: Sequencia }> {
  const [dias, habito] = await Promise.all([lerDias(), lerHabito()]);
  return { dias, habito, seq: sequenciaDe(dias, habito) };
}

/** Há quantos dias não há estudo (0 = hoje já teve). */
export function diasSemEstudo(d: Dias): number {
  let ultimo = -Infinity;
  for (const x of d.estudados) if (x > ultimo) ultimo = x;
  return Number.isFinite(ultimo) ? d.hoje - ultimo : Infinity;
}

/** "47 dias seguidos" (ou "1 dia seguido"). */
export const nDias = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "dia seguido" : "dias seguidos"}`;

/** O texto do lembrete da noite, no Windows e no iPhone: neutro, sem cobrança. */
export function textoLembrete(seq: Sequencia, h: Habito): string {
  const bastam = `Hoje, ${h.meta} ${h.meta === 1 ? "cartão já basta" : "cartões já bastam"}.`;
  const mostra = h.sequencia !== false;
  // com a sequência à vista, o aviso diz a regra dela: um cartão já faz o dia contar (dizer "10
  // cartões já bastam" faria parecer que a sequência pede a meta mínima)
  if (mostra && seq.espera) return `Estude hoje e o dia que faltou não quebra a sequência de ${seq.dias.toLocaleString("pt-BR")} dias.`;
  if (mostra && seq.dias > 0) return `${nDias(seq.dias)}. Hoje, um cartão já conta.`;
  return `${bastam} Um exercício de língua também conta.`;
}
