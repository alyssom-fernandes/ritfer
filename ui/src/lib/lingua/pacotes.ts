// Ritfer: baixar, conferir, guardar, abrir e remover o pacote de uma língua (docs/pacote-de-lingua.md).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O pacote só vem quando a pessoa escolhe a língua, e fica no cache "ritfer-audio-v1", que nenhuma
// troca de versão do app apaga. Cada arquivo tem o resumo do conteúdo no nome: o que não mudou não se
// baixa de novo, o que parou no meio continua do que falta, e o manifesto guardado só troca quando
// tudo o que ele cita já está no aparelho. Aqui não há nada da pessoa: remover um pacote não toca em
// cartões, palavras nem gravações.

import { doAcervo } from "../acervo";
import { colecao } from "../mudancas";
import type { IdLingua } from "./linguas";

/** nome, bytes a baixar, bytes depois de aberto, resumo */
export type Arquivo = [string, number, number, string];
export type Parte = "base" | "frases" | "audio";
export interface Manifesto {
  formato: number; lingua: IdLingua; nome: string; propria: string; regiao: string; escrita: string; versao: string; niveis: string[];
  contagens: Record<string, number>;
  exercicios: { ex: string; titulo: string; motor: string; frente: string; como: string; /** duas amostras, para a lista */ exemplo?: string }[];
  vozes: Record<string, { nome: string; genero: "f" | "m"; motor: string; licenca: string }>;
  /** nome lógico (textos, pratica, dicionario…) → arquivo */
  arquivos: Record<string, string>;
  partes: Record<Parte, Arquivo[]>;
  fontes: { nome: string; url: string; licenca: string; usa: string; versao?: string }[];
}
/** uma linha de /pacotes/linguas.json: as línguas prontas, com o tamanho medido de cada parte */
export interface Disponivel { lingua: IdLingua; nome: string; propria: string; regiao: string; versao: string; bytes: Record<Parte, number>; contagens: Record<string, number> }

export const CACHE = "ritfer-audio-v1";
const BASE = "/pacotes/";
const AO_MESMO_TEMPO = 3;

