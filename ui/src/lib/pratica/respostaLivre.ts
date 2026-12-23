// Ritfer: a resposta livre das situações. Vale quando traz uma das palavras esperadas e nenhuma das que dizem o
// contrário; o jeito de escrever não importa.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { IdLingua } from "../lingua/linguas";
import { paraHiragana } from "../lingua/texto";

// palavras que aparecem em quase qualquer resposta: sozinhas não mostram que a pessoa respondeu
const GENERICAS = new Set(["like", "how", "what", "people", "good", "work", "know", "want", "think"]);
/** a palavra-chave no começo de uma palavra ("how" não casa com "show"; "problem" casa com "problems"); a de várias
 *  palavras, em sequência. Sem acento dos dois lados: "que es" é a resposta de quem quis dizer "qué es" */
const soPalavras = (x: string) => ` ${x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;
/** o japonês não separa as palavras: compara tudo junto, com katakana e hiragana valendo o mesmo */
const soLetras = (x: string) => paraHiragana(x.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""));

export function valeLivre(escrito: string, livre: { aceita: string[]; recusa?: string[] }, lingua: IdLingua): boolean {
  const japones = lingua === "ja", t = japones ? soLetras(escrito) : soPalavras(escrito);
  const tem = (a: string) => t.includes(japones ? soLetras(a) : soPalavras(a).trimEnd());
  // "I don't want to move" tem a palavra-chave e diz o contrário
  if ((livre.recusa ?? []).some(tem)) return false;
  if ((japones ? t.length : escrito.trim().split(/\s+/).length) < 2) return false;
  const achadas = livre.aceita.filter(tem);
  return achadas.some((a) => !GENERICAS.has(a.toLowerCase())) || achadas.length >= 2;
}
