// Ritfer: o catálogo dos exercícios da prática (grupos, duração, requisitos) e a recomendação do
// momento, usados no Praticar e no Hoje (a sessão do dia). Os gerais valem para qualquer língua; os
// próprios de cada uma vêm do manifesto do pacote dela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { eventos, type Evento, type TipoPratica } from "./armazem";
import { lingua } from "../lingua/atual.svelte";
import type { IdLingua } from "../lingua/linguas";
import { instalado, type Manifesto } from "../lingua/pacotes";
import { GRUPOS_DO_FOCO, lerObjetivo } from "../objetivo";
import { doProprio, tipoDoProprio } from "./proprios";

/** min: duração típica de uma rodada; som: precisa ouvir; mic: usa o microfone (com alternativa);
 *  material: pede um arquivo da pessoa (vídeo, legenda, texto), e por isso nunca é recomendado */
export interface Cartao { ex: string; titulo: string; texto: string; tipos: TipoPratica[]; arg?: string; ia?: boolean; min: number; som?: boolean; mic?: boolean; material?: boolean }
export interface Grupo { titulo: string; dica: string; itens: Cartao[] }
const GERAIS: Grupo[] = [
  { titulo: "Ouvir", dica: "Entender a fala rápida", itens: [
    { ex: "ditado", titulo: "Ditado", texto: "Ouça a frase e escreva", tipos: ["ditado"], min: 5, som: true },
    { ex: "ordem", titulo: "Tocar o que ouviu", texto: "Monte a frase que você ouviu", tipos: ["ordem-ouvida"], min: 4, som: true },
    { ex: "reconstruir", titulo: "Reconstruir", texto: "Ouça, anote e reescreva o trecho", tipos: ["reconstruir"], min: 6, som: true },
    { ex: "radio", titulo: "Rádio", texto: "Uma história atrás da outra", tipos: ["radio"], min: 10, som: true },
  ] },
  { titulo: "Gramática e escrita", dica: "Onde o português puxa para o erro", itens: [
    { ex: "contrastes", titulo: "Contrastes para brasileiros", texto: "Onde a tradução literal engana", tipos: ["contraste"], min: 5 },
    { ex: "sistema", titulo: "Transformar e corrigir", texto: "Ache o erro, escolha a mais natural", tipos: ["sistema"], min: 5 },
    { ex: "escada", titulo: "Escada de produção", texto: "Escolher, montar, digitar", tipos: ["escada"], min: 5 },
    { ex: "reversa", titulo: "Do português de volta", texto: "Escreva na língua e compare", tipos: ["escada"], min: 5 },
    { ex: "escrita", titulo: "Escrever", texto: "Texto livre, com os erros marcados", tipos: ["escrita"], min: 10 },
  ] },
  { titulo: "Falar", dica: "Em voz alta, com o modelo ao lado", itens: [
    { ex: "dialogos", titulo: "Diálogos", texto: "Ouça, monte e faça um dos papéis", tipos: ["dialogo"], min: 8, som: true, mic: true },
    { ex: "roleplay", titulo: "Situações", texto: "Uma conversa que muda com o que você diz", tipos: ["roleplay"], min: 8, mic: true },
    { ex: "432", titulo: "Falar três vezes", texto: "O mesmo tema em 2:00, 1:30 e 1:00", tipos: ["fala"], min: 5, mic: true },
    { ex: "fala", titulo: "Falar sem modelo", texto: "Responda, descreva, reconte", tipos: ["fala"], min: 5, mic: true },
  ] },
  { titulo: "Ler", dica: "Textos com áudio e perguntas", itens: [
    { ex: "destaques", titulo: "Destaques que voltam", texto: "As que você destacou no leitor", tipos: [], min: 3 },
    { ex: "historias", titulo: "Histórias com perguntas", texto: "Leia ou ouça, e responda", tipos: ["historia"], min: 8 },
    { ex: "licao", titulo: "Lição do seu material", texto: "Cole um texto ou abra um arquivo", tipos: ["tema"], min: 15, material: true },
    { ex: "legendas", titulo: "Vídeo com legenda", texto: "Um vídeo seu, frase a frase", tipos: ["legenda"], min: 15, som: true, material: true },
  ] },
  { titulo: "Seu progresso", dica: "O que praticar agora", itens: [
    { ex: "candidatos", titulo: "Palavras guardadas", texto: "As que você guardou lendo ou ouvindo", tipos: [], min: 3 },
    { ex: "tema-rev", titulo: "Revisão por tema", texto: "Os seus cartões de uma situação", tipos: [], min: 5 },
    { ex: "pronuncia", titulo: "Perfil de pronúncia", texto: "Onde o português puxa a sua fala", tipos: [], min: 3 },
    { ex: "erros", titulo: "Banco de erros", texto: "Os que mais se repetem", tipos: [], min: 5 },
    { ex: "nivelamento", titulo: "Nivelamento", texto: "Ouvir e gramática", tipos: ["nivel"], min: 10 },
    { ex: "ia", titulo: "Conversar com a IA", texto: "Conversa livre e perguntas", tipos: [], min: 10, ia: true },
  ] },
];


