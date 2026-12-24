// Ritfer: o apoio de leitura de um item: os cortes que ele traz por cima dos do pacote.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { ApoioLingua, ItemEscrita, ModosJapones } from "../conteudo";
import { fraseDe, type Item } from "./rodada";

/** `aberta`: antes da resposta, some a leitura das palavras que o item quer ver lidas (furigana que some aos poucos). */
export function apoioDoItem(ap: ApoioLingua, x: Item | ItemEscrita, aberta: boolean): ApoioLingua {
  const { cortes, semLeitura = [] } = x as ModosJapones, seus = { ...cortes };
  if (x.motor === "escrita") for (const w of [x.palavra, x.outra]) if (w?.corte) seus[w.t] = w.corte;
  const f = x.motor === "escrita" ? x.palavra.t : fraseDe(x), corte = seus[f] ?? ap.cortes?.[f];
  if (aberta && corte && semLeitura.length) seus[f] = corte.split("|").map((k) => (semLeitura.includes(k.replace(/\[[^\]]*\]|>.*$/g, "")) ? k.replace(/\[[^\]]*\]/g, "") : k)).join("|");
  return Object.keys(seus).length ? { ...ap, cortes: { ...ap.cortes, ...seus } } : ap;
}
