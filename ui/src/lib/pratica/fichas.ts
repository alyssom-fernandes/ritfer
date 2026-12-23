// Ritfer: as teclas das fichas de palavra. As dez primeiras são os números; as outras, a fileira de
// letras logo abaixo deles no teclado.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export const TECLAS = [..."1234567890qwertyuiop"];
/** Qual das `n` fichas esta tecla escolhe, ou -1. Num campo de texto, nenhuma. */
export function fichaDaTecla(e: KeyboardEvent, n: number): number {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return -1;
  if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return -1;
  const k = TECLAS.indexOf(e.key.toLowerCase());
  return k < n ? k : -1;
}
