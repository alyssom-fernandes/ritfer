// Ritfer: o pacote de dados do inglês (ui/public/pacotes/en, gerado por
// conteudo/ferramentas/pacote.mjs). Carregado sob demanda e guardado na memória.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later. Os dados têm licenças próprias (pacotes/en/LEIA-ME.md).

/** `trad`: traduções com o sentido inglês a que pertencem ([palavra em português, sentido]). */
export interface Sentido { classe: string; defs: string[]; pt: string[]; trad?: [string, string][] }
export interface Verbete { ipa: string | null; ipa_fonte?: string; sentidos: Sentido[] }
export interface Frase { en: string; pt: string; enId: string; enAutor: string; ptId: string; ptAutor: string }
export interface Texto {
  id: string; fonte: string; licenca: string; creditos: string[]; url: string | null; titulo: string;
  nivel: string; nivel_estimado: string; tema: string | null; situacao: string | null;
  texto_en: string; texto_pt: string | null; palavras_chave: { en: string; pt: string }[];
  audio_mp3: string | null; num_palavras: number;
}

const BASE = "/pacotes/en/";
const cache = new Map<string, Promise<unknown>>();
function carregar<T>(arq: string, ler: (r: Response) => Promise<T>): Promise<T> {
  if (!cache.has(arq)) {
    cache.set(arq, fetch(BASE + arq).then((r) => {
      if (!r.ok) throw new Error(`o pacote de inglês não tem ${arq} (${r.status})`);
      return ler(r);
    }).catch((e) => { cache.delete(arq); throw e; }));
  }
  return cache.get(arq) as Promise<T>;
}

/** Palavras em ordem de frequência; o posto começa em 1. */
export const frequencia = () => carregar("frequencia.json", async (r) => {
  const lista = (await r.json()) as string[];
  return new Map(lista.map((w, i) => [w, i + 1]));
});
export const formas = () => carregar("formas.json", (r) => r.json() as Promise<Record<string, string>>);
export const dicionario = () => carregar("dicionario.json", (r) => r.json() as Promise<Record<string, Verbete>>);
export const textos = () => carregar("textos.json", (r) => r.json() as Promise<Texto[]>);
export const frases = () => carregar("frases.tsv", async (r) => {
  const linhas = (await r.text()).split("\n");
  linhas.shift();
  return linhas.filter(Boolean).map((l): Frase => {
    const [en, pt, enId, enAutor, ptId, ptAutor] = l.split("\t");
    return { en, pt, enId, enAutor, ptId, ptAutor };
  });
});

/** As palavras de um texto em inglês, em minúsculas (contrações e hífens juntos). */
export function palavras(texto: string): string[] {
  return texto.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+(?:['-][a-z]+)*/g) ?? [];
}

/** Tokens com a posição no texto original, para pintar o leitor. */
export function tokens(texto: string): { t: string; palavra: boolean }[] {
  const out: { t: string; palavra: boolean }[] = [];
  const re = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let fim = 0;
  for (const m of texto.matchAll(re)) {
    if (m.index! > fim) out.push({ t: texto.slice(fim, m.index), palavra: false });
    out.push({ t: m[0], palavra: true });
    fim = m.index! + m[0].length;
  }
  if (fim < texto.length) out.push({ t: texto.slice(fim), palavra: false });
  return out;
}
