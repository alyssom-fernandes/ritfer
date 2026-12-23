// Ritfer: produção guiada (do português para a língua, com lacuna no verbo).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O cartão usa o tipo "Basic (type in the answer)" do Anki: a frente tem a frase em
// português, a frase na língua com a lacuna e o infinitivo como dica; o verso é a forma
// esperada. As respostas aceitas ficam num comentário HTML da frente
// (<!--aceitas: learned|learnt-->), invisível no Anki, que o Ritfer lê para aceitar
// variantes e explicar o quase-acerto ("builded" -> o passado de build é built).

import { lingua } from "../lingua/atual.svelte";
import type { IdLingua } from "../lingua/linguas";
import { semSinais } from "../lingua/texto";
import { lema } from "./conhecidas";
import { formas } from "./pacote";

const CONTRACOES: [string, string][] = [
  ["did not", "didn't"], ["do not", "don't"], ["does not", "doesn't"], ["have not", "haven't"], ["has not", "hasn't"],
  ["had not", "hadn't"], ["is not", "isn't"], ["are not", "aren't"], ["was not", "wasn't"], ["were not", "weren't"],
  ["will not", "won't"], ["would not", "wouldn't"], ["cannot", "can't"], ["could not", "couldn't"], ["should not", "shouldn't"],
];
export const normalizar = (t: string) => t.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:"“”„«»¿¡。、！？「」]/g, "").replace(/\s+/g, " ").trim();

/** As respostas que valem: a esperada, com e sem contração, e as formas variantes do verbo. */
export async function variantes(resposta: string): Promise<string[]> {
  const r = normalizar(resposta);
  const saida = new Set([r]);
  // contrações e passados em dupla são do inglês
  if (lingua.id !== "en") return [...saida];
  const fs = await formas();
  for (const [longo, curto] of CONTRACOES) {
    if (r.includes(longo)) saida.add(r.replace(longo, curto));
    if (r.includes(curto)) saida.add(r.replace(curto, longo));
  }
  // learned|learnt, dreamed|dreamt: outra forma do mesmo lema com o mesmo jeito de passado
  const ws = r.split(" ");
  const ultima = ws.at(-1)!;
  const l = [fs[ultima] ?? lema(ultima)].flat()[0];
  if (/(ed|t)$/.test(ultima) && l !== ultima) {
    for (const [forma, base] of Object.entries(fs)) {
      if ([base].flat().includes(l) && forma !== ultima && /(ed|t)$/.test(forma) && !forma.endsWith("ing")) {
        for (const v of [...saida]) saida.add([...v.split(" ").slice(0, -1), forma].join(" "));
      }
    }
  }
  return [...saida];
}

export function comentarioAceitas(aceitas: string[]): string {
  return `<!--aceitas: ${aceitas.map((a) => a.replace(/--/g, "")).join("|")}-->`;
}
export function aceitasDe(html: string): string[] {
  const m = html.match(/<!--aceitas: ([^>]*)-->/);
  return m ? m[1].split("|").map(normalizar).filter(Boolean) : [];
}

const AUXILIARES = new Set(["have", "has", "had", "'ve", "'s", "'d", "did", "didn't", "do", "does", "don't", "doesn't", "will", "won't", "am", "is", "are", "was", "were", "been", "be"]);

/** Confere o digitado: certo (inclusive variante) ou a explicação do que faltou. */
export function explicar(digitado: string, aceitas: string[], infinitivo: string, l: IdLingua = lingua.id): { certo: boolean; variante: boolean; mensagem: string } {
  const d = normalizar(digitado);
  if (!d || !aceitas.length) return { certo: false, variante: false, mensagem: "" };
  const esperado = aceitas[0];
  if (d === esperado) return { certo: true, variante: false, mensagem: "" };
  if (aceitas.includes(d)) return { certo: true, variante: true, mensagem: `Também está certo. A forma do cartão é "${esperado}".` };
  // nas outras línguas: só o acento, o verbo certo na forma errada, ou outra coisa
  if (l !== "en") {
    const mensagem = semSinais(d) === semSinais(esperado) ? `Só faltou o acento: "${esperado}".`
      : lema(d, l) === lema(esperado, l) || d === normalizar(infinitivo) ? `É o verbo certo, mas a forma pedida é "${esperado}".` : `A resposta esperada é "${esperado}".`;
    return { certo: false, variante: false, mensagem };
  }
  const dw = d.split(" "), ew = esperado.split(" ");
  const verboD = dw.at(-1)!, verboE = ew.at(-1)!;
  const inf = normalizar(infinitivo) || lema(verboE);
  // "builded": regularizou um verbo irregular
  if (verboD === `${inf}ed` || verboD === `${inf}d` || (inf.endsWith("y") && verboD === `${inf.slice(0, -1)}ied`)) {
    if (verboE !== verboD && !/ed$/.test(verboE)) return { certo: false, variante: false, mensagem: `"${inf}" é irregular: a forma aqui é "${verboE}", não "${verboD}".` };
  }
  // faltou ou sobrou o auxiliar ("built" quando era "have built")
  const auxE = ew.filter((w) => AUXILIARES.has(w)), auxD = dw.filter((w) => AUXILIARES.has(w));
  if (verboD === verboE && auxE.join(" ") !== auxD.join(" ")) {
    return { certo: false, variante: false, mensagem: auxE.length > auxD.length
      ? `O verbo está certo, mas faltou "${auxE.filter((a) => !auxD.includes(a)).join(" ")}": o tempo aqui pede "${esperado}".`
      : `O verbo está certo, mas sobrou "${auxD.filter((a) => !auxE.includes(a)).join(" ")}": o tempo aqui é "${esperado}".` };
  }
  // verbo certo, forma errada ("build" quando era "built")
  if (lema(verboD) === lema(verboE) || verboD === inf) {
    return { certo: false, variante: false, mensagem: `É o verbo certo ("${inf}"), mas a forma pedida é "${esperado}".` };
  }
  return { certo: false, variante: false, mensagem: `A resposta esperada é "${esperado}".` };
}

/** Monta a frente: português, a frase com a lacuna, a dica e as respostas aceitas. */
export function frenteProducao(pt: string, comLacuna: string, infinitivo: string, aceitas: string[]): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<div>${esc(pt)}</div><div>${esc(comLacuna).replace("___", "<b>___</b>")} <i>(${esc(infinitivo)})</i></div>${comentarioAceitas(aceitas)}`;
}
