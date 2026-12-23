// Ritfer: o texto de um cartão sem o HTML, para uma linha de lista ou para o leitor de tela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { semFormulas } from "./formulas";

function limpo(html: string): string {
  const doc = new DOMParser().parseFromString(semFormulas(html), "text/html");
  doc.querySelectorAll("style, script, .ritfer-q").forEach((e) => e.remove());
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}
/** A pergunta em uma linha, sem a marca do campo de digitar nem a do som. */
export const textoDaPergunta = (html: string): string => limpo(html.replace(/\[\[type:[^\]]*\]\]|\[sound:[^\]]*\]/g, "")).slice(0, 200);
/** O texto da resposta (depois da linha), para o leitor de tela. */
export function textoDaResposta(html: string): string {
  const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i), t = limpo(i >= 0 ? html.slice(i) : html);
  return t.length > 400 ? `${t.slice(0, 400)}…` : t;
}
