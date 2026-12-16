// Ritfer: marcos reais, com data. Só fatos que aconteceram (o primeiro texto lido com 95% das
// palavras conhecidas, uma série completa, uma capacidade dominada); cada marco guarda só a
// primeira vez. Os marcos de cartões maduros saem do histórico, nos Relatórios. Fica neste aparelho.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Marco { id: string; texto: string; em: number }
const CHAVE = "ritfer:marcos";

export function listarMarcos(): Marco[] {
  try { return (JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as Marco[]).filter((m) => m && m.id && m.em); } catch { return []; }
}
/** Guarda o marco se ainda não existe (a data é a da primeira vez). */
export function registrarMarco(id: string, texto: string): void {
  const l = listarMarcos();
  if (l.some((m) => m.id === id)) return;
  l.push({ id, texto, em: Date.now() });
  try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { /* vale só agora */ }
}
