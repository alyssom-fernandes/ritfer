// Ritfer: as frases de um texto (com o áudio gerado, quando existe) e as perguntas geradas
// a partir do próprio texto: lacuna, ordem das frases e "qual frase está no texto".
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { audio, embaralhar, textosAudio } from "./conteudo";
import type { Texto } from "../idioma/pacote";

export interface FraseTexto { p: number; t: string; url: string | null }

/** A mesma divisão do gerador de áudio (conteudo/ferramentas/vozes.py). */
const FIM_DE_FRASE = /(?<=[.!?])["”’)]?\s+(?=["“‘(]?[A-Z0-9])/;
export function dividir(texto: string): { p: number; t: string }[] {
  const out: { p: number; t: string }[] = [];
  texto.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).forEach((par, p) => {
    for (const t of par.replace(/\s+/g, " ").split(FIM_DE_FRASE)) if (t.trim()) out.push({ p, t: t.trim() });
  });
  return out;
}

/** As frases do texto, com o arquivo de áudio de cada uma quando o texto foi gravado. */
export async function frasesDoTexto(t: Texto): Promise<FraseTexto[]> {
  const m = (await textosAudio())[t.id];
  if (m) return m.frases.map((f, j) => ({ ...f, url: audio.texto(t.id, j) }));
  return dividir(t.texto_en).map((f) => ({ ...f, url: null }));
}

export type Pergunta =
  | { tipo: "lacuna"; frase: string; antes: string; depois: string; certa: string; opcoes: string[] }
  | { tipo: "ordem"; frases: string[] }
  | { tipo: "esta"; certa: string; opcoes: string[] };

const PALAVRA_DE_CONTEUDO = /^[A-Za-z][a-z]{3,}$/;
/** A palavra de um pedaço do texto, sem a pontuação das pontas ("museum," → museum). Pedaço com
 *  hífen, travessão ou apóstrofo no meio (well-known, twenty-five, don't) não vira lacuna: limpar
 *  dava "wellknown", que não existe e quebrava a frase em volta. */
function palavraDe(pedaco: string): string | null {
  // uma só sequência de letras: o que separa duas (hífen, apóstrofo, travessão) recusa o pedaço
  return /^[^A-Za-z]*([A-Za-z]+)[^A-Za-z]*$/.exec(pedaco)?.[1] ?? null;
}
const VAZIAS = new Set("that this with have from they their there were what when which would could should about into your just like them then than been some very much many more because after before other".split(" "));

/** Até `quantas` perguntas sobre o texto. `outros` são textos parecidos (para as frases falsas). */
export function perguntasDoTexto(frases: string[], outros: string[][], quantas = 4): Pergunta[] {
  const ps: Pergunta[] = [];
  const todasPalavras = [...new Set(frases.flatMap((f) => f.split(/\s+/).map(palavraDe)).filter((w): w is string => !!w && PALAVRA_DE_CONTEUDO.test(w) && !VAZIAS.has(w.toLowerCase())))];
  // duas lacunas, em frases diferentes
  for (const f of embaralhar(frases.filter((x) => x.split(/\s+/).length >= 5)).slice(0, 2)) {
    const ws = f.split(/\s+/);
    const cands = ws.map((w, k) => ({ w: palavraDe(w) ?? "", k })).filter((x) => PALAVRA_DE_CONTEUDO.test(x.w) && !VAZIAS.has(x.w.toLowerCase()) && x.k > 0);
    if (!cands.length) continue;
    const { w, k } = cands.sort((a, b) => b.w.length - a.w.length)[Math.floor(Math.random() * Math.min(3, cands.length))];
    const dist = embaralhar(todasPalavras.filter((x) => x.toLowerCase() !== w.toLowerCase() && Math.abs(x.length - w.length) <= 3)).slice(0, 3);
    if (dist.length < 2) continue;
    const original = ws[k];
    const pre = original.slice(0, original.indexOf(w)), pos = original.slice(original.indexOf(w) + w.length);
    ps.push({ tipo: "lacuna", frase: f, antes: [...ws.slice(0, k), pre].join(" "), depois: [pos, ...ws.slice(k + 1)].join(" ").trimEnd(), certa: w, opcoes: embaralhar([w, ...dist]) });
  }
  // três frases seguidas, fora de ordem
  const usadas = new Set(ps.flatMap((p) => (p.tipo === "lacuna" ? [p.frase] : [])));
  if (frases.length >= 4) {
    const k = Math.floor(Math.random() * (frases.length - 2));
    const tres = frases.slice(k, k + 3);
    // frase repetida no texto não tem uma ordem só
    if (new Set(tres).size === 3) { ps.push({ tipo: "ordem", frases: tres }); tres.forEach((f) => usadas.add(f)); }
  }
  // qual frase está no texto
  const falsas = embaralhar(outros.flat().filter((f) => f.split(/\s+/).length >= 4 && !frases.includes(f))).slice(0, 2);
  // uma que as outras perguntas não mostraram: vista há um minuto, ela se responde sozinha
  const verdadeira = embaralhar(frases.filter((f) => f.split(/\s+/).length >= 4 && !usadas.has(f)))[0];
  if (verdadeira && falsas.length === 2) ps.push({ tipo: "esta", certa: verdadeira, opcoes: embaralhar([verdadeira, ...falsas]) });
  return embaralhar(ps).slice(0, quantas);
}

/** A etiqueta de tema de um cartão (tema::casa-e-familia), para a revisão por tema. */
export const etiquetaDoTema = (tema: string) =>
  "tema::" + tema.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
