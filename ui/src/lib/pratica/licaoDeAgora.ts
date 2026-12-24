// Ritfer: qual é a lição pronta de agora, para o Hoje e a Trilha dizerem o nome dela, e o que ficou pela metade.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { lingua } from "../lingua/atual.svelte";
import { letrasJa } from "../lingua/letrasJa.svelte";
import { dia, gravarKv, lerKv, mudarKv, type Evento } from "./armazem";
import { capacidades, nivelDe, type Capacidade } from "./conteudo";
import { estadosDosPassos, eventosEmOrdem } from "./dominio";
import { capacidadeDaVez, licoesDe, passoDe, type Andamento, type Bloco, type Passado } from "./licao";
import { nivelGuardado } from "./nivel";

const CHAVE = "licao";
/** a lição começada hoje e não terminada; a de outro dia não volta */
export async function licaoPelaMetade(l = lingua.id): Promise<Andamento | null> {
  const a = await lerKv<Andamento | null>(CHAVE, null, l).catch(() => null);
  return a?.licao?.dia === dia() && passoDe(a) ? a : null;
}
export const guardarLicao = (a: Andamento, l = lingua.id) => gravarKv(CHAVE, a, l);
export const largarLicao = (l = lingua.id) => mudarKv<Andamento>(CHAVE, () => undefined, l);

/** O histórico como a escolha dos itens precisa dele. */
export async function passadoDe(caps: Capacidade[]): Promise<Passado> {
  const [eventos, n] = await Promise.all([eventosEmOrdem(), nivelGuardado(), lingua.id === "ja" ? letrasJa.carregar() : undefined]);
  const estados = new Map(await Promise.all(caps.map(async (c) => [c.id, await estadosDosPassos(c.passos, eventos, c.nivel)] as const)));
  return { eventos, estados, nivel: n ? nivelDe(n) : undefined, ...(lingua.id === "ja" ? { le: letrasJa.le } : {}) };
}
/** Quanto as últimas lições levaram, em minutos: a do meio das cinco mais novas; nulo sem três medidas. */
export function minutosPorLicao(eventos: Evento[]): number | null {
  const ms = licoesDe(eventos).map((e) => Number(e.detalhe?.ms ?? 0)).filter((x) => x > 0).slice(-5).sort((a, b) => a - b);
  return ms.length < 3 ? null : Math.max(1, Math.round(ms[ms.length >> 1] / 60_000));
}

export interface LicaoDeAgora { capacidade: Capacidade; vez: number; /** o passo em que parou, se começou hoje */ passo: number; bloco?: Bloco; total: number; minutos: number | null; /** quantas lições já terminou hoje */ hoje: number; /** japonês: a lição ensina ou revê letras */ letras?: boolean }
export async function licaoDeAgora(h?: Passado): Promise<LicaoDeAgora | null> {
  const [caps, meia] = await Promise.all([capacidades(), licaoPelaMetade()]);
  const p = h ?? await passadoDe(caps), minutos = minutosPorLicao(p.eventos);
  const hoje = licoesDe(p.eventos).filter((e) => dia(e.em) === dia()).length;
  const c = (meia && caps.find((x) => x.id === meia.licao.capacidade)) || capacidadeDaVez(caps, p);
  if (!c) return null;
  if (meia && c.id === meia.licao.capacidade) return { capacidade: c, vez: meia.licao.vez, passo: meia.fila[meia.i].k + 1, bloco: passoDe(meia)?.bloco, total: meia.licao.passos.length, minutos, hoje, letras: meia.licao.passos.some((x) => x.tela === "letra") };
  return { capacidade: c, vez: licoesDe(p.eventos).filter((e) => e.item === c.id).length + 1, passo: 0, total: 0, minutos, hoje, letras: lingua.id === "ja" && letrasJa.faltam };
}
