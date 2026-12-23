// Ritfer: o aviso do que acabou de acontecer, num lugar só, e o desfazer do Anki para qualquer ação.
// O aviso fica enquanto a tela é a mesma (App.svelte o desenha e o tira ao trocar de tela); Ctrl+Z
// desfaz a última ação da coleção em qualquer tela, mesmo depois que ele sai.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo } from "./nucleo";

let atual = $state<{ texto: string; desfaz: boolean; passos?: number } | null>(null);
/** quem está na tela relê o que mostra (Hoje, Baralhos) */
let mudou = $state(0);
let agiuEm = 0;
let digitouEm = 0;
if (typeof window !== "undefined") addEventListener("input", () => (digitouEm = Date.now()), true);

export const aviso = {
  get atual() { return atual; },
  /** cresce a cada ação desfeita */
  get mudou() { return mudou; },
};
/** Diz o que foi feito. `desfaz`: a ação está no desfazer do Anki; `passos`: quantas ações dele ela
 *  são (o "Desfazer" do aviso volta todas). */
export function avisar(texto: string, desfaz = true, passos = 1): void {
  atual = { texto, desfaz, passos };
  if (desfaz) agiuEm = Date.now();
}
export const fecharAviso = () => { atual = null; };

let desfazendo = false;
export async function desfazer(): Promise<void> {
  if (desfazendo) return;
  desfazendo = true;
  const passos = atual?.desfaz ? atual.passos ?? 1 : 1;
  try {
    let r = await nucleo.desfazer();
    for (let i = 1; i < passos && r.ok; i++) r = await nucleo.desfazer();
    const acao = r.acao ?? r.desfeito;
    atual = { texto: r.ok ? `Desfeito${acao ? `: ${acao.charAt(0).toLowerCase()}${acao.slice(1)}` : ""}.` : "Nada para desfazer.", desfaz: false };
    if (r.ok) { agiuEm = Date.now(); mudou++; }
  } catch (e) {
    atual = { texto: `Não deu para desfazer: ${e instanceof Error ? e.message : e}`, desfaz: false };
  } finally {
    desfazendo = false;
  }
}

/** Ctrl+Z aqui é da digitação? Só num campo com texto em que se digitou depois da última ação. */
export function eDaDigitacao(alvo: EventTarget | null): boolean {
  const el = (alvo as HTMLElement | null)?.closest?.<HTMLElement>("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable]");
  if (!el) return false;
  const texto = "value" in el ? String((el as HTMLInputElement).value) : el.textContent ?? "";
  return !!texto && digitouEm > agiuEm;
}
