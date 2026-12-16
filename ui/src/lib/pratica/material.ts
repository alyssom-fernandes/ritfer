// Ritfer: ler o material da pessoa (texto, .txt, .srt/.vtt e EPUB) no próprio aparelho.
// O EPUB é um zip: o leitor abaixo acha o diretório central, descompacta com o
// DecompressionStream do navegador ("deflate-raw") e segue a ordem de leitura (spine) do OPF.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { lerLegenda } from "./legendas";

export interface Parte { titulo: string; texto: string; palavras: number }

async function descompactar(dados: Uint8Array, metodo: number): Promise<Uint8Array> {
  if (metodo === 0) return dados;
  if (metodo !== 8) throw new Error("o EPUB usa uma compressão que o app não lê");
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Os arquivos de um zip: nome → função que devolve o conteúdo. */
export function abrirZip(buf: ArrayBuffer): Map<string, () => Promise<Uint8Array>> {
  const v = new DataView(buf), b = new Uint8Array(buf);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error("o arquivo não é um EPUB (zip) válido");
  const total = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  const out = new Map<string, () => Promise<Uint8Array>>();
  for (let n = 0; n < total; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true);
    const lenNome = v.getUint16(p + 28, true), lenExtra = v.getUint16(p + 30, true), lenCom = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    // alguns compactadores do Windows gravam o caminho com barra invertida
    const nome = dec.decode(b.subarray(p + 46, p + 46 + lenNome)).replace(/\\/g, "/");
    out.set(nome, () => {
      const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      return descompactar(b.subarray(ini, ini + tam), metodo);
    });
    p += 46 + lenNome + lenExtra + lenCom;
  }
  return out;
}

function textoDoHtml(html: string): { titulo: string; texto: string } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, nav, aside").forEach((x) => x.remove());
  const titulo = (doc.body.querySelector("h1, h2, h3") ?? doc.querySelector("title"))?.textContent?.trim() ?? "";
  const blocos = [...doc.body.querySelectorAll("p, h1, h2, h3, h4, li, blockquote, div:not(:has(p, div))")]
    .map((x) => x.textContent?.replace(/\s+/g, " ").trim() ?? "").filter(Boolean);
  const texto = (blocos.length ? blocos : [doc.body.textContent ?? ""]).join("\n\n");
  return { titulo, texto };
}

/** As partes (capítulos) de um EPUB, na ordem de leitura. */
export async function lerEpub(buf: ArrayBuffer): Promise<Parte[]> {
  const zip = abrirZip(buf);
  const ler = async (nome: string) => new TextDecoder().decode(await zip.get(nome)!());
  if (!zip.has("META-INF/container.xml")) throw new Error("o arquivo não tem a estrutura de um EPUB");
  const container = await ler("META-INF/container.xml");
  const opfCaminho = container.match(/full-path="([^"]+)"/)?.[1];
  if (!opfCaminho || !zip.has(opfCaminho)) throw new Error("o EPUB não tem o índice (OPF)");
  const base = opfCaminho.includes("/") ? opfCaminho.slice(0, opfCaminho.lastIndexOf("/") + 1) : "";
  const opf = new DOMParser().parseFromString(await ler(opfCaminho), "application/xml");
  const itens = new Map([...opf.querySelectorAll("manifest > item")].map((i) => [i.getAttribute("id"), i.getAttribute("href")]));
  const ordem = [...opf.querySelectorAll("spine > itemref")].map((r) => itens.get(r.getAttribute("idref")))
    .filter((h): h is string => !!h).map((h) => decodeURIComponent(base + h.split("#")[0]));
  const partes: Parte[] = [];
  for (const caminho of ordem) {
    if (!zip.has(caminho)) continue;
    const { titulo, texto } = textoDoHtml(await ler(caminho));
    const palavras = texto.split(/\s+/).filter(Boolean).length;
    if (palavras >= 40) partes.push({ titulo: titulo || `Parte ${partes.length + 1}`, texto, palavras });
  }
  return partes;
}

/** Um arquivo do usuário vira uma ou mais partes de texto. */
export async function lerArquivo(f: File): Promise<Parte[]> {
  const nome = f.name.toLowerCase();
  if (nome.endsWith(".epub")) return lerEpub(await f.arrayBuffer());
  const bruto = await f.text();
  const texto = nome.endsWith(".srt") || nome.endsWith(".vtt") ? lerLegenda(bruto).map((x) => x.texto).join(" ") : bruto;
  return [{ titulo: f.name, texto: texto.trim(), palavras: texto.split(/\s+/).filter(Boolean).length }];
}
