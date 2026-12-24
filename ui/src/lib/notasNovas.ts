// As quatro notas, para quem nunca usou o Anki: nas primeiras respostas, cada botão diz o que significa
// ("Com esforço") no lugar de quando o cartão volta. Quem já trouxe uma coleção não vê isto.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const CHAVE = "ritfer:notas-novas";
const VEZES = 8;

/** a coleção nasceu aqui: as próximas respostas explicam as notas */
export function ensinarNotas() {
  try { localStorage.setItem(CHAVE, String(VEZES)); } catch { /* sem localStorage: fica o normal */ }
}
/** quantas respostas ainda explicam */
export function notasPorEnsinar(): number {
  try { return Number(localStorage.getItem(CHAVE)) || 0; } catch { return 0; }
}
/** uma resposta a menos; devolve as que restam */
export function notaEnsinada(): number {
  const n = Math.max(0, notasPorEnsinar() - 1);
  try { if (n) localStorage.setItem(CHAVE, String(n)); else localStorage.removeItem(CHAVE); } catch { /* idem */ }
  return n;
}