/** O que deu errado, em palavras de quem usa. `motivo`: rede, espaço, defeito ou fora do ar. */
export class ErroPacote extends Error {
  motivo: "rede" | "espaco" | "defeito" | "fora" | "parou";
  constructor(motivo: ErroPacote["motivo"], detalhe = "") {
    super({ rede: "A internet caiu. O que já baixou fica guardado.", espaco: "O aparelho está sem espaço para este pacote.", defeito: "Um arquivo chegou com defeito. Tente de novo.", fora: "Este pacote não está no ar agora.", parou: "O download parou. O que já baixou fica guardado." }[motivo] + (detalhe ? ` (${detalhe})` : ""));
    this.name = "ErroPacote";
    this.motivo = motivo;
  }
}
const emErro = (e: unknown): ErroPacote => (e instanceof ErroPacote ? e : (e as Error)?.name === "AbortError" ? new ErroPacote("parou") : /quota/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`) ? new ErroPacote("espaco") : new ErroPacote("rede"));

const abrirCache = () => caches.open(CACHE);
const endereco = (l: IdLingua, arq: string) => `${BASE}${l}/${arq}`;

async function buscar(url: string, sinal?: AbortSignal): Promise<Response> {
  let r: Response;
  try { r = await fetch(doAcervo(url), { cache: "no-store", signal: sinal }); } catch (e) { throw emErro(e); }
  // no Cloudflare, o que não existe volta como a página do app, com 200
  if (r.status !== 200 || /^text\/html/i.test(r.headers.get("Content-Type") ?? "")) throw new ErroPacote("fora");
  return r;
}
async function resumo(b: ArrayBuffer): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b)).slice(0, 6)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** Baixa um arquivo do pacote e só devolve se for ele mesmo, inteiro. */
async function baixarArquivo(l: IdLingua, [nome, tam, , sha]: Arquivo, sinal?: AbortSignal): Promise<ArrayBuffer> {
  const r = await buscar(endereco(l, nome), sinal);
  let b: ArrayBuffer;
  try { b = await r.arrayBuffer(); } catch (e) { throw emErro(e); }
  const s = await resumo(b);
  if (b.byteLength !== tam || (s && s !== sha)) throw new ErroPacote("defeito", nome);
  return b;
}

const lerJson = async <T>(c: Cache, url: string): Promise<T | null> => { try { const r = await c.match(url); return r ? ((await r.json()) as T) : null; } catch { return null; } };
const porJson = (c: Cache, url: string, v: unknown) => c.put(url, new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } }));

/** As línguas prontas para baixar. Sem internet, a última lista vista. */
export async function disponiveis(): Promise<Disponivel[]> {
  const url = BASE + "linguas.json";
  try {
    const v = (await (await buscar(url)).json()) as Disponivel[];
    void abrirCache().then((c) => porJson(c, url, v)).catch(() => {});
    return v;
  } catch { return (await abrirCache().then((c) => lerJson<Disponivel[]>(c, url)).catch(() => null)) ?? []; }
}

/** O manifesto do que está no aparelho; nulo quando a língua não foi baixada. */
export const instalado = async (l: IdLingua): Promise<Manifesto | null> => lerJson<Manifesto>(await abrirCache(), endereco(l, "manifesto.json"));
/** As fontes de uma língua, também da que não está no aparelho (aí, com internet). */
export const fontesDe = async (l: IdLingua): Promise<Manifesto["fontes"]> => ((await instalado(l)) ?? ((await (await buscar(endereco(l, "manifesto.json"))).json()) as Manifesto)).fontes;
const nomesGuardados = async (c: Cache, l: IdLingua): Promise<Set<string>> => {
  const p = `${BASE}${l}/`;
  return new Set((await c.keys()).map((r) => new URL(r.url, "http://x").pathname).filter((x) => x.startsWith(p)).map((x) => x.slice(p.length)));
};

export interface Situacao { manifesto: Manifesto | null; partes: Record<Parte, { tem: number; total: number }>; /** bytes no aparelho */ ocupa: number }
export async function situacao(l: IdLingua, manifesto?: Manifesto | null): Promise<Situacao> {
  const c = await abrirCache(), m = manifesto ?? (await instalado(l)), tem = await nomesGuardados(c, l);
  const partes = Object.fromEntries((["base", "frases", "audio"] as Parte[]).map((p) => {
    const l2 = m?.partes[p] ?? [];
    return [p, { tem: l2.filter((a) => tem.has(a[0])).reduce((s, a) => s + a[1], 0), total: l2.reduce((s, a) => s + a[1], 0) }];
  })) as Situacao["partes"];
  return { manifesto: m, partes, ocupa: Object.values(partes).reduce((s, p) => s + p.tem, 0) };
}

/** Baixa as partes pedidas (e atualiza o que já havia). `andar` recebe os bytes prontos e o total. */
export async function baixar(l: IdLingua, partes: Parte[], andar?: (feitos: number, total: number) => void, sinal?: AbortSignal): Promise<Manifesto> {
  const c = await abrirCache();
  const m = (await (await buscar(endereco(l, "manifesto.json"), sinal)).json()) as Manifesto;
  if (m.formato !== 1) throw new ErroPacote("fora", "este pacote pede uma versão mais nova do app");
  const antes = await instalado(l), tem = await nomesGuardados(c, l);
  // o que já era completo continua completo na versão nova
  const completas = new Set<Parte>(partes);
  if (antes) for (const p of ["base", "frases", "audio"] as Parte[]) if (antes.partes[p].length && antes.partes[p].every((a) => tem.has(a[0]))) completas.add(p);
  completas.add("base");
  const lista = [...completas].flatMap((p) => m.partes[p]);
  const falta = lista.filter((a) => !tem.has(a[0])), total = lista.reduce((s, a) => s + a[1], 0);
  let feitos = total - falta.reduce((s, a) => s + a[1], 0);
  andar?.(feitos, total);
  const e = await navigator.storage?.estimate?.().catch(() => null);
  if (e?.quota && e.quota - (e.usage ?? 0) < (total - feitos) * 1.05) throw new ErroPacote("espaco");
  void navigator.storage?.persist?.().catch(() => {});
  const fila = [...falta];
  let erro: ErroPacote | null = null;
  const trabalhar = async () => {
    while (fila.length && !erro) {
      const a = fila.shift()!;
      try {
        const b = await baixarArquivo(l, a, sinal);
        await c.put(endereco(l, a[0]), new Response(b, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(b.byteLength) } }));
        andar?.((feitos += a[1]), total);
      } catch (x) { erro ??= emErro(x); }
    }
  };
  await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, trabalhar));
  if (erro) throw erro;
  await porJson(c, endereco(l, "manifesto.json"), m);
  abertos.delete(l);
  colecao.mudancas++; // o Hoje guardado não conhecia esta língua
  // só agora sai o que a versão nova não usa
  const usa = new Set([...Object.values(m.partes).flat().map((a) => a[0]), "manifesto.json"]);
  await Promise.all([...(await nomesGuardados(c, l))].filter((n) => !usa.has(n)).map((n) => c.delete(endereco(l, n))));
  return m;
}

/** Tira do aparelho a língua inteira ou só uma parte (o áudio, por exemplo). */
export async function remover(l: IdLingua, partes?: Parte[]): Promise<void> {
  const c = await abrirCache(), m = await instalado(l);
  const nomes = partes && m ? partes.flatMap((p) => m.partes[p].map((a) => a[0])) : [...(await nomesGuardados(c, l))];
  // o manifesto sai primeiro: se parar no meio, a língua não fica "instalada" sem os arquivos
  if (!partes) { await c.delete(endereco(l, "manifesto.json")); abertos.delete(l); }
  await Promise.all(nomes.map((n) => c.delete(endereco(l, n))));
  colecao.mudancas++;
}

/** Há uma versão nova no ar? Sem internet, não se sabe: falso. */
export async function temVersaoNova(l: IdLingua): Promise<boolean> {
  const aqui = await instalado(l);
  if (!aqui) return false;
  return (await disponiveis()).some((d) => d.lingua === l && d.versao !== aqui.versao);
}

const abertos = new Map<IdLingua, Map<string, Promise<unknown>>>();
/** Um arquivo do pacote, do aparelho ou, se faltar, da internet (e aí fica guardado). */
export async function bruto(l: IdLingua, a: Arquivo): Promise<Blob> {
  const c = await abrirCache(), url = endereco(l, a[0]), r = await c.match(url);
  if (r) return r.blob();
  const b = await baixarArquivo(l, a);
  void c.put(url, new Response(b, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(b.byteLength) } })).catch(() => {});
  return new Blob([b]);
}
/** Abre um arquivo de dados pelo nome lógico ("textos", "dicionario"…), uma vez por versão. */
export async function abrir<T>(l: IdLingua, nome: string, ler: (texto: string) => T = JSON.parse): Promise<T> {
  const m = await instalado(l);
  if (!m) throw new ErroPacote("fora", "a língua não foi baixada");
  const meus = abertos.get(l) ?? abertos.set(l, new Map()).get(l)!, k = m.versao + nome;
  let p = meus.get(k) as Promise<T> | undefined;
  if (!p) {
    p = (async () => {
      const arq = m.arquivos[nome], a = Object.values(m.partes).flat().find((x) => x[0] === arq);
      if (!a) throw new ErroPacote("fora", nome);
      const b = await bruto(l, a);
      return ler(await new Response(b.stream().pipeThrough(new DecompressionStream("gzip"))).text());
    })();
    meus.set(k, p);
    p.catch(() => meus.delete(k));
  }
  return p;
}
/** Solta da memória os dados das outras línguas (o dicionário aberto pesa no celular). */
export const soltarOutras = (l: IdLingua) => { for (const x of [...abertos.keys()]) if (x !== l) abertos.delete(x); };
