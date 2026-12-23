// Ritfer: o nível de palavras da pessoa (1 a 4: até 300, 800, 2.000 e 5.000 das mais comuns), um só
// para todos os exercícios. A primeira escolha vale para os outros, e trocar em um troca em todos.
// Quem fez o teste de palavras já chega com o nível dele.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { conhecimento } from "../idioma/conhecidas";

const CHAVE = "ritfer:nivel-palavras";
export const NIVEIS = ["As 300 palavras mais comuns", "Até 800 palavras", "Até 2.000 palavras", "Até 5.000 palavras"];

export async function nivelGuardado(): Promise<number | null> {
  try {
    const n = Number(localStorage.getItem(CHAVE));
    if (n >= 1 && n <= 4) return n;
  } catch { /* sem armazenamento: segue pelo teste */ }
  const semente = await conhecimento().then((k) => k.semente).catch(() => 0);
  if (!semente) return null;
  return semente < 800 ? 1 : semente < 2000 ? 2 : semente < 5000 ? 3 : 4;
}
export function guardarNivel(n: number): void {
  try { localStorage.setItem(CHAVE, String(n)); } catch { /* vale só agora */ }
}
