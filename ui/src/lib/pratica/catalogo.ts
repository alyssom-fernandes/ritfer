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
  { titulo: "Ouvir", dica: "Entender a fala ligada do inglês: escrever o que ouviu, separar as palavras e distinguir sons parecidos, com várias vozes.", itens: [
    { ex: "ditado", titulo: "Ditado", texto: "Ouça e escreva. Mostra o que foi erro de escuta e o que foi de grafia.", tipos: ["ditado"], min: 5, som: true },
    { ex: "ordem", titulo: "Tocar o que ouviu", texto: "Monte a frase na ordem em que ouviu. O degrau antes do ditado.", tipos: ["ordem-ouvida"], min: 4, som: true },
    { ex: "fracas", titulo: "Palavras fracas", texto: "A frase escrita, faltando só as palavrinhas que a fala engole (a, to, have). Ouça e preencha.", tipos: ["ditado"], min: 4, som: true },
    { ex: "conectada", titulo: "Fala conectada", texto: "gonna, wanna, would've: a fala rápida de verdade.", tipos: ["conectada"], min: 5, som: true },
    { ex: "pares", titulo: "Sons parecidos", texto: "ship × sheep, think × sink, com seis vozes diferentes.", tipos: ["pares"], min: 4, som: true },
    { ex: "reconstruir", titulo: "Reconstruir", texto: "Ouça um trecho duas vezes, anote e reescreva. Mostra o que a fala rápida engoliu.", tipos: ["reconstruir"], min: 6, som: true },
    { ex: "radio", titulo: "Rádio", texto: "Histórias ouvidas uma atrás da outra, com perguntas no fim.", tipos: ["radio"], min: 10, som: true },
  ] },
  { titulo: "Gramática e escrita", dica: "Os pontos em que o português puxa para o erro, com a regra depois da tentativa, e a escrita livre revisada.", itens: [
    { ex: "contrastes", titulo: "Contrastes para brasileiros", texto: "since × for, did × have done, depend on. Com o porquê de cada erro.", tipos: ["contraste"], min: 5 },
    { ex: "sistema", titulo: "Transformar e corrigir", texto: "Passe para o negativo, ache o erro, escolha a frase mais natural.", tipos: ["sistema"], min: 5 },
    { ex: "escada", titulo: "Escada de produção", texto: "Do português ao inglês em três degraus: escolher, montar, digitar.", tipos: ["escada"], min: 5 },
    { ex: "reversa", titulo: "Do português de volta", texto: "A frase em português; escreva em inglês e compare com a original.", tipos: ["escada"], min: 5 },
    { ex: "escrita", titulo: "Escrever", texto: "Escreva livremente; as marcas mostram os erros típicos de brasileiros.", tipos: ["escrita"], min: 10 },
  ] },
  { titulo: "Falar", dica: "Falar em voz alta, gravar e comparar. Sem nota automática da pronúncia: você ouve a sua voz ao lado do modelo.", itens: [
    { ex: "dialogos", titulo: "Diálogos", texto: "Ouça, monte a conversa na ordem e depois faça um dos papéis.", tipos: ["dialogo"], min: 8, som: true, mic: true },
    { ex: "roleplay", titulo: "Situações", texto: "Café, hotel, atraso, entrevista: você escolhe o que dizer.", tipos: ["roleplay"], min: 8, mic: true },
    { ex: "432", titulo: "4/3/2", texto: "O mesmo tema três vezes, com cada vez menos tempo. Treino de fluência.", tipos: ["fala"], min: 5, mic: true },
    { ex: "fala", titulo: "Falar sem modelo", texto: "Responda a uma pergunta, descreva uma foto sua, reconte uma história.", tipos: ["fala"], min: 5, mic: true },
    { ex: "acento", titulo: "Acento dos cognatos", texto: "COMfortable, deVELop: palavras parecidas com o português que levam o acento em outra sílaba.", tipos: ["acento"], min: 4, som: true },
  ] },
  { titulo: "Ler", dica: "Textos com áudio frase a frase e perguntas geradas do próprio texto.", itens: [
    { ex: "destaques", titulo: "Destaques que voltam", texto: "As frases que você destacou no leitor voltam espaçadas, com uma palavra escondida.", tipos: [], min: 3 },
    { ex: "historias", titulo: "Histórias com perguntas", texto: "Leia (ou ouça) e responda: lacunas, ordem das frases, o que está no texto.", tipos: ["historia"], min: 8 },
    { ex: "licao", titulo: "Lição do seu material", texto: "Cole um texto ou abra .txt, .srt ou EPUB: palavras novas e perguntas.", tipos: ["tema"], min: 15, material: true },
    { ex: "legendas", titulo: "Vídeo com legenda", texto: "Abra um vídeo seu e a legenda: frase a frase, repetir e guardar palavras.", tipos: ["legenda"], min: 15, som: true, material: true },
  ] },
  { titulo: "Seu progresso", dica: "Ferramentas para decidir o que praticar.", itens: [
    { ex: "candidatos", titulo: "Palavras guardadas", texto: "As palavras que você guardou lendo ou ouvindo, com a frase de onde vieram.", tipos: [], min: 3 },
    { ex: "tema-rev", titulo: "Revisão por tema", texto: "Os seus cartões de uma situação (casa, trabalho, viagem), sem contar como revisão.", tipos: [], min: 5 },
    { ex: "pronuncia", titulo: "Perfil de pronúncia", texto: "Os oito pontos em que o português mais puxa a pronúncia, com o seu acerto em cada um e o caminho perceber → produzir.", tipos: [], min: 3 },
    { ex: "erros", titulo: "Banco de erros", texto: "Os erros que se repetem, com exemplos. Reparar traz frases novas do mesmo ponto.", tipos: [], min: 5 },
    { ex: "nivelamento", titulo: "Nivelamento", texto: "Um teste curto por habilidade: ouvir, ler, gramática.", tipos: ["nivel"], min: 10 },
    { ex: "ia", titulo: "Conversar com a IA", texto: "Diálogo livre, perguntas sobre uma frase, reescrever um texto seu.", tipos: [], min: 10, ia: true },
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
