// Ritfer: as peças grandes que só alguns usam (o leitor de foto, o de PDF). São do próprio app, baixam na primeira vez que
// se usa e ficam no aparelho: o cache é o dos sons das línguas, que sobrevive às versões novas do app, e o service worker
// já responde por ele. Sem armazenamento (ou no app do Windows, que as traz consigo), vale o que vier da rede.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { CACHE } from "../lingua/pacotes";
import { emTauri } from "../nucleo";

const abrir = () => (typeof caches === "undefined" ? Promise.resolve(null) : caches.open(CACHE).catch(() => null));

/** já está tudo no aparelho? */
export async function noAparelho(urls: string[]): Promise<boolean> {
  if (emTauri) return true;
  if (typeof caches === "undefined") return false;
  return (await Promise.all(urls.map((u) => caches.match(u).catch(() => undefined)))).every(Boolean);
}
/** Traz o que falta. `feito`: de 0 a 1, pelo tamanho conhecido de cada um. */
export async function trazer(l: { url: string; bytes: number }[], feito: (parte: number) => void): Promise<void> {
  const total = l.reduce((s, x) => s + x.bytes, 0), c = await abrir();
  let lidos = 0;
  for (const x of l) {
    const ate = lidos + x.bytes;
    if (!(typeof caches !== "undefined" && (await caches.match(x.url).catch(() => undefined)))) {
      const r = await fetch(x.url);
      if (!r.ok || !r.body) throw new Error("não deu para baixar; veja a internet");
      const partes: Uint8Array<ArrayBuffer>[] = [], leitor = r.body.getReader();
      for (;;) { const { done, value } = await leitor.read(); if (done) break; partes.push(value as Uint8Array<ArrayBuffer>); lidos += value.length; feito(Math.min(lidos, ate) / total); }
      const cabecalhos = new Headers(r.headers); cabecalhos.delete("content-encoding"); cabecalhos.delete("content-length");
      await c?.put(x.url, new Response(new Blob(partes), { status: 200, headers: cabecalhos })).catch(() => {});
    }
    lidos = ate; feito(lidos / total);
  }
}
export const megas = (bytes: number) => `${(bytes / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
