// Ritfer: uma lista colada ("pergunta TAB resposta", "pergunta; resposta", "pergunta - resposta",
// uma por linha) vira pares. Só é lista se TODAS as linhas tiverem os dois lados com o mesmo
// separador: na dúvida, é um texto comum.
// Sem importações: roda também no teste de ui/tools/testar-conta.ts.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const SEPARADORES = [/\t+/, /\s*;\s*/, /\s+[-–—]\s+/];

export function lerLista(texto: string): [string, string][] | null {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (linhas.length < 2) return null;
  for (const s of SEPARADORES) {
    const pares: [string, string][] = [];
    for (const l of linhas) {
      const m = s.exec(l);
      const a = m ? l.slice(0, m.index).trim() : "", b = m ? l.slice(m.index + m[0].length).trim() : "";
      if (!a || !b) break;
      pares.push([a, b]);
    }
    if (pares.length === linhas.length) return pares;
  }
  return null;
}
