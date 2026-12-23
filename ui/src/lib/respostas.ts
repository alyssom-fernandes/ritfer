// Ritfer: as respostas de hoje dadas neste aparelho, na ordem, por matéria: o desenho do fim do dia. A conta de
// verdade (quantos cartões, quanto tempo) vem do histórico do núcleo; isto aqui só guarda a forma do monte.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** a matéria (o id e o nome) e as notas dadas nela, na ordem */
export interface Bloco { id: string; nome: string; notas: number[] }
interface Guardado { dia: number; blocos: Bloco[] }
const CHAVE = "ritfer:respostas-do-dia";
/** acima disto o desenho não ganha nada, e o aparelho não precisa guardar */
const TETO = 600;

function ler(dia: number): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Guardado | null;
    if (g?.dia === dia && Array.isArray(g.blocos)) return g;
  } catch { /* começa de novo */ }
  return { dia, blocos: [] };
}
const gravar = (g: Guardado) => { try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* sem o desenho */ } };

export const respostasDe = (dia: number): Bloco[] => ler(dia).blocos.filter((b) => b.notas.length);
export function guardarResposta(dia: number, materia: { id: string; nome: string }, nota: number): void {
  const g = ler(dia);
  if (g.blocos.reduce((s, b) => s + b.notas.length, 0) >= TETO) return;
  let b = g.blocos.find((x) => x.id === materia.id);
  if (!b) g.blocos.push((b = { ...materia, notas: [] }));
  b.notas.push(nota);
  gravar(g);
}
/** a resposta desfeita sai do desenho */
export function tirarResposta(dia: number, materia: string): void {
  const g = ler(dia), b = g.blocos.find((x) => x.id === materia);
  if (b?.notas.pop() !== undefined) gravar(g);
}
