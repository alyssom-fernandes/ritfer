// Ritfer: as frases de um texto, com a chave da gravação de cada uma, e as perguntas: as escritas para ele
// e, quando não há (texto de fora, fonte livre), as tiradas do próprio texto: lacuna, ordem e "qual está no texto".
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { lingua } from "../lingua/atual.svelte";
import type { PerguntaLida, Texto } from "../lingua/conteudo";
import type { IdLingua } from "../lingua/linguas";
import { embaralhar } from "./conteudo";

/** `a`: a chave da gravação; `q`: quem fala, nos diálogos */
export interface FraseTexto { p: number; t: string; pt?: string; a?: string; q?: string }

/** Onde uma frase acaba num texto corrido (o que a pessoa colou). */
// a aspa que fecha depois do ponto fica com a frase dela
const FIM_DE_FRASE = /(?<=[.!?…](?:["”’»“)]|\s»)*)\s+(?=["“‘«„(¿¡]*[\p{Lu}\p{N}])|(?<=[。！？])(?=[^」』）])/u;
export function dividir(texto: string): FraseTexto[] {
  const out: FraseTexto[] = [];
  texto.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).forEach((par, p) => {
    for (const t of par.replace(/\s+/g, " ").split(FIM_DE_FRASE)) if (t?.trim()) out.push({ p, t: t.trim() });
  });
  return out;
}

export const frasesDoTexto = (t: Pick<Texto, "paragrafos">): FraseTexto[] =>
  t.paragrafos.flatMap((par, p) => par.f.map(([x, pt, a]) => ({ p, t: x, ...(pt ? { pt } : {}), ...(a ? { a } : {}), ...(par.q ? { q: par.q } : {}) })));
/** O texto inteiro, com os parágrafos separados por linha em branco; nos diálogos, com o nome de quem fala. */
export const corridoDe = (t: Pick<Texto, "paragrafos">, qual: 0 | 1 = 0): string =>
  t.paragrafos.map((p) => (p.q ? p.q + ": " : "") + p.f.map((f) => f[qual] ?? "").join(lingua.id === "ja" && !qual ? "" : " ")).join("\n\n").trim();

export type Pergunta =
  | { tipo: "lida"; q: string; opcoes: string[]; certa: string; /** a frase do texto que prova a resposta */ prova?: string; /** a pergunta está na língua (B1 e B2) */ naLingua: boolean }
  | { tipo: "lacuna"; frase: string; antes: string; depois: string; certa: string; opcoes: string[] }
  | { tipo: "ordem"; frases: string[] }
  | { tipo: "esta"; certa: string; opcoes: string[] };

const PALAVRA_DE_CONTEUDO = /^\p{L}\p{Ll}{3,}$/u;
/** A palavra de um pedaço do texto, sem a pontuação das pontas ("museum," → museum). Pedaço com
 *  hífen, travessão ou apóstrofo no meio (well-known, twenty-five, don't) não vira lacuna: limpar
 *  dava "wellknown", que não existe e quebrava a frase em volta. */
function palavraDe(pedaco: string): string | null {
  // uma só sequência de letras: o que separa duas (hífen, apóstrofo, travessão) recusa o pedaço
  return /^[^\p{L}]*(\p{L}+)[^\p{L}]*$/u.exec(pedaco)?.[1] ?? null;
}
/** palavras de ligação com quatro letras ou mais: dariam lacuna que não prova leitura */
export const VAZIAS: Record<IdLingua, Set<string>> = {
  en: new Set("that this with have from they their there were what when which would could should about into your just like them then than been some very much many more because after before other".split(" ")),
  es: new Set("para como pero este esta esto estos estas está están estaba más muy todo toda todos todas también cuando donde dónde desde hasta sobre porque entre tiene tienen había hace unos unas nada algo solo otra otro otros ella ellos cómo tanto mucho mucha muchos aunque después antes".split(" ")),
  fr: new Set("dans pour avec cette mais plus elle elles nous vous leur leurs sont était étaient être avoir fait faire très bien tout tous toute toutes quand comme aussi alors après avant sans sous chez même encore donc parce depuis pendant votre notre".split(" ")),
  de: new Set("nicht eine einen einem einer aber auch dann denn dass wenn weil sind haben hatte wird wurde kann mein dein sein ihre ihren ihrem oder noch schon sehr über unter nach beim zum zur mehr nur alle alles hier dort immer wieder doch diese dieser dieses jetzt".split(" ")),
  ja: new Set(),
};
const longa = (f: string, n: number) => (lingua.id === "ja" ? f.length >= n * 2 : f.split(/\s+/).length >= n);

/** As perguntas escritas para o texto, com as opções fora de ordem. */
export const perguntasEscritas = (t: Pick<Texto, "perguntas" | "nivel" | "paragrafos">): Pergunta[] => {
  const fs = t.paragrafos.flatMap((p) => p.f);
  return (t.perguntas ?? []).map((p: PerguntaLida) => ({ tipo: "lida", q: p.q, certa: p.o[p.c], opcoes: embaralhar(p.o), prova: p.onde === undefined ? undefined : fs[p.onde]?.[0], naLingua: t.nivel === "B1" || t.nivel === "B2" }));
};

/** Até `quantas` perguntas sobre o texto. `outros` são textos parecidos (para as frases falsas). */
export function perguntasDoTexto(frases: string[], outros: string[][], quantas = 4): Pergunta[] {
  const ps: Pergunta[] = [], vazias = VAZIAS[lingua.id];
  const serve = (w: string) => PALAVRA_DE_CONTEUDO.test(w) && !vazias.has(w.toLowerCase());
  const todasPalavras = [...new Set(frases.flatMap((f) => f.split(/\s+/).map(palavraDe)).filter((w): w is string => !!w && serve(w)))];
  // duas lacunas, em frases diferentes
  for (const f of embaralhar(frases.filter((x) => x.split(/\s+/).length >= 5)).slice(0, 2)) {
    const ws = f.split(/\s+/);
    const cands = ws.map((w, k) => ({ w: palavraDe(w) ?? "", k })).filter((x) => serve(x.w) && x.k > 0);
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
  const falsas = embaralhar(outros.flat().filter((f) => longa(f, 4) && !frases.includes(f))).slice(0, 2);
  // uma que as outras perguntas não mostraram: vista há um minuto, ela se responde sozinha
  const verdadeira = embaralhar(frases.filter((f) => longa(f, 4) && !usadas.has(f)))[0];
  if (verdadeira && falsas.length === 2) ps.push({ tipo: "esta", certa: verdadeira, opcoes: embaralhar([verdadeira, ...falsas]) });
  return embaralhar(ps).slice(0, quantas);
}

/** A etiqueta de tema de um cartão (tema::casa-e-familia), para a revisão por tema. */
export const etiquetaDoTema = (tema: string) =>
  "tema::" + tema.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
