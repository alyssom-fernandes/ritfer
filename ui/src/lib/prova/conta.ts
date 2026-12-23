// Ritfer: as contas da prova com data. Só datas e números: roda também no teste (conta.teste.mjs).
//
// Até a reta final, o estudo é o de sempre: a conta só diz quantos novos por dia cabem para ver tudo a tempo. Na
// reta final (até sete dias, um quarto do tempo que havia), tudo o que já foi visto passa mais uma vez, dividido
// pelos dias que faltam, e nenhuma data muda (o núcleo faz isso num baralho temporário, prova.rs).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Marcada {
  /** o dia da prova, AAAA-MM-DD */
  data: string;
  /** o dia em que ela foi marcada: com ele, o tamanho da reta final não muda conforme os dias passam */
  desde: string;
  /** o limite de novos que este baralho tinha antes (nulo: nenhum só dele), para voltar quando a prova sair */
  antes?: number | null;
}
/** O que o núcleo conta (prova_contas). */
export interface Contas {
  total: number; suspensos: number; novos: number; vistos: number; aprendendo: number;
  /** voltam em 21 dias ou mais */
  firmes: number;
  /** revisões já marcadas para daqui a k dias; as atrasadas ficam no 0 */
  agenda: number[];
  /** dos vistos, os que já passaram nesta reta final; desses, os de hoje; e os que faltam */
  revistos: number; hoje: number; faltam: number;
}
export type Fase = "caminho" | "reta" | "hoje" | "passou";
export interface Momento {
  /** quantos dias faltam (0 = é hoje; negativo = já passou) */
  dias: number;
  /** quantos dias antes da prova a revisão final começa */
  reta: number;
  /** há quantos dias ela começou, contando hoje (0 = ainda não) */
  naReta: number;
  fase: Fase;
}

const DIA = 86_400_000;
const meioDia = (d: string) => { const [a, m, x] = d.split("-").map(Number); return Date.UTC(a, m - 1, x, 12); };
export const ehData = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && somar(d, 0) === d;
/** Quantos dias de `de` até `ate`. */
export const entre = (de: string, ate: string): number => Math.round((meioDia(ate) - meioDia(de)) / DIA);
export function somar(d: string, n: number): string { const x = new Date(meioDia(d) + n * DIA); return Number.isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10); }

export function momento(m: Marcada, hoje: string): Momento {
  const dias = entre(hoje, m.data);
  const havia = Math.max(entre(m.desde, m.data), dias, 1);
  const reta = Math.min(7, Math.max(1, Math.floor(havia / 4)));
  const fase: Fase = dias < 0 ? "passou" : dias === 0 ? "hoje" : dias <= reta ? "reta" : "caminho";
  return { dias, reta, naReta: fase === "reta" ? reta - dias + 1 : 0, fase };
}

/** Por quantos dias os novos se dividem: até a véspera da revisão final; dentro dela, os dias que restam. */
export const diasDeNovos = (m: Momento): number => (m.fase === "caminho" ? m.dias - m.reta : m.fase === "reta" ? m.dias : 0);
/** Quantos novos por dia para ver todos a tempo. */
export function novosPorDia(novos: number, m: Momento): number {
  const d = diasDeNovos(m);
  return d > 0 && novos > 0 ? Math.ceil(novos / d) : 0;
}
/** Em quantos dias acabam os novos nesse ritmo (hoje conta). */
export const diasNoRitmo = (novos: number, porDia: number): number => (novos <= 0 ? 0 : porDia <= 0 ? Infinity : Math.ceil(novos / porDia));

/** A parte de hoje na revisão final: o que faltava de manhã, dividido pelos dias que restam, menos o já feito. */
export function parteDeHoje(c: Pick<Contas, "faltam" | "hoje">, m: Momento): { cota: number; feitos: number; resta: number } {
  if (m.fase !== "reta") return { cota: 0, feitos: 0, resta: 0 };
  const cota = Math.ceil((c.faltam + c.hoje) / m.dias);
  return { cota, feitos: Math.min(c.hoje, cota), resta: Math.min(c.faltam, Math.max(0, cota - c.hoje)) };
}

export interface DiaDaFaixa { data: string; revisoes: number; novos: number; final: number; naReta: boolean }
/** Os dias até a véspera da prova: antes da reta, as revisões já marcadas e os novos do ritmo; dentro dela, a parte
 *  de cada dia na revisão final, que já inclui as marcadas. */
export function faixa(c: Pick<Contas, "agenda" | "novos" | "total" | "faltam" | "hoje">, m: Momento, hoje: string, porDia: number): DiaDaFaixa[] {
  const ate = diasDeNovos(m);
  let novos = c.novos, final = m.fase === "reta" ? c.faltam : c.total;
  return Array.from({ length: Math.max(0, m.dias) }, (_, k) => {
    const naReta = m.dias - k <= m.reta, n = k < ate ? Math.min(porDia, novos) : 0;
    const f = !naReta ? 0 : k === 0 ? parteDeHoje(c, m).resta : Math.ceil(final / (m.dias - k));
    novos -= n;
    final -= f;
    return { data: somar(hoje, k), revisoes: naReta ? 0 : c.agenda[k] ?? 0, novos: n, final: f, naReta };
  });
}
/** Com dias demais para uma coluna cada, a faixa junta por semana. O último grupo é sempre a reta final. */
export interface Grupo { de: string; ate: string; revisoes: number; novos: number; final: number; naReta: boolean }
export function juntar(dias: DiaDaFaixa[], maximo = 31): Grupo[] {
  const um = (l: DiaDaFaixa[]) => ({ de: l[0].data, ate: l.at(-1)!.data, revisoes: l.reduce((s, d) => s + d.revisoes, 0), novos: l.reduce((s, d) => s + d.novos, 0), final: l.reduce((s, d) => s + d.final, 0), naReta: l[0].naReta });
  if (dias.length <= maximo) return dias.map((d) => um([d]));
  const antes = dias.filter((d) => !d.naReta), reta = dias.filter((d) => d.naReta), tam = Math.max(7, Math.ceil(antes.length / (maximo - 1))), grupos: DiaDaFaixa[][] = [];
  for (let i = 0; i < antes.length; i += tam) grupos.push(antes.slice(i, i + tam));
  return [...grupos, ...(reta.length ? [reta] : [])].map(um);
}

/** "amanhã", "em 12 dias" */
export const emDias = (dias: number): string => (dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `em ${dias.toLocaleString("pt-BR")} dias`);
