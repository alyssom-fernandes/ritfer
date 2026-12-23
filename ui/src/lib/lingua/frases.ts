// Ritfer: as frases de exemplo de uma língua (Tatoeba), achadas pela palavra.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O inglês tem 202 mil frases. Cortar todas em palavras para achar as de uma só travava a tela por
// segundos, e virar cada linha num objeto custava meio segundo e o dobro da memória. O arquivo fica
// como veio, em texto: a palavra se procura nele de uma vez, e só as linhas achadas viram frases.

import type { IdLingua } from "./linguas";

export interface Exemplo { t: string; pt: string; id: string; autor: string; ptId: string; ptAutor: string; nativo: boolean }

const cru = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’‘]/g, "['’‘]");
const LETRA = /[\p{L}\p{M}]/u;
const lida = (linha: string): Exemplo => {
  const [t, pt, id, autor, ptId, ptAutor, nativo] = linha.split("\t");
  return { t, pt, id, autor, ptId, ptAutor, nativo: nativo === "1" };
};

export class Frases {
  private l: IdLingua;
  /** uma frase por linha, com o nome das colunas na primeira */
  private tsv: string;
  constructor(l: IdLingua, tsv: string) { this.l = l; this.tsv = tsv; }

  /** Todas, já lidas: só para as línguas de poucas frases (o japonês). */
  todas(): Exemplo[] {
    return this.tsv.split("\n").slice(1).filter(Boolean).map(lida);
  }

  /** As frases em que alguma das grafias aparece como palavra inteira, em qualquer caixa e na ordem do
   *  pacote. É a peneira grossa: quem precisa do lema certo confere a frase cortada em palavras.
   *  `serve` escolhe, e `quantas` para a procura. */
  com(grafias: string[], serve: (f: Exemplo) => boolean = () => true, quantas = Infinity): Exemplo[] {
    const s = this.tsv, out: Exemplo[] = [], solta = this.l !== "ja";
    // "do" também está em "don't"; no japonês as palavras não têm espaço em volta
    const fim = solta ? `${this.l === "en" ? "(?:n['’‘]t)?" : ""}(?![\\p{L}\\p{M}])` : "";
    const re = new RegExp(`(?:${grafias.map(cru).join("|")})${fim}`, "giu");
    re.lastIndex = s.indexOf("\n") + 1;
    for (let m; out.length < quantas && (m = re.exec(s)); ) {
      const ini = s.lastIndexOf("\n", m.index) + 1, tab = s.indexOf("\t", ini);
      const proxima = s.indexOf("\n", tab) + 1 || s.length;
      // achou na tradução ou no nome do autor: a frase desta linha não tem a palavra
      if (m.index >= tab) { re.lastIndex = proxima; continue; }
      if (solta && m.index > ini && LETRA.test(s[m.index - 1])) { re.lastIndex = m.index + 1; continue; }
      const f = lida(s.slice(ini, proxima).trimEnd());
      if (serve(f)) out.push(f);
      re.lastIndex = proxima;
    }
    return out;
  }
}
