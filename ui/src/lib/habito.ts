// Ritfer: o hábito sem culpa. Uma meta mínima do dia (pequena de propósito: num dia ruim, ela
// basta para o dia contar), o plano por data (uma prova ou entrevista) e o lembrete do app no
// Windows. A meta e o plano vão com a coleção (sincronizam); o lembrete é deste aparelho.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { nucleo } from "./nucleo";

export interface Habito {
  /** cartões respondidos que já fazem o dia contar */
  meta: number;
  /** prova, entrevista ou viagem: data (AAAA-MM-DD), o que é e o baralho a terminar */
  data: { quando: string; oque: string; baralho: string } | null;
  /** "por que estou estudando", nas palavras da pessoa (aparece no Hoje) */
  porque?: string;
  /** o plano se-então: quando e onde o estudo acontece ("depois do café, na mesa da cozinha") */
  gatilho?: string;
  /** a meta da semana: em quantos dias estudar (cartões ou prática contam), em qualquer ordem */
  semana?: number;
  /** mostrar a sequência de dias no Hoje (padrão: sim) */
  sequencia?: boolean;
  /** até onde a pessoa quer chegar, em dias seguidos (0 = sem meta) */
  alvo?: number;
  /** os dias de descanso planejados, por período: cada um vale do dia do Anki "desde" em
   *  diante, para que mudar não reescreva o passado. Dias da semana com 0 = domingo. */
  descanso?: { desde: number; dias: number[] }[];
  /** os dias da semana (0 = domingo) que o app pôs como "mínimo" nos dias leves do FSRS */
  leves?: number[];
}
export const HABITO_PADRAO: Habito = { meta: 10, data: null, porque: "", gatilho: "", semana: 4, sequencia: true, alvo: 0, descanso: [], leves: [] };

/** Os dias de descanso que valem hoje (0 = domingo). */
export function descansoAtual(h: Habito): number[] {
  const p = h.descanso ?? [];
  return p.length ? p[p.length - 1].dias : [];
}

/** Os períodos de descanso com a mudança valendo de hoje em diante; o passado fica como era. */
export function mudarDescanso(h: Habito, hoje: number, dias: number[]): { desde: number; dias: number[] }[] {
  const antes = (h.descanso ?? []).filter((p) => p.desde < hoje);
  return [...antes, { desde: hoje, dias: [...new Set(dias)].sort((a, b) => a - b) }];
}
const CHAVE = "ritfer:habito";

export async function lerHabito(): Promise<Habito> {
  try {
    const v = (await nucleo.lerConfig(CHAVE)) as Partial<Habito> | null;
    return { ...HABITO_PADRAO, ...(v ?? {}) };
  } catch {
    return { ...HABITO_PADRAO };
  }
}
export async function gravarHabito(h: Habito): Promise<void> {
  await nucleo.gravarConfig(CHAVE, h);
}

/** AAAA-MM-DD pelo relógio deste aparelho (o toISOString dá o dia em UTC: em Brasília, depois
 *  das 21h, já seria amanhã). */
export function dataLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Quantos dias faltam até a data (0 = hoje), pelo relógio deste aparelho. */
export function diasAte(quando: string): number {
  const [a, m, d] = quando.split("-").map(Number);
  const alvo = new Date(a, m - 1, d).getTime();
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  return Math.round((alvo - hoje.getTime()) / 86400000);
}

/** O que o plano por data pede: quantos novos faltam no baralho e quantos por dia. */
export async function contaDoPlano(h: Habito): Promise<{ dias: number; novos: number; porDia: number } | null> {
  if (!h.data) return null;
  const dias = diasAte(h.data.quando);
  if (dias < 0) return null;
  const busca = h.data.baralho ? `deck:"${h.data.baralho.replace(/"/g, '\\"')}" is:new -is:suspended` : "is:new -is:suspended";
  const novos = (await nucleo.buscar(busca, 1)).total;
  // deixa os últimos dias para revisar: os novos terminam 3 dias antes (ou na véspera, se faltar pouco)
  const util = Math.max(1, dias - (dias > 10 ? 3 : 1));
  return { dias, novos, porDia: Math.ceil(novos / util) };
}

// ------------------------------------------------------------------ lembrete (app Windows)
export interface Lembrete { ligado: boolean; hora: string }
const CHAVE_LEMBRETE = "ritfer:lembrete";
export function lerLembrete(): Lembrete {
  try { return { ligado: false, hora: "20:00", ...JSON.parse(localStorage.getItem(CHAVE_LEMBRETE) ?? "{}") }; } catch { return { ligado: false, hora: "20:00" }; }
}
export function gravarLembrete(l: Lembrete): void {
  try { localStorage.setItem(CHAVE_LEMBRETE, JSON.stringify(l)); } catch { /* vale só agora */ }
}
export const ehApp = () => "__TAURI_INTERNALS__" in window;

/** Mostra a notificação do Windows (só no app). */
export async function avisar(titulo: string, corpo: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("avisar", { titulo, corpo });
}

/** Verifica, a cada minuto, se passou da hora e o dia ainda não tem estudo (cartão ou prática);
 *  avisa uma vez por dia. Depois de 7 dias seguidos sem estudo, se cala, como o Duolingo, que
 *  para no sétimo dia. Funciona enquanto o app estiver aberto (mesmo minimizado). */
export function vigiarLembrete(): () => void {
  if (!ehApp()) return () => {};
  const conferir = async () => {
    const l = lerLembrete();
    if (!l.ligado) return;
    const agora = new Date();
    const [h, m] = l.hora.split(":").map(Number);
    if (agora.getHours() * 60 + agora.getMinutes() < h * 60 + m) return;
    const dia = dataLocal(agora);
    if (localStorage.getItem("ritfer:lembrete-dia") === dia) return;
    try {
      const { lerSequencia, textoLembrete, diasSemEstudo } = await import("./dias");
      const { dias, seq, habito } = await lerSequencia();
      localStorage.setItem("ritfer:lembrete-dia", dia);
      if (seq.hojeFeito || diasSemEstudo(dias) >= 7) return;
      await avisar("Ritfer", textoLembrete(seq, habito));
    } catch { /* tenta de novo no próximo minuto */ }
  };
  const t = setInterval(conferir, 60_000);
  void conferir();
  return () => clearInterval(t);
}