/** Em que grupo cada exercício próprio entra: os de ouvido, em Ouvir; os de fluência, em Falar; o resto é gramática. */
const grupoDo = (x: Manifesto["exercicios"][number]): string =>
  ["pares", "ditado", "lacunas"].includes(x.motor) ? "Ouvir" : x.motor === "tocar" || x.frente === "fluencia" ? "Falar" : "Gramática e escrita";
const cartaoDo = (x: Manifesto["exercicios"][number]): Cartao => ({
  ex: x.ex, titulo: x.titulo, texto: x.exemplo || x.como, tipos: [x.ex === "fracas" ? "ditado" : tipoDoProprio(x.ex)], min: x.motor === "ditado" ? 5 : 4,
  som: ["pares", "ditado", "lacunas", "tocar"].includes(x.motor),
});
/** O corretor de texto livre (Harper) só conhece o inglês. */
const SO_INGLES = new Set(["escrita"]);

/** Os exercícios da língua: os gerais e, no meio deles, os que só ela tem. */
export function montarGrupos(proprios: Manifesto["exercicios"], l: IdLingua = lingua.id): Grupo[] {
  return GERAIS.map((g) => {
    const itens = g.itens.filter((c) => l === "en" || !SO_INGLES.has(c.ex)), meus = proprios.filter((x) => grupoDo(x) === g.titulo).map(cartaoDo);
    // os próprios entram depois do segundo: o que é só daquela língua não fica no fim da lista
    return { ...g, itens: [...itens.slice(0, 2), ...meus, ...itens.slice(2)] };
  });
}
export const gruposDaLingua = async (l: IdLingua = lingua.id): Promise<Grupo[]> => montarGrupos((await instalado(l).catch(() => null))?.exercicios ?? [], l);

export type Filtro = "semSom" | "semMic" | "curto";
export const passa = (c: Cartao, filtros: Set<Filtro>) =>
  !(filtros.has("semSom") && c.som) && !(filtros.has("semMic") && c.mic) && !(filtros.has("curto") && c.min > 5);

export const CHAVE_FILTROS = "ritfer:praticar-filtros";
export function lerFiltros(): Set<Filtro> {
  try { return new Set(JSON.parse(localStorage.getItem(CHAVE_FILTROS) ?? "[]") as Filtro[]); } catch { return new Set(); }
}

/** O exercício de que um registro veio. Alguns gravam no mesmo tipo (Palavras fracas no do Ditado, Do
 *  português de volta no da Escada, 4/3/2 e a conversa com a IA no de Falar): contar pelo tipo dava a um
 *  exercício nunca feito o placar do outro. */
export function exercicioDe(e: Pick<Evento, "tipo" | "item" | "detalhe">): string | null {
  const meu = doProprio(e);
  if (meu) return meu;
  if (e.tipo === "escada") return e.item.startsWith("reversa:") ? "reversa" : "escada";
  if (e.tipo === "fala") return e.item.startsWith("432:") ? "432" : e.detalhe?.modo === "ia" ? "ia" : "fala";
  return DO_TIPO.get(e.tipo) ?? null;
}
const DO_TIPO = new Map<TipoPratica, string>(GERAIS.flatMap((g) => g.itens).flatMap((c) => c.tipos.map((t) => [t, c.ex] as [TipoPratica, string])));

/** O que já se fez em cada exercício. `certos` e `feitos`: os últimos 14 dias; `ultima`: quando foi a
 *  última vez, em qualquer data. Quem não está no mapa nunca foi feito. */
