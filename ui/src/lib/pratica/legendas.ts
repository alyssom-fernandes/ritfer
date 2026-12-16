// Ritfer: ler legendas .srt e .vtt (as falas com início e fim em segundos).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Fala { inicio: number; fim: number; texto: string }

function segundos(t: string): number {
  const m = t.trim().replace(",", ".").match(/(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)/);
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** As falas de um arquivo .srt ou .vtt, sem marcação (<i>, {\an8}, [música]) e sem falas vazias. */
export function lerLegenda(conteudo: string): Fala[] {
  const out: Fala[] = [];
  const blocos = conteudo.replace(/^﻿/, "").replace(/\r/g, "").split(/\n\s*\n/);
  for (const b of blocos) {
    const linhas = b.split("\n").filter((l) => l.trim());
    const k = linhas.findIndex((l) => l.includes("-->"));
    if (k < 0) continue;
    const [a, z] = linhas[k].split("-->");
    const inicio = segundos(a), fim = segundos(z.trim().split(/\s+/)[0]);
    if (!Number.isFinite(inicio) || !Number.isFinite(fim)) continue;
    const texto = linhas.slice(k + 1).join(" ")
      .replace(/<[^>]+>/g, "").replace(/\{[^}]*\}/g, "").replace(/\[[^\]]*\]|\([A-Z ]+\)/g, "")
      .replace(/^-\s*/, "").replace(/\s+-\s+/g, " ").replace(/\s+/g, " ").trim();
    if (texto) out.push({ inicio, fim: Math.max(fim, inicio + 0.3), texto });
  }
  return out.sort((x, y) => x.inicio - y.inicio);
}

/** A fala da outra legenda que mais se sobrepõe no tempo (para mostrar a tradução ao lado). */
export function parDe(f: Fala, outra: Fala[]): Fala | null {
  let melhor: Fala | null = null, sobre = 0;
  for (const o of outra) {
    if (o.inicio > f.fim) break;
    const s = Math.min(f.fim, o.fim) - Math.max(f.inicio, o.inicio);
    if (s > sobre) { sobre = s; melhor = o; }
  }
  return melhor;
}
