// Ritfer: as fórmulas do cartão. O Anki as desenha com o MathJax dentro do cartão; aqui o cartão não
// roda script (FaceCartao.svelte), então o app troca cada fórmula por um desenho (SVG) antes de o
// cartão entrar no quadro. O MathJax só é carregado quando um cartão tem fórmula.
// Vale o que o Anki aceita: \( \), \[ \] e <anki-mathjax>; e também as marcas antigas de LaTeX
// ([$], [$$], [latex]), que no Anki de computador precisam de um LaTeX instalado. O $…$ solto não é
// fórmula no Anki ("$5 e $10" é dinheiro) e fica como está.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const FORMULA = /<anki-mathjax([^>]*)>([\s\S]*?)<\/anki-mathjax>|\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]|\[\$\$\]([\s\S]*?)\[\/\$\$\]|\[\$\]([\s\S]*?)\[\/\$\]|\[latex\]([\s\S]*?)\[\/latex\]/gi;

/** a fórmula com a pontuação que vem colada nela: as duas ficam na mesma linha */
const COM_PONTO = new RegExp(`(?:${FORMULA.source})([.,;:!?)]*)`, "gi");

export const temFormula = (html: string) => { FORMULA.lastIndex = 0; return FORMULA.test(html); };

interface Achada { tex: string; bloco: boolean }
function lida(m: RegExpMatchArray): Achada {
  if (m[2] !== undefined) return { tex: m[2], bloco: /block\s*=\s*["']?true/i.test(m[1] ?? "") };
  if (m[3] !== undefined) return { tex: m[3], bloco: false };
  if (m[4] !== undefined) return { tex: m[4], bloco: true };
  if (m[5] !== undefined) return { tex: m[5], bloco: true };
  if (m[6] !== undefined) return { tex: m[6], bloco: false };
  // [latex]: o texto já traz o próprio modo ($…$, $$…$$, \begin{equation})
  const t = (m[7] ?? "").trim();
  const d = /^\$\$([\s\S]*)\$\$$/.exec(t), s = /^\$([\s\S]*)\$$/.exec(t);
  return d ? { tex: d[1], bloco: true } : s ? { tex: s[1], bloco: false } : { tex: t, bloco: true };
}

/** O campo guarda a fórmula como HTML: `<br>` é espaço, `&lt;` é `<`, e a lacuna vem num <span>. */
function limpa(tex: string): string {
  const t = document.createElement("textarea");
  t.innerHTML = tex.replace(/<br\s*\/?>|<\/?div[^>]*>/gi, " ").replace(/<\/?[a-z][^>]*>/gi, "");
  return t.value.replace(/\u00a0/g, " ").trim();
}
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const NOMES: Record<string, string> = {
  times: " × ", cdot: " · ", div: " ÷ ", pm: " ± ", leq: " ≤ ", le: " ≤ ", geq: " ≥ ", ge: " ≥ ", neq: " ≠ ", ne: " ≠ ", approx: " ≈ ", to: " → ", rightarrow: " → ", Rightarrow: " ⇒ ",
  infty: "∞", int: "∫", sum: "∑", prod: "∏", partial: "∂", nabla: "∇", in: " ∈ ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", varepsilon: "ε", theta: "θ",
  lambda: "λ", mu: "μ", nu: "ν", pi: "π", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ", phi: "φ", varphi: "φ", omega: "ω", Omega: "Ω", quad: " ", qquad: " ", circ: "°",
};
/** A fórmula escrita numa linha, para a lista, a voz e o leitor de tela: "(a)/(b)", "√(x)", "x^2". */
export function formulaEmTexto(tex: string): string {
  let t = limpa(tex);
  for (let k = 0; k < 6; k++) {
    t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_x, a: string, b: string) => `${/^[\w.]+$/.test(a.trim()) ? a : `(${a})`}/${/^[\w.]+$/.test(b.trim()) ? b : `(${b})`}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
      .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|vec|hat|bar|overline|boxed|ce|pu)\s*\{([^{}]*)\}/g, "$1")
      .replace(/([_^])\{([^{}]*)\}/g, (_x, s: string, a: string) => (a.length > 1 ? `${s}(${a})` : s + a));
  }
  return t.replace(/\\(?:left|right|big|Big|displaystyle|limits)\b/g, "").replace(/\\[,;:! ]/g, " ").replace(/\\\\/g, "; ")
    .replace(/\\([A-Za-z]+)/g, (_x, n: string) => NOMES[n] ?? n).replace(/[{}&]/g, "").replace(/\s+/g, " ").trim();
}
/** O mesmo HTML com cada fórmula em texto corrido. */
export const semFormulas = (html: string) => html.replace(FORMULA, (...a) => ` ${escapar(formulaEmTexto(lida(a as unknown as RegExpMatchArray).tex))} `);

/** O mesmo para texto que já veio sem HTML: as linhas que o núcleo devolve para uma lista. */
export const formulasNaLinha = (t: string) => (!temFormula(t) ? t
  : t.replace(FORMULA, (...a) => ` ${formulaEmTexto(escapar(lida(a as unknown as RegExpMatchArray).tex))} `).replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1").trim());

/** O mesmo HTML com cada fórmula desenhada. Uma fórmula com erro aparece como foi escrita. */
export async function comFormulas(html: string): Promise<string> {
  if (!temFormula(html)) return html;
  const { desenhar } = await import("./motorFormulas");
  return html.replace(COM_PONTO, (...a) => {
    const { tex, bloco } = lida(a as unknown as RegExpMatchArray);
    const t = limpa(tex), ponto = String(a[8] ?? "");
    if (!t) return ponto;
    const svg = desenhar(t, bloco);
    const nome = escapar(formulaEmTexto(tex));
    if (!svg) return `<code class="ritfer-formula-crua">${escapar(t)}</code>${ponto}`;
    const desenho = `<span class="ritfer-formula${bloco ? " bloco" : ""}" role="img" aria-label="${nome}">${svg}</span>`;
    return ponto && !bloco ? `<span class="ritfer-cola">${desenho}${ponto}</span>` : desenho + ponto;
  });
}
