// Ritfer: a fala gravada de um item, cortada do lote de áudio do pacote da língua.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Cada item do pacote traz a chave da sua fala; o índice diz em que lote ela está, onde começa e
// quanto dura. O lote (até 2 MB) vem do aparelho ou da internet, e só o trecho vai para a memória.

import type { IdLingua } from "./linguas";
import { abrir, bruto, ErroPacote, instalado } from "./pacotes";

interface Indice { lotes: string[]; f: Record<string, [number, number, number, number]> }
const GUARDA = 12;
const urls = new Map<string, string>();

/** O MP3 de uma fala; nulo quando ela não tem gravação ou o lote não pôde vir. */
export async function mp3DaFala(l: IdLingua, chave: string | undefined): Promise<Blob | null> {
  if (!chave) return null;
  try {
    const i = await abrir<Indice>(l, "falas"), x = i.f[chave];
    if (!x) return null;
    const m = (await instalado(l))!, a = m.partes.audio.find((y) => y[0] === i.lotes[x[0]]);
    return a ? (await bruto(l, a)).slice(x[1], x[1] + x[2], "audio/mpeg") : null;
  } catch { return null; }
}
/** Por que a gravação de uma fala não veio: a internet falhou, ou o arquivo não está lá. */
export async function porQueSemFala(l: IdLingua, chave: string): Promise<"rede" | "arquivo"> {
  if (navigator.onLine === false) return "rede";
  try {
    const i = await abrir<Indice>(l, "falas"), x = i.f[chave], a = x && (await instalado(l))!.partes.audio.find((y) => y[0] === i.lotes[x[0]]);
    if (a) await bruto(l, a);
    return "arquivo";
  } catch (e) { return e instanceof ErroPacote && e.motivo === "rede" ? "rede" : "arquivo"; }
}
/** O endereço de uma fala para o player. As últimas ficam prontas para repetir. */
export async function urlDaFala(l: IdLingua, chave: string | undefined): Promise<string | null> {
  const k = `${l}|${chave}`, ja = urls.get(k);
  if (ja) { urls.delete(k); urls.set(k, ja); return ja; }
  const b = await mp3DaFala(l, chave);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(k, u);
  for (const [v, x] of [...urls].slice(0, Math.max(0, urls.size - GUARDA))) { URL.revokeObjectURL(x); urls.delete(v); }
  return u;
}
/** Quanto dura a fala, em milissegundos (0: sem gravação). */
export const duracaoDaFala = async (l: IdLingua, chave: string | undefined): Promise<number> => (chave ? ((await abrir<Indice>(l, "falas").catch(() => null))?.f[chave]?.[3] ?? 0) : 0);
