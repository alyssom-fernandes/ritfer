// Ritfer: o apoio da língua que está na tela, para mostrar um texto dela. Nas que separam as palavras com
// espaço ele já vem pronto; no japonês (cortes e leitura dos kanji), assim que o pacote abre.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { lingua } from "./atual.svelte";
import { apoio, tokensDe, type ApoioLingua } from "./conteudo";
import { LINGUAS, type IdLingua } from "./linguas";

const simples = Object.fromEntries((Object.keys(LINGUAS) as IdLingua[]).map((l) => [l, { l, cortes: null, leituraDe: () => undefined }])) as unknown as Record<IdLingua, ApoioLingua>;
let ja = $state.raw<ApoioLingua | null>(null), pedido = false;
export function apoioDaTela(): ApoioLingua {
  if (lingua.id !== "ja") return simples[lingua.id];
  if (!ja && !pedido) { pedido = true; void apoio("ja").then((x) => (ja = x)).catch(() => (pedido = false)); }
  return ja ?? simples.ja;
}

/** A frase em palavras soltas, para montar: sem pontuação, com a caixa que tinham na frase. */
export function blocosDe(t: string): string[] {
  if (lingua.id === "ja") return tokensDe(apoioDaTela(), t).filter((k) => k.palavra).map((k) => k.t);
  return t.replace(/[.,!?;:"“”„«»¿¡…()]|(?<=\s)[—–-](?=\s)/g, " ").split(/\s+/).filter(Boolean);
}
export const juntarBlocos = (ws: string[]): string => ws.join(lingua.id === "ja" ? "" : " ");
