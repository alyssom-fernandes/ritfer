// Ritfer: a política única de movimento.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// As transições do Svelte rodam pela Web Animations API, então a regra CSS
// `prefers-reduced-motion` não as alcança. Aqui ficam `fly` e `fade` que zeram o
// deslocamento e a duração quando o movimento está reduzido, seja pelo sistema, seja pelo
// ajuste do próprio app (Ajustes > Movimento: Sistema, Reduzido ou Completo). As telas
// importam daqui em vez de `svelte/transition`. O ajuste é deste aparelho.

import { prefersReducedMotion } from "svelte/motion";
import { fade as fade0, fly as fly0, type FadeParams, type FlyParams } from "svelte/transition";

export type PrefMovimento = "sistema" | "reduzido" | "completo";
const CHAVE = "ritfer:movimento";

function ler(): PrefMovimento {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "reduzido" || v === "completo" ? v : "sistema";
  } catch {
    return "sistema";
  }
}

let pref = $state<PrefMovimento>(ler());

function aplicarClasse() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("sem-movimento", pref === "reduzido");
  acertarFolhas();
}

// "Completo" com o sistema pedindo menos movimento: o CSS olha só para o sistema, e o ajuste do app
// valia pela metade. Os blocos @media (prefers-reduced-motion) das folhas do app passam a obedecer ao
// ajuste: a condição vira "sempre" ou "nunca", e volta a ser a do sistema em "Sistema".
const CONDICAO = /\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/gi;
const originais = new WeakMap<CSSMediaRule, string>();
function acertarRegras(regras: CSSRuleList) {
  for (const r of regras) {
    if (r instanceof CSSMediaRule) {
      const era = originais.get(r) ?? r.media.mediaText;
      if (/prefers-reduced-motion/i.test(era)) {
        originais.set(r, era);
        const quer = pref === "sistema" ? era : era.replace(CONDICAO, (_t, v?: string) =>
          (v === "no-preference") === (pref === "completo") ? "(min-width: 0px)" : "(max-width: 0px)");
        if (r.media.mediaText !== quer) r.media.mediaText = quer;
      }
    }
    if ("cssRules" in r) acertarRegras((r as CSSGroupingRule).cssRules);
  }
}
let olhando = false;
function acertarFolhas() {
  // em "Sistema" desde o começo não há o que mudar: nada é lido
  if (pref === "sistema" && !olhando) return;
  for (const f of document.styleSheets) { try { acertarRegras(f.cssRules); } catch { /* de outra origem */ } }
  if (olhando) return;
  olhando = true;
  // as telas trazem o CSS delas quando abrem
  const de = new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLLinkElement) n.addEventListener("load", acertarFolhas, { once: true });
    acertarFolhas();
  });
  de.observe(document.head, { childList: true });
  addEventListener("load", acertarFolhas, { once: true });
}

aplicarClasse();

export const movimento = {
  get pref() { return pref; },
  set pref(v: PrefMovimento) {
    pref = v;
    try { localStorage.setItem(CHAVE, v); } catch { /* vale só agora */ }
    aplicarClasse();
  },
  /** o movimento está reduzido agora (pelo ajuste do app ou pelo sistema) */
  get reduzido() { return pref === "reduzido" || (pref === "sistema" && prefersReducedMotion.current); },
};

/** Duração em ms, ou 0 com o movimento reduzido. */
export const dur = (ms: number) => (movimento.reduzido ? 0 : ms);

/** `fly` do Svelte que vira um corte (sem deslocamento) com o movimento reduzido. */
export function fly(node: Element, params: FlyParams = {}) {
  return fly0(node, movimento.reduzido ? { ...params, x: 0, y: 0, duration: 0, delay: 0 } : params);
}

/** `fade` do Svelte; com o movimento reduzido, um corte. */
export function fade(node: Element, params: FadeParams = {}) {
  return fade0(node, movimento.reduzido ? { ...params, duration: 0, delay: 0 } : params);
}

/** Uma tremida curta e adulta (4 px, −3 px, 0) num elemento, para o erro; nada com o movimento reduzido. */
export function tremer(el: Element | null | undefined): void {
  if (!el || movimento.reduzido || !("animate" in el)) return;
  (el as HTMLElement).animate(
    [{ transform: "translateX(0)" }, { transform: "translateX(4px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }],
    { duration: 180, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" },
  );
}

/** Um "pop" curto (escala 0,8 → 1), para o ícone de acerto. */
export function surgir(node: Element, { duracao = 160 }: { duracao?: number } = {}) {
  const ms = dur(duracao);
  return {
    duration: ms,
    css: (t: number) => `opacity: ${t}; transform: scale(${0.8 + 0.2 * t})`,
  };
}
