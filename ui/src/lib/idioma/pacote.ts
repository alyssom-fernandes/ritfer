// Ritfer: os dados da língua que está na tela (textos, dicionário, formas, frequência e frases), lidos do
// pacote dela (lib/lingua). Quem quer outra língua diz qual no último parâmetro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { lingua } from "../lingua/atual.svelte";
import * as C from "../lingua/conteudo";
import type { IdLingua } from "../lingua/linguas";
import { palavras as cortar } from "../lingua/texto";

export type { Sentido, Texto, Verbete } from "../lingua/conteudo";
export type { Exemplo as Frase } from "../lingua/frases";
/** Palavras em ordem de frequência; o posto começa em 1. */
export const frequencia = (l: IdLingua = lingua.id) => C.posicoes(l);
export const formas = (l: IdLingua = lingua.id) => C.formas(l);
export const dicionario = (l: IdLingua = lingua.id) => C.dicionario(l);
/** os próprios e os de fonte livre */
export const textos = (l: IdLingua = lingua.id) => C.leituras(l);
export const frases = (l: IdLingua = lingua.id) => C.frases(l);
/** As palavras de um texto, em minúsculas (contrações e hífens juntos). */
export const palavras = (texto: string, l: IdLingua = lingua.id) => cortar(l, texto);
