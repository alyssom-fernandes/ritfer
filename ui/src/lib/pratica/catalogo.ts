// Ritfer: o catálogo dos exercícios da prática (grupos, duração, requisitos) e a recomendação do
// momento, usados no Praticar e no Hoje (a sessão do dia).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { resumoPorTipo, type TipoPratica } from "./armazem";
import { GRUPOS_DO_FOCO, lerObjetivo } from "../objetivo";

/** min: duração típica de uma rodada; som: precisa ouvir; mic: usa o microfone (com alternativa);
 *  material: pede um arquivo da pessoa (vídeo, legenda, texto), e por isso nunca é recomendado */
export interface Cartao { ex: string; titulo: string; texto: string; tipos: TipoPratica[]; arg?: string; ia?: boolean; min: number; som?: boolean; mic?: boolean; material?: boolean }
export const GRUPOS: { titulo: string; dica: string; itens: Cartao[] }[] = [
  { titulo: "Ouvir", dica: "Entender a fala rápida", itens: [
    { ex: "ditado", titulo: "Ditado", texto: "Ouça a frase e escreva", tipos: ["ditado"], min: 5, som: true },
    { ex: "ordem", titulo: "Tocar o que ouviu", texto: "Monte a frase que você ouviu", tipos: ["ordem-ouvida"], min: 4, som: true },
    { ex: "fracas", titulo: "Palavras fracas", texto: "As palavrinhas que a fala engole", tipos: ["ditado"], min: 4, som: true },
    { ex: "conectada", titulo: "Fala conectada", texto: "gonna, wanna, would've", tipos: ["conectada"], min: 5, som: true },
    { ex: "pares", titulo: "Sons parecidos", texto: "ship × sheep, think × sink", tipos: ["pares"], min: 4, som: true },
    { ex: "reconstruir", titulo: "Reconstruir", texto: "Ouça, anote e reescreva o trecho", tipos: ["reconstruir"], min: 6, som: true },
    { ex: "radio", titulo: "Rádio", texto: "Uma história atrás da outra", tipos: ["radio"], min: 10, som: true },
  ] },
  { titulo: "Gramática e escrita", dica: "Onde o português puxa para o erro", itens: [
    { ex: "contrastes", titulo: "Contrastes para brasileiros", texto: "since × for, did × have done", tipos: ["contraste"], min: 5 },
    { ex: "sistema", titulo: "Transformar e corrigir", texto: "Ache o erro, escolha a mais natural", tipos: ["sistema"], min: 5 },
    { ex: "escada", titulo: "Escada de produção", texto: "Escolher, montar, digitar", tipos: ["escada"], min: 5 },
    { ex: "reversa", titulo: "Do português de volta", texto: "Escreva em inglês e compare", tipos: ["escada"], min: 5 },
    { ex: "escrita", titulo: "Escrever", texto: "Texto livre, com os erros marcados", tipos: ["escrita"], min: 10 },
  ] },
  { titulo: "Falar", dica: "Em voz alta, com o modelo ao lado", itens: [
    { ex: "dialogos", titulo: "Diálogos", texto: "Ouça, monte e faça um dos papéis", tipos: ["dialogo"], min: 8, som: true, mic: true },
    { ex: "roleplay", titulo: "Situações", texto: "Café, hotel, atraso, entrevista", tipos: ["roleplay"], min: 8, mic: true },
    { ex: "432", titulo: "4/3/2", texto: "O mesmo tema, cada vez mais rápido", tipos: ["fala"], min: 5, mic: true },
    { ex: "fala", titulo: "Falar sem modelo", texto: "Responda, descreva, reconte", tipos: ["fala"], min: 5, mic: true },
    { ex: "acento", titulo: "Acento dos cognatos", texto: "COMfortable, deVELop", tipos: ["acento"], min: 4, som: true },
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


export type Filtro = "semSom" | "semMic" | "curto";
export const passa = (c: Cartao, filtros: Set<Filtro>) =>
  !(filtros.has("semSom") && c.som) && !(filtros.has("semMic") && c.mic) && !(filtros.has("curto") && c.min > 5);

export const CHAVE_FILTROS = "ritfer:praticar-filtros";
export function lerFiltros(): Set<Filtro> {
  try { return new Set(JSON.parse(localStorage.getItem(CHAVE_FILTROS) ?? "[]") as Filtro[]); } catch { return new Set(); }
}

/** Recomendado agora: o exercício com acerto mais baixo (abaixo de 70 % em 14 dias, com 3 ou mais
 *  itens); sem nenhum assim, um que não foi feito nas duas semanas (muda a cada dia); senão, o
 *  menos feito. Sempre com o motivo, e respeitando os filtros. */
export function recomendar(resumo: Map<TipoPratica, { recente: [number, number] }>, filtros: Set<Filtro>, semIa: boolean): { c: Cartao; motivo: string } | null {
  // o foco do objetivo (Ajustes): entre os que nunca ou menos foram feitos, os do foco vêm primeiro
  const foco = new Set(GRUPOS_DO_FOCO[lerObjetivo()?.foco ?? "tudo"]);
  const doFoco = new Set(GRUPOS.filter((g) => foco.has(g.titulo)).flatMap((g) => g.itens.map((c) => c.ex)));
  const preferir = <T extends { c: Cartao }>(l: T[]) => (doFoco.size && l.some((m) => doFoco.has(m.c.ex)) ? l.filter((m) => doFoco.has(m.c.ex)) : l);
  // fora: os que pedem material próprio (no iPhone quase nunca há um vídeo com legenda à mão)
  const todos = GRUPOS.flatMap((g) => g.itens).filter((c) => c.tipos.length && !c.material && passa(c, filtros) && !(c.ia && semIa));
  if (!todos.length) return null;
  const medidas = todos.map((c) => {
    let feitos = 0, certos = 0;
    for (const t of c.tipos) { const r = resumo.get(t); if (r) { feitos += r.recente[1]; certos += r.recente[0]; } }
    return { c, feitos, taxa: feitos ? certos / feitos : 1 };
  });
  const fracos = medidas.filter((m) => m.feitos >= 3 && m.taxa < 0.7).sort((a, b) => a.taxa - b.taxa);
  if (fracos.length) return { c: fracos[0].c, motivo: `Acerto de ${Math.round(fracos[0].taxa * 100)} % nas últimas duas semanas: é onde a prática rende mais.` };
  // e, entre os nunca feitos, os que cabem nos minutos do objetivo
  const minutos = lerObjetivo()?.minutos ?? 0;
  const cabem = <T extends { c: Cartao }>(l: T[]) => (minutos && l.some((m) => m.c.min <= minutos) ? l.filter((m) => m.c.min <= minutos) : l);
  const nunca = preferir(cabem(medidas.filter((m) => !m.feitos)));
  if (nunca.length) {
    const dia = Math.floor(Date.now() / 86_400_000);
    return { c: nunca[dia % nunca.length].c, motivo: "Você não fez este nas últimas duas semanas: variar a habilidade ajuda a fixar." };
  }
  const menos = [...preferir(medidas)].sort((a, b) => a.feitos - b.feitos)[0];
  return { c: menos.c, motivo: `O que você menos praticou nas duas semanas (${menos.feitos} ${menos.feitos === 1 ? "item" : "itens"}).` };
}

/** A recomendação lida do armazém (para o Hoje). */
export async function recomendacaoAgora(semIa: boolean) {
  return recomendar(await resumoPorTipo(), lerFiltros(), semIa);
}
