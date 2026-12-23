// Ritfer: o MathJax 3.2.2 (Apache-2.0), só para desenhar uma fórmula em SVG. Fica num arquivo à parte
// que o app só busca quando um cartão tem fórmula (lib/formulas.ts). Nada vai à página: o desenho é
// feito num documento de mentira (liteAdaptor), e a fórmula não alcança a tela do app nem a rede.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mathjax } from "mathjax-full/js/mathjax.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import "mathjax-full/js/input/tex/base/BaseConfiguration.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";
import "mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js";
import "mathjax-full/js/input/tex/mathtools/MathtoolsConfiguration.js";
import "mathjax-full/js/input/tex/color/ColorConfiguration.js";
import "mathjax-full/js/input/tex/cancel/CancelConfiguration.js";
import "mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js";
import "mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js";
import "mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js";

const casa = liteAdaptor();
RegisterHTMLHandler(casa);
const PACOTES = ["base", "ams", "mhchem", "mathtools", "color", "cancel", "boldsymbol", "newcommand", "noundefined"];
const saida = { fontCache: "none" as const };
const doc = mathjax.document("", { InputJax: new TeX({ packages: PACOTES, formatError: (_j: unknown, e: Error) => { throw e; } }), OutputJax: new SVG(saida) });

const feitas = new Map<string, string>();
/** o SVG da fórmula, na cor do texto e na altura da linha; vazio se ela tem erro */
export function desenhar(tex: string, bloco: boolean): string {
  const chave = `${bloco ? "b" : "l"}${tex}`;
  const antes = feitas.get(chave);
  if (antes !== undefined) return antes;
  let svg = "";
  try {
    const no = doc.convert(tex, { display: bloco, em: 16, ex: 8, containerWidth: 1280 });
    // ex → em: a altura do "x" muda de letra para letra, e a fórmula ficaria maior ou menor que o texto
    svg = casa.innerHTML(no).replace(/(-?[\d.]+)ex\b/g, (_t, n: string) => `${+(Number(n) * 0.5).toFixed(3)}em`);
  } catch { /* fórmula com erro: o cartão mostra como foi escrita */ }
  if (feitas.size > 300) feitas.clear();
  feitas.set(chave, svg);
  return svg;
}
