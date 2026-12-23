// Ritfer: um lado do cartão em trechos para ouvir, cada um na voz do idioma dele. Lido de uma vez, a
// voz em português dizia a fonética ("barra tch barra") e a definição em inglês.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Trecho { texto: string; lang: "en-US" | "pt-BR" }

const FONETICA = /(^|\s)(\/[^/\s][^/]{0,40}\/|\[[^\]]*[ɪəʊɛæɑɔʌθðʃʒŋˈˌː][^\]]*\])(?=\s|$|[.,;])/g;

/** `ingles(texto)` diz se um trecho está em inglês; `texto(html)` tira o HTML. */
export function trechos(html: string, texto: (html: string) => string, ingles: (t: string) => boolean): Trecho[] {
  const linhas = html.split(/<br\s*\/?>|<hr\b[^>]*>|<\/(?:div|p|li|h\d)>/i).flatMap((l) => {
    const t = texto(l).replace(FONETICA, " ").replace(/\s+/g, " ").trim();
    // "(definition in English) tradução": os dois lados do parêntese são trechos à parte
    if (!t.startsWith("(")) return [{ t, def: false }];
    let i = 1, fundo = 1;
    for (; i < t.length && fundo; i++) { if (t[i] === "(") fundo++; else if (t[i] === ")") fundo--; }
    return fundo ? [{ t, def: false }] : [{ t: t.slice(1, i - 1).trim(), def: true }, { t: t.slice(i).trim(), def: false }];
  }).filter((l) => /[\p{L}\d]/u.test(l.t));
  const r = linhas.map((l, k) => {
    // o que vem logo depois da definição em inglês é a tradução, mesmo quando a palavra existe nas duas línguas
    const antes = linhas[k - 1];
    return { ...l, en: ingles(l.t) && !(antes?.def && ingles(antes.t)) };
  });
  // com a tradução ali, a definição em inglês não precisa ser lida
  const uteis = r.some((l) => !l.en) ? r.filter((l) => !(l.def && l.en)) : r;
  return uteis.map((l) => ({ texto: l.t, lang: l.en ? "en-US" : "pt-BR" }));
}
