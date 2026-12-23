// Ritfer: dos pedaços soltos que um PDF guarda (texto e lugar na página) às linhas e parágrafos de quem lê. Módulo puro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** um pedaço de texto: o lugar (a partir do alto da página), a largura e a altura da letra */
export interface Pedaco { t: string; x: number; y: number; l: number; a: number }
export interface LinhaDaPagina { t: string; x: number; y: number; a: number }

/** Junta os pedaços da mesma altura; um vão largo vira tabulação (coluna de tabela). */
export function emLinhas(pedacos: Pedaco[]): LinhaDaPagina[] {
  const linhas: Pedaco[][] = [];
  // a ordem do arquivo é a da leitura: duas colunas de texto não se misturam
  for (const p of pedacos) {
    if (!p.t) continue;
    const l = linhas.at(-1), u = l?.at(-1);
    if (l && u && Math.abs(u.y - p.y) < Math.max(2, Math.min(u.a, p.a) * 0.5) && p.x >= u.x - 2) l.push(p); else if (p.t.trim()) linhas.push([p]);
  }
  return linhas.map((l) => {
    let t = "", fim = l[0].x;
    for (const p of l) {
      const vao = p.x - fim;
      if (t && vao > p.a * 1.8) t = `${t.trimEnd()}\t`; else if (t && vao > p.a * 0.16 && !/\s$/.test(t) && !/^\s/.test(p.t)) t += " ";
      t += p.t; fim = p.x + p.l;
    }
    return { t: t.replace(/ {2,}/g, " ").trim(), x: l[0].x, y: l[0].y, a: Math.max(...l.map((p) => p.a)) };
  }).filter((l) => l.t);
}

/** O texto corrido das páginas, sem o que se repete no alto e no pé delas (título do livro, número da página). */
export function semRepetidos(paginas: { linhas: LinhaDaPagina[]; alto: number }[]): string {
  const chave = (l: LinhaDaPagina) => l.t.replace(/\d+/g, "#").toLowerCase(), vezes = new Map<string, number>();
  const naBorda = (l: LinhaDaPagina, alto: number) => l.y < alto * 0.09 || l.y > alto * 0.91;
  for (const p of paginas) for (const k of new Set(p.linhas.filter((l) => naBorda(l, p.alto)).map(chave))) vezes.set(k, (vezes.get(k) ?? 0) + 1);
  const saida: string[] = [];
  for (const p of paginas) {
    const l = p.linhas.filter((x) => !(naBorda(x, p.alto) && (/^(?:p[áa]g(?:ina)?\.?\s*)?[\divxl]+(?:\s*(?:\/|de)\s*\d+)?$/i.test(x.t) || (paginas.length > 1 && (vezes.get(chave(x)) ?? 0) > paginas.length / 2))));
    // parágrafo novo: o espaço entre as linhas cresce, ou a letra muda de tamanho (um título)
    const vaos = l.slice(1).map((x, i) => x.y - l[i].y).filter((v) => v > 0).sort((a, b) => a - b), comum = vaos[Math.floor(vaos.length / 2)] ?? 0;
    l.forEach((x, i) => {
      const antes = l[i - 1];
      if (antes && ((comum && x.y - antes.y > comum * 1.35) || x.y < antes.y || Math.abs(x.a - antes.a) > antes.a * 0.18)) saida.push("");
      saida.push(x.t);
    });
    // a frase que continua na página seguinte não ganha linha em branco
    if (l.length && /[.!?:;]$/.test(l.at(-1)!.t)) saida.push("");
  }
  return saida.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
