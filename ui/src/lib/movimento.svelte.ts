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
  return fly0(node, movimento.reduzido ? { ...params, x: 0, y: 0, duration: 0 } : params);
}

/** `fade` do Svelte; com o movimento reduzido, um corte. */
export function fade(node: Element, params: FadeParams = {}) {
  return fade0(node, movimento.reduzido ? { ...params, duration: 0 } : params);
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
