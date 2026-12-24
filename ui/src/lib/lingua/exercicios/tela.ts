// Ritfer: o que as telas dos exercícios próprios têm em comum: o que recebem de Proprio.svelte e o teclado.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { ApoioLingua } from "../conteudo";

export interface RespostaTela { ok: boolean; escolhida: string; certa: string; detalhe?: Record<string, unknown>; /** respondeu lendo, porque o som não veio: não conta como escuta */ semSom?: boolean }
export interface PropsTela<T> {
  ap: ApoioLingua; x: T;
  /** a instrução, em português, numa linha */
  como: string;
  /** o rótulo do botão que segue adiante */
  rotulo: string;
  /** mostra a tradução antes da resposta (senão, só a pedido) */
  verPt?: boolean;
  /** `sozinho`: tocou sem ninguém pedir; se não der, não avisa. Devolve se tocou */
  ouvir: (chave: string | undefined, texto: string, sozinho?: boolean) => Promise<boolean>;
  aoResponder: (r: RespostaTela) => void;
  seguir: () => void;
}

/** O teclado de um exercício: números escolhem, Espaço ouve, Enter segue, Backspace desfaz. Um botão que a
 *  pessoa alcançou com Tab fica com o Enter e o Espaço dele; o botão grande do pé, só com o Enter. */
export function teclado(e: KeyboardEvent, f: { numero?: (n: number) => void; espaco?: () => void; enter?: () => void; apagar?: () => void }): void {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const el = document.activeElement;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
  const botao = el?.closest("button, a, summary, [role=button]"), pe = !!botao?.matches(".v-grande"), parte = !!botao?.matches("[data-parte]");
  const faz = (g?: () => void) => { if (g) { e.preventDefault(); g(); } };
  if (/^[1-9]$/.test(e.key)) { if (!e.repeat) faz(f.numero && (() => f.numero!(Number(e.key) - 1))); }
  else if (e.key === " ") { if (!botao || pe) faz(e.repeat ? undefined : f.espaco); }
  else if (e.key === "Enter") { if (!botao || pe || parte) faz(e.repeat ? undefined : f.enter && (() => { const segue = document.querySelector<HTMLElement>(".mesa [data-segue]"); if (segue) segue.click(); else f.enter!(); })); }
  else if (e.key === "Backspace") faz(f.apagar);
}

export const semMovimento = (): boolean => document.documentElement.classList.contains("sem-movimento") || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** as aspas da casa em volta do que a pessoa marcou */
export const entre = (s: string): string => `“${s}”`;
