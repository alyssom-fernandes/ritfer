// Ritfer: a imagem e o som que entram num cartão. A foto grande é diminuída antes de guardar (1600 px no lado maior),
// e a gravação vira WAV, que toca em todo aparelho e no Anki.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo, urlMidia } from "../nucleo";

export async function base64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/** O endereço de uma mídia escrita no HTML do campo (pode vir com &amp; e %20). */
export function urlDaMidia(nome: string): string {
  const t = document.createElement("textarea");
  t.innerHTML = nome;
  try { return urlMidia(decodeURIComponent(t.value)); } catch { return urlMidia(t.value); }
}
export const ehImagem = (f: File) => /^image\/(?:png|jpe?g|webp|gif|bmp|avif|svg\+xml)$/.test(f.type) || /\.(?:png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(f.name);
const limpo = (nome: string, padrao: string) => nome.replace(/[^\w.-]+/g, "-").replace(/^[.-]+/, "") || padrao;

/** A imagem aberta para desenhar. O createImageBitmap recusa arquivo que o <img> aceita (um PNG com um defeito pequeno). */
export async function abrirImagem(f: Blob): Promise<{ fonte: CanvasImageSource; w: number; h: number; largar: () => void }> {
  const b = await createImageBitmap(f).catch(() => null);
  if (b) return { fonte: b, w: b.width, h: b.height, largar: () => b.close() };
  const i = new Image(), url = URL.createObjectURL(f);
  i.src = url;
  try { await i.decode(); } catch { await new Promise((r) => setTimeout(r)); }
  if (!i.naturalWidth) { URL.revokeObjectURL(url); throw new Error("este aparelho não abre essa imagem"); }
  return { fonte: i, w: i.naturalWidth, h: i.naturalHeight, largar: () => URL.revokeObjectURL(url) };
}
export const LADO = 1600;
/** A imagem no tamanho que o cartão usa. GIF, SVG e o que já é pequeno ficam como estão. */
export async function diminuir(f: File): Promise<File> {
  if (/gif|svg/.test(f.type)) return f;
  const b = await abrirImagem(f);
  const k = LADO / Math.max(b.w, b.h);
  if (k >= 1 && /png|jpe?g|webp/.test(f.type)) { b.largar(); return f; }
  const c = document.createElement("canvas");
  c.width = Math.round(b.w * Math.min(1, k)); c.height = Math.round(b.h * Math.min(1, k));
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b.fonte, 0, 0, c.width, c.height);
  b.largar();
  const saida = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86));
  return saida ? new File([saida], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
}
/** Guarda a imagem na coleção e devolve o HTML do campo. */
export async function guardarImagem(f: File): Promise<string> {
  const p = await diminuir(f);
  const nome = await nucleo.midiaAdicionar(limpo(p.name, "imagem.png"), await base64(p));
  return `<img src="${nome.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`;
}
export async function guardarSom(b: Blob, nome: string): Promise<string> {
  return `[sound:${await nucleo.midiaAdicionar(limpo(nome, "som.wav"), await base64(b))}]`;
}

/** O que o microfone gravou (WebM, no Chrome, que o Anki do iPhone não toca), em WAV de 16 kHz. */
export async function emWav(b: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  try {
    const lido = await ctx.decodeAudioData(await b.arrayBuffer()), taxa = 16000;
    const fora = new OfflineAudioContext(1, Math.max(1, Math.ceil(lido.duration * taxa)), taxa), fonte = fora.createBufferSource();
    fonte.buffer = lido; fonte.connect(fora.destination); fonte.start();
    return wav((await fora.startRendering()).getChannelData(0), taxa);
  } finally { void ctx.close(); }
}
export function wav(onda: Float32Array, taxa: number): Blob {
  const d = new DataView(new ArrayBuffer(44 + onda.length * 2)), txt = (em: number, t: string) => { for (let i = 0; i < t.length; i++) d.setUint8(em + i, t.charCodeAt(i)); };
  txt(0, "RIFF"); d.setUint32(4, 36 + onda.length * 2, true); txt(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, taxa, true); d.setUint32(28, taxa * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); txt(36, "data"); d.setUint32(40, onda.length * 2, true);
  onda.forEach((v, i) => d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([d.buffer], { type: "audio/wav" });
}
