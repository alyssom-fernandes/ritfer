// Ritfer: as letras do japonês na lição pronta e na leitura: quais a pessoa já sabe e quais vêm agora. Sem Svelte e
// sem DOM: prova em letras.teste.mjs.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { ItemEscrita } from "./conteudo";
import { paraHiragana } from "./texto";

/** o que a pessoa diz que já lê ao começar */
export type Le = "nada" | "hiragana" | "kana";
export interface VistoLetra { certas: number; ultimo: boolean; em?: number }

const PEQUENAS = /[ぁぃぅぇぉゃゅょ]/;
const daKatakana = (x: ItemEscrita) => x.grupo.startsWith("Katakana");
export const jaLe = (x: ItemEscrita, le: Le | null) => le === "kana" || (le === "hiragana" && !daKatakana(x));
/** duas certas, sendo certa a última: uma só pode ter sido sorte */
export const firme = (v?: VistoLetra) => !!v && v.ultimo && v.certas >= 2;

/** As letras que a pessoa lê sem ajuda. As combinadas (きゃ) valem nas duas escritas, e quem sabe uma delas sabe a
 *  letrinha: きゃ ensina o ゃ de りゃ. */
export function conhecidas(letras: readonly ItemEscrita[], vistos: ReadonlyMap<string, VistoLetra>, le: Le | null): Set<string> {
  const s = new Set<string>();
  for (const x of letras) {
    if (!jaLe(x, le) && !firme(vistos.get(x.id))) continue;
    if ([...x.sinal].length === 1) { s.add(x.sinal); if (x.sinal === "っ") s.add("ッ"); continue; }
    s.add(paraHiragana(x.sinal));
    for (const c of paraHiragana(x.sinal)) if (PEQUENAS.test(c)) s.add(c);
  }
  return s;
}
/** Alguma letra desta palavra a pessoa ainda não lê? */
export function faltaLer(kana: string, sabe: ReadonlySet<string>): boolean {
  const s = [...kana];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "ー") continue;
    const p = paraHiragana(s[i + 1] ?? "");
    if (PEQUENAS.test(p)) {
      if (!sabe.has(paraHiragana(s[i]) + p) && !(sabe.has(s[i]) && sabe.has(p))) return true;
      i++; continue;
    }
    if (!sabe.has(s[i])) return true;
  }
  return false;
}

export interface LetraDaVez { x: ItemEscrita; nova: boolean }
/** As letras de uma lição: até duas para rever (a que escapou, a que só saiu certa uma vez) e as novas, na ordem em que
 *  se aprendem. Primeiro o hiragana inteiro; depois, uma lição de katakana e uma de kanji, começando pelos kanji que
 *  aparecem no texto da lição. `antes`: quando começou o dia; o que se viu hoje não volta hoje. */
export function letrasDaVez(kana: readonly ItemEscrita[], kanji: readonly ItemEscrita[], visto: (x: ItemEscrita) => VistoLetra | undefined, o: { le: Le | null; antes: number; licoes: number; texto: string }): LetraDaVez[] {
  const rever = [...kana, ...kanji].map((x) => ({ x, v: visto(x) })).filter(({ v }) => v && !firme(v) && (v.em ?? 0) < o.antes)
    .sort((a, b) => Number(a.v!.ultimo) - Number(b.v!.ultimo) || a.v!.em! - b.v!.em!).slice(0, 2).map(({ x }) => ({ x, nova: false }));
  const faltam = kana.filter((x) => !visto(x) && !jaLe(x, o.le)), hira = faltam.filter((x) => !daKatakana(x)), kata = faltam.filter(daKatakana);
  const ideo = kanji.filter((x) => !visto(x)), noTexto = (x: ItemEscrita) => Number(o.texto.includes(x.sinal));
  const sorteados = [...ideo].sort((a, b) => noTexto(b) - noTexto(a));
  const novas = hira.length ? hira : kata.length && (!sorteados.length || o.licoes % 2 === 0) ? kata : sorteados;
  // o kanji pede mais: a letra, o sentido, a leitura e a frase
  const quantas = novas === sorteados ? 2 : rever.length ? 3 : 4;
  return [...rever, ...novas.slice(0, quantas).map((x) => ({ x, nova: true }))];
}
