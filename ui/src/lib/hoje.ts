// Ritfer: lê do núcleo o que a conta do dia precisa (lib/conta.ts) e devolve a conta pronta.
// Quem mostra "quanto falta hoje" (o Hoje, o Progresso, o ícone do app) chama só isto.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { contaDoDia, mediaPorDia, type BaralhoDaConta, type Conta, type PlanoDeAtrasados } from "./conta";
import { colecao } from "./mudancas";
import { nucleo, type Baralho, type DiaHistorico, type Resumo } from "./nucleo";

export interface Hoje {
  conta: Conta;
  /** o mesmo que conta.total */
  total: number;
  resumo: Resumo;
  dias: DiaHistorico[];
  /** todos os baralhos do topo, sem o que o plano monta */
  baralhos: Baralho[];
  atual: number;
  plano: PlanoDeAtrasados | null;
  feitasHoje: number;
  mediaPorDia: number;
  /** o baralho do plano existe agora na coleção */
  montado: boolean;
  /** quantas mudanças a coleção já tinha quando a conta foi feita (lib/mudancas.ts), e a que horas */
  mudancas: number;
  em: number;
}

/** o dia do Anki da última conta: o estudo guarda as respostas do dia por ele (lib/respostas.ts) */
let dia = 0;
export const ultimoDia = () => dia;

/** A última conta, se nada mudou desde ela (a coleção e a prática contam as mudanças): com ela, voltar ao Hoje
 *  mostra os números na hora. Vale dez minutos, porque o que está aprendendo volta com o relógio. */
let guardada: Hoje | null = null;
export function contaGuardada(): Hoje | null {
  if (!guardada || guardada.mudancas !== colecao.mudancas || Date.now() - guardada.em > 600_000) return null;
  return colecao.atual === null || colecao.atual === guardada.atual ? guardada : { ...guardada, atual: colecao.atual };
}

const FORA = "-is:suspended -is:buried";
const quantos = async (busca: string) => {
  const r = await nucleo.buscar(busca, 1);
  return r.por === "cartao" ? r.total : 0;
};

/** O começo do dia fica neste aparelho: com ele, a cota do plano não encolhe nem cresce enquanto se
 *  estuda. Só cresce se aparecer mais (uma sincronização). */
const CHAVE_COMECO = "ritfer:comeco-do-dia";
function comecoDoDia(dia: number, atrasados: number, vencidas: number) {
  let c = { dia, atrasados, vencidas };
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE_COMECO) ?? "null") as typeof c | null;
    if (g?.dia === dia) c = { dia, atrasados: Math.max(g.atrasados, atrasados), vencidas: Math.max(g.vencidas, vencidas) };
    localStorage.setItem(CHAVE_COMECO, JSON.stringify(c));
  } catch { /* sem armazenamento: vale o de agora */ }
  return c;
}

/** O baralho que o plano de atrasados monta não é matéria de ninguém: sai de toda lista. */
export async function semOPlano(baralhos: Baralho[]): Promise<Baralho[]> {
  const id = await nucleo.lerConfig("ritfer:recuperacao").then((v) => Number((v as { did?: unknown } | null)?.did) || 0).catch(() => 0);
  return baralhos.filter((x) => !(x.filtrado && (id ? x.id === id : x.nome === "Recuperação")));
}

export async function lerPlanoDeAtrasados(): Promise<PlanoDeAtrasados | null> {
  const v = (await nucleo.lerConfig("ritfer:plano")) as Partial<PlanoDeAtrasados> | null;
  // só existe quando a pessoa escolheu; o padrão antigo (14 dias, sozinho) nunca foi gravado
  return v?.modo && v.modo !== "tudo" ? { modo: v.modo, dias: v.dias ?? 14, minutos: v.minutos ?? 15, inicio_dia: v.inicio_dia } : null;
}
export const gravarPlanoDeAtrasados = (p: PlanoDeAtrasados) => nucleo.gravarConfig("ritfer:plano", p);

export async function quantoHoje(): Promise<Hoje> {
  const mudancas = colecao.mudancas;
  const [resumo, h, b, plano, idPlano, atrasados, vencidas, aprendendo] = await Promise.all([
    nucleo.resumo(), nucleo.historico(3650), nucleo.baralhos(), lerPlanoDeAtrasados().catch(() => null),
    nucleo.lerConfig("ritfer:recuperacao").then((v) => Number((v as { did?: unknown } | null)?.did) || 0).catch(() => 0),
    // prop:due usa a data de origem do cartão, mesmo dentro de um filtrado
    quantos(`is:review -is:learn prop:due<0 ${FORA}`),
    quantos(`is:review -is:learn prop:due<=0 ${FORA}`),
    quantos(`is:learn -prop:due>0 ${FORA}`),
  ]);
  dia = resumo.dia_do_anki;
  const doPlano = (x: Baralho) => x.filtrado && (idPlano ? x.id === idPlano : x.nome === "Recuperação");
  const montado = b.baralhos.find(doPlano);
  const baralhos = b.baralhos.filter((x) => !doPlano(x));
  const hoje = h.dias.find((d) => d.dias_atras === 0);
  const media = mediaPorDia(h.dias);
  const comeco = comecoDoDia(resumo.dia_do_anki, atrasados, vencidas);
  // o que o plano tirou dos baralhos e está no meio do aprendizado ainda falta hoje
  const aprendendoLa = montado?.aprendizado ?? 0;
  const contados: BaralhoDaConta[] = aprendendoLa ? [...baralhos, { id: montado!.id, nome: "Atrasados", novos: 0, aprendizado: aprendendoLa, revisao: 0 }] : baralhos;
  const agora = contados.reduce((s, x) => s + x.aprendizado, 0);
  const contar = (l: BaralhoDaConta[]) => contaDoDia({
    baralhos: l, atrasados, vencidas, maisTarde: Math.max(0, aprendendo - agora),
    feitasHoje: hoje?.revisoes ?? 0, msHoje: hoje?.ms ?? 0, mediaMs: resumo.media_ms_resposta, mediaPorDia: media,
    plano, diaAnki: resumo.dia_do_anki, atrasadosNoComeco: comeco.atrasados, vencidasNoComeco: comeco.vencidas,
  });
  let conta = contar(contados);
  // os atrasados que o plano vai levar seguram os novos no limite do dia; montado o plano, eles voltam
  // a caber. A conta já diz o número de depois, senão o Hoje mudava de 133 para 153 ao abrir o estudo
  if (conta.plano && conta.rever && conta.novosSegurados) {
    const depois = new Map(await nucleo.planoNovos(conta.rever).then((r) => r.baralhos.map((x) => [x.id, x.novos] as const), () => []));
    conta = contar(contados.map((x) => {
      const novos = depois.get(x.id) ?? x.novos;
      return { ...x, novos, novos_segurados: Math.max(0, (x.novos_segurados ?? 0) + x.novos - novos) };
    }));
  }
  return (guardada = { conta, total: conta.total, resumo, dias: h.dias, baralhos, atual: b.atual, plano, feitasHoje: hoje?.revisoes ?? 0, mediaPorDia: media, montado: !!montado, mudancas, em: Date.now() });
}

/** O filtrado que o app montava sozinho: sem plano escolhido, ele se desfaz e os cartões voltam aos
 *  baralhos. Devolve se havia algum. */
export async function desfazerPlanoSozinho(): Promise<boolean> {
  const id = await nucleo.lerConfig("ritfer:recuperacao").then((v) => Number((v as { did?: unknown } | null)?.did) || 0);
  if (!id) return false;
  const r = (await nucleo.planoEncerrar()) as { havia?: boolean };
  return !!r.havia;
}
