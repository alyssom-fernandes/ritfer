// Ritfer: uma tabela colada (de planilha, de site, em Markdown) ou um CSV vira linhas e colunas, e cada linha, um cartão.
// Reconhece o separador, a linha dos títulos (que não vira cartão) e a coluna das etiquetas. Módulo puro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { Proposta } from "./propor";

export interface LinhaLida { celulas: string[]; ini: number; fim: number }
export interface Tabela {
  linhas: LinhaLida[]; colunas: number;
  /** a primeira linha são os títulos */
  cabecalho: boolean;
  frente: number; verso: number;
  /** as colunas a mais que vão para o verso, com o nome */
  juntas: number[];
  /** a coluna das etiquetas, ou -1 */
  etiquetas: number;
}

/** Linhas e células, com aspas ("a ""b""", quebra de linha dentro da célula). */
export function separarCelulas(t: string, sep: string): LinhaLida[] {
  const linhas: LinhaLida[] = [];
  let celulas: string[] = [], c = "", aspas = false, ini = 0, comeco = true;
  const fechar = (fim: number) => { celulas.push(c.trim()); if (celulas.some(Boolean)) linhas.push({ celulas, ini, fim }); celulas = []; c = ""; comeco = true; };
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (aspas) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else aspas = false; } else c += x; continue; }
    if (x === '"' && comeco) { aspas = true; comeco = false; continue; }
    if (x === sep) { celulas.push(c.trim()); c = ""; comeco = true; continue; }
    if (x === "\n") { fechar(i); ini = i + 1; continue; }
    c += x;
    if (x !== " ") comeco = false;
  }
  fechar(t.length);
  return linhas;
}

const TITULO = /^(?:termos?|palavras?|conceitos?|definiç(?:ão|ões)|significados?|perguntas?|respostas?|quest(?:ão|ões)|frentes?|versos?|traduç(?:ão|ões)|datas?|anos?|eventos?|fatos?|nomes?|símbolos?|elementos?|fórmulas?|países|país|capital|capitais|estados?|prazos?|artigos?|crimes?|penas?|autor(?:es)?|obras?|assuntos?|temas?|matérias?|exemplos?|observaç(?:ão|ões)|obs|descriç(?:ão|ões)|funç(?:ão|ões)|etiquetas?|tags?|front|back|question|answer|term|definition|word|meaning|onde fica|o que é|tipo|valor|unidade|grandeza)$/i;
const ETIQUETA = /^(?:etiquetas?|tags?|marcadores?)$/i;

export function lerTabela(bruto: string, separador?: string): Tabela | null {
  const t = bruto.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "").replace(/\s+$/, "");
  if (!t.trim()) return null;
  const nao = t.split("\n").filter((l) => l.trim()).length;
  const tentar = (sep: string): LinhaLida[] | null => {
    let l = separarCelulas(t, sep);
    // tabela em Markdown: a barra nas pontas e a linha de traços
    if (sep === "|") l = l.filter((x) => !x.celulas.every((c) => !c || /^:?-{2,}:?$/.test(c))).map((x) => ({ ...x, celulas: x.celulas.slice(x.celulas[0] === "" ? 1 : 0, x.celulas.at(-1) === "" && x.celulas.length > 2 ? -1 : undefined) }));
    const n = Math.max(0, ...l.map((x) => x.celulas.length)), certas = l.filter((x) => x.celulas.length >= 2 && x.celulas[0] && x.celulas.slice(1).some(Boolean)).length;
    if (n < 2 || certas < Math.max(1, Math.ceil(l.length * 0.8))) return null;
    // a barra e o ponto e vírgula também aparecem em frase: pedem duas linhas com o mesmo número de colunas
    if (sep !== "\t" && !separador) { if (l.length < 2 || l.some((x) => x.celulas.length !== l[0].celulas.length)) return null; if (sep === ";" && l.some((x) => x.celulas.some((c) => c.length > 240))) return null; }
    return l;
  };
  for (const sep of separador ? [separador] : ["\t", "|", ";"]) {
    if (!t.includes(sep)) continue;
    const linhas = tentar(sep);
    if (!linhas) continue;
    const colunas = Math.max(...linhas.map((l) => l.celulas.length)), primeira = linhas[0].celulas;
    const markdown = sep === "|" && nao > linhas.length;
    const cabecalho = linhas.length > 1 && (markdown || (primeira.some((c) => TITULO.test(c)) && primeira.every((c) => c.length <= 40 && !/[?.!]$/.test(c))));
    const etiquetas = cabecalho ? primeira.findIndex((c) => ETIQUETA.test(c)) : -1;
    const livres = Array.from({ length: colunas }, (_, i) => i).filter((i) => i !== etiquetas);
    // a coluna só com números de ordem não é a pergunta
    const ordem = livres.length > 2 && linhas.slice(cabecalho ? 1 : 0).every((l, i) => l.celulas[livres[0]] === String(i + 1));
    if (ordem) livres.shift();
    return { linhas, colunas, cabecalho, frente: livres[0], verso: livres[1] ?? livres[0], juntas: cabecalho ? livres.slice(2) : [], etiquetas };
  }
  return null;
}

export const nomeDaColuna = (t: Tabela, i: number) => (t.cabecalho && t.linhas[0].celulas[i]) || `Coluna ${i + 1}`;

export function propostasDaTabela(t: Tabela): Proposta[] {
  const saida: Proposta[] = [];
  for (const l of t.linhas.slice(t.cabecalho ? 1 : 0)) {
    const c = (i: number) => l.celulas[i] ?? "", frente = c(t.frente);
    const verso = t.juntas.length ? [t.verso, ...t.juntas].filter((i) => c(i)).map((i) => `${nomeDaColuna(t, i)}: ${c(i)}`).join("\n") : c(t.verso);
    if (!frente || !verso) continue;
    const etiquetas = t.etiquetas < 0 ? [] : c(t.etiquetas).split(/[,;]\s*|\s+/).filter(Boolean);
    saida.push(/\{\{c\d+::/.test(frente) ? { tipo: "lacuna", frente, verso, etiquetas, regra: "tabela", ini: l.ini, fim: l.fim } : { tipo: "basico", frente, verso, etiquetas, regra: "tabela", ini: l.ini, fim: l.fim });
  }
  return saida;
}
