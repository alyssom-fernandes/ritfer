// Ritfer: as línguas que o app conhece, e o que ele precisa saber de cada uma antes de ter o pacote dela.
// O conteúdo (textos, exercícios, dicionário, áudio) vem do pacote: ver docs/pacote-de-lingua.md.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export type IdLingua = "en" | "es" | "fr" | "de" | "ja";

export interface FichaLingua {
  id: IdLingua;
  /** em português, minúsculo: "espanhol" */
  nome: string;
  /** como ela se chama nela mesma */
  propria: string;
  /** o `lang` do HTML e da voz */
  tag: string;
  /** vozes do sistema, da preferida para a que serve */
  vozes: string[];
  /** a região do reconhecimento de fala */
  ouvir: string;
  escrita: "latina" | "japonesa";
  /** letras que o teclado brasileiro não dá com uma tecla só */
  teclas: string[];
}

export const LINGUAS: Record<IdLingua, FichaLingua> = {
  en: { id: "en", nome: "inglês", propria: "English", tag: "en-US", vozes: ["en-US", "en-GB", "en-AU", "en-CA", "en"], ouvir: "en-US", escrita: "latina", teclas: [] },
  es: { id: "es", nome: "espanhol", propria: "Español", tag: "es-419", vozes: ["es-MX", "es-US", "es-419", "es-CO", "es-AR", "es-CL", "es-ES", "es"], ouvir: "es-MX", escrita: "latina", teclas: ["ñ", "¿", "¡", "á", "é", "í", "ó", "ú", "ü"] },
  fr: { id: "fr", nome: "francês", propria: "Français", tag: "fr-FR", vozes: ["fr-FR", "fr-CA", "fr-BE", "fr"], ouvir: "fr-FR", escrita: "latina", teclas: ["é", "è", "ê", "ë", "à", "â", "ç", "î", "ï", "ô", "û", "ù", "œ"] },
  de: { id: "de", nome: "alemão", propria: "Deutsch", tag: "de-DE", vozes: ["de-DE", "de-AT", "de-CH", "de"], ouvir: "de-DE", escrita: "latina", teclas: ["ä", "ö", "ü", "ß"] },
  ja: { id: "ja", nome: "japonês", propria: "日本語", tag: "ja-JP", vozes: ["ja-JP", "ja"], ouvir: "ja-JP", escrita: "japonesa", teclas: [] },
};
export const ehLingua = (x: unknown): x is IdLingua => typeof x === "string" && x in LINGUAS;

/** Que língua é esta marca (es_MX, pt-BR, ja): nula quando não é uma das nossas. */
export const linguaDaMarca = (marca: string | null | undefined): IdLingua | null => {
  const l = (marca ?? "").toLowerCase().split(/[-_]/)[0];
  return ehLingua(l) ? l : null;
};
