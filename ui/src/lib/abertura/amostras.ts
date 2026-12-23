// Ritfer: o cartão que a primeira abertura mostra para cada escolha. O mesmo desenho do estudo: a pergunta de um lado, a
// resposta do outro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { IdLingua } from "../lingua/linguas";
import type { Pronto } from "../prontos/prontos";

export interface Amostra { frente: string; verso: string; tag?: string; /** o desenho que é a pergunta */ capa?: string }
export const DE_LINGUA: Record<IdLingua, Amostra> = {
  en: { frente: "How long have you been here?", verso: "Há quanto tempo você está aqui?", tag: "en" },
  es: { frente: "¿Qué tal estuvo el viaje?", verso: "Como foi a viagem?", tag: "es" },
  fr: { frente: "On se voit demain ?", verso: "A gente se vê amanhã?", tag: "fr" },
  de: { frente: "Wie spät ist es?", verso: "Que horas são?", tag: "de" },
  ja: { frente: "これは何ですか。", verso: "O que é isto?", tag: "ja" },
};
export const GERAL: Amostra = { frente: "Qual é a capital da Austrália?", verso: "Camberra" };
export const DO_ANKI: Amostra = { frente: "Seus cartões do Anki", verso: "Tudo continua de onde parou." };
/** a matéria pronta mostra um cartão dela; quando a resposta não se lê em texto (fórmula, prancha), diz o que há dentro */
export const daPronta = (p: Pronto): Amostra => ({ frente: p.amostra.frente, verso: p.amostra.verso && !p.amostra.verso.includes("\\(") ? p.amostra.verso : p.resumo, capa: p.capa });
/** a matéria que a pessoa escreveu ainda não tem cartão: o dela é o primeiro */
export const daMateria = (nome: string): Amostra => (nome ? { frente: nome, verso: "O primeiro cartão é seu." } : GERAL);
