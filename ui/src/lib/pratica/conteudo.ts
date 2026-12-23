// Ritfer: o conteúdo da prática (ui/public/pacotes/en/pratica), carregado sob demanda.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Conteúdo próprio em CC0 (contrastes, diálogos, roleplays, exercícios de sistema, fala
// conectada, perguntas, trilha), frases do ditado do Tatoeba (CC BY 2.0 FR) e o áudio gerado
// com o Kokoro-82M no PC (conteudo/ferramentas/vozes.py).

const BASE = "/pacotes/en/pratica/";
const cache = new Map<string, Promise<unknown>>();
function json<T>(arq: string): Promise<T> {
  if (!cache.has(arq)) {
    cache.set(arq, fetch(BASE + arq).then((r) => {
      if (!r.ok) throw new Error(`a prática não tem ${arq} (${r.status})`);
      return r.json();
    }).catch((e) => { cache.delete(arq); throw e; }));
  }
  return cache.get(arq) as Promise<T>;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const audio = {
  par: (voz: string, palavra: string) => `${BASE}audio/pares/${voz}/${slug(palavra)}.mp3`,
  dialogo: (id: string, i: number) => `${BASE}audio/dialogos/${id}-${String(i + 1).padStart(2, "0")}.mp3`,
  roleplay: (id: string, no: string) => `${BASE}audio/roleplay/${id}-${no}.mp3`,
  conectada: (i: number) => `${BASE}audio/conectada/${String(i + 1).padStart(2, "0")}.mp3`,
  fala: (id: string) => `${BASE}audio/fala/${id}.mp3`,
  ditado: (id: string) => `${BASE}audio/ditado/${id}.mp3`,
  texto: (id: string, j: number) => `${BASE}audio/textos/${id}/${String(j + 1).padStart(3, "0")}.mp3`,
};

export interface ItemContraste { f: string; o: string[]; c: number; e: string; pt: string }
/** "I ___ to travel next year. (pretendo)": entre parênteses vem a pista em português, que não é parte da frase */
export const pista = (f: string) => /\(([^)]+)\)\s*$/.exec(f)?.[1] ?? "";
export const semPista = (f: string) => f.replace(/\s*\([^)]+\)\s*$/, "");
export interface Padrao { id: string; titulo: string; regra: string; contraste: string[]; itens: ItemContraste[] }
export const contrastes = () => json<{ padroes: Padrao[] }>("contrastes.json").then((d) => d.padroes);

/** `vozes`: "a" = só as americanas (na britânica a vogal do par também muda) */
export interface ContrastePar { id: string; vozes?: string; titulo: string; dica: string; prioridade: number; pares: string[][] }
export const pares = () => json<{ vozes: string[]; contrastes: ContrastePar[] }>("pares.json");

/** `semAudio`: a frase mudou e o mp3 novo ainda não foi gravado; quem lê é a voz do sistema */
export interface Fala { q: string; en: string; pt: string; nota?: string; semAudio?: boolean }
export interface Dialogo { id: string; titulo: string; objetivo: string; nivel: string; vozes: Record<string, string>; falas: Fala[] }
export const dialogos = () => json<{ dialogos: Dialogo[] }>("dialogos.json").then((d) => d.dialogos);

export interface OpcaoRp { en: string; vai: string; quase?: string; motivo?: string }
/** `recusa`: o contrário do que foi pedido ("I don't want to move"), mesmo com a palavra-chave */
export interface NoRp { en: string; pt: string; semAudio?: boolean; opcoes?: OpcaoRp[]; livre?: { pede: string; aceita: string[]; recusa?: string[]; modelo: string; vai: string }; fim?: boolean }
export interface Roleplay { id: string; titulo: string; objetivo: string; nivel: string; voz: string; papel: string; inicio: string; nos: Record<string, NoRp> }
export const roleplays = () => json<{ roleplays: Roleplay[] }>("roleplays.json").then((d) => d.roleplays);

export interface Transformar { f: string; pede: string; r: string[]; padrao: string }
export interface Corrigir { f: string; r: string[]; padrao: string; e: string }
export interface Natural { a: string; b: string; c: "a" | "b"; e: string }
export const sistema = () => json<{ transformar: Transformar[]; corrigir: Corrigir[]; natural: Natural[] }>("sistema.json");

export interface FraseConectada { fala: string; r: string[]; reducao: string; pt: string }
export const conectada = () => json<{ frases: FraseConectada[] }>("conectada.json").then((d) => d.frases);

export interface Pergunta { id: string; nivel: string; en: string; pt: string; ajuda: string; modelo: string }
export const perguntas = () => json<{ perguntas: Pergunta[] }>("fala.json").then((d) => d.perguntas);

export interface FraseDitado { id: string; nivel: number; en: string; pt: string; enId: string; enAutor: string; ptId: string; ptAutor: string; voz: string; adaptada?: boolean; nota?: string; audio?: boolean }
/** as frases com áudio; `audio: false` espera a gravação da frase nova */
export const ditado = () => json<{ frases: FraseDitado[] }>("ditado.json").then((d) => d.frases.filter((f) => f.audio !== false));

export type PassoTrilha =
  | { tipo: "dialogo" | "roleplay" | "contraste" | "fala" | "pares"; id: string }
  | { tipo: "historia"; tema: string; nivel: string }
  | { tipo: "conectada" };
export interface Capacidade { id: string; titulo: string; nivel: string; objetivo: string; passos: PassoTrilha[] }
export const trilha = () => json<{ capacidades: Capacidade[] }>("trilha.json").then((d) => d.capacidades);

/** As frases de cada texto que tem áudio gerado (só os textos próprios; pode faltar). */
export const textosAudio = () => json<Record<string, { voz: string; frases: { p: number; t: string }[] }>>("textos-audio.json")
  .catch(() => ({} as Record<string, { voz: string; frases: { p: number; t: string }[] }>));

/** Embaralha uma cópia (Fisher-Yates). */
export function embaralhar<T>(lista: T[]): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