export interface Feito { certos: number; feitos: number; ultima: number }
export function resumir(lista: Evento[], agora = Date.now()): Map<string, Feito> {
  const m = new Map<string, Feito>();
  for (const e of lista) {
    const ex = exercicioDe(e);
    if (!ex) continue;
    const f = m.get(ex) ?? { certos: 0, feitos: 0, ultima: 0 };
    if (e.em > agora - 14 * 86_400_000) { f.feitos++; if (e.ok) f.certos++; }
    f.ultima = Math.max(f.ultima, e.em);
    m.set(ex, f);
  }
  return m;
}
export const resumoPorExercicio = async () => resumir(await eventos());
/** falar em voz alta não tem acerto medido: só conta quantas vezes */
const SEM_NOTA = new Set(["432", "fala", "ia"]);
const dias = (desde: number, agora: number) => Math.max(1, Math.round((agora - desde) / 86_400_000));
export function placar(ex: string, f: Feito | undefined): string {
  if (!f?.feitos) return "";
  if (SEM_NOTA.has(ex)) return `${f.feitos} ${f.feitos === 1 ? "vez" : "vezes"} em 14 dias`;
  return `${f.certos} de ${f.feitos} ${f.feitos === 1 ? "certo" : "certos"} em 14 dias`;
}

/** Recomendado agora: o exercício com acerto mais baixo (abaixo de 70 % em 14 dias, com 3 ou mais
 *  itens); sem nenhum assim, um que não foi feito nas duas semanas (muda a cada dia); senão, o
 *  menos feito. Quem nunca praticou nada começa por uma história curta. Sempre com o motivo, que só
 *  diz o que está registrado, e respeitando os filtros. */
export function recomendar(grupos: Grupo[], resumo: Map<string, Feito>, filtros: Set<Filtro>, semIa: boolean, agora = Date.now()): { c: Cartao; motivo: string } | null {
  // o foco do objetivo (Ajustes): entre os que nunca ou menos foram feitos, os do foco vêm primeiro
  const foco = new Set(GRUPOS_DO_FOCO[lerObjetivo()?.foco ?? "tudo"]);
  const doFoco = new Set(grupos.filter((g) => foco.has(g.titulo)).flatMap((g) => g.itens.map((c) => c.ex)));
  const preferir = <T extends { c: Cartao }>(l: T[]) => (doFoco.size && l.some((m) => doFoco.has(m.c.ex)) ? l.filter((m) => doFoco.has(m.c.ex)) : l);
  // fora: os que pedem material próprio (no iPhone quase nunca há um vídeo com legenda à mão)
  const todos = grupos.flatMap((g) => g.itens).filter((c) => c.tipos.length && !c.material && passa(c, filtros) && !(c.ia && semIa));
  if (!todos.length) return null;
  const historia = !resumo.size && todos.find((c) => c.ex === "historias");
  if (historia) return { c: historia, motivo: "Um bom primeiro exercício" };
  const medidas = todos.map((c) => {
    const f = resumo.get(c.ex);
    return { c, certos: f?.certos ?? 0, feitos: f?.feitos ?? 0, ultima: f?.ultima ?? 0, taxa: f?.feitos && !SEM_NOTA.has(c.ex) ? f.certos / f.feitos : 1 };
  });
  const fracos = medidas.filter((m) => m.feitos >= 3 && m.taxa < 0.7).sort((a, b) => a.taxa - b.taxa);
  if (fracos.length) return { c: fracos[0].c, motivo: `Você acertou ${fracos[0].certos} de ${fracos[0].feitos}` };
  // e, entre os nunca feitos, os que cabem nos minutos do objetivo
  const minutos = lerObjetivo()?.minutos ?? 0;
  const cabem = <T extends { c: Cartao }>(l: T[]) => (minutos && l.some((m) => m.c.min <= minutos) ? l.filter((m) => m.c.min <= minutos) : l);
  const nunca = preferir(cabem(medidas.filter((m) => !m.feitos)));
  if (nunca.length) {
    const x = nunca[Math.floor(agora / 86_400_000) % nunca.length];
    return { c: x.c, motivo: x.ultima ? `Sem fazer há ${dias(x.ultima, agora)} dias` : "Você ainda não fez" };
  }
  const menos = [...preferir(medidas)].sort((a, b) => a.feitos - b.feitos)[0];
  return { c: menos.c, motivo: "O que você menos praticou nos últimos 14 dias" };
}

/** A recomendação lida do armazém (para o Hoje). */
export async function recomendacaoAgora(semIa: boolean) {
  const [g, r] = await Promise.all([gruposDaLingua(), resumoPorExercicio()]);
  return recomendar(g, r, lerFiltros(), semIa);
}
