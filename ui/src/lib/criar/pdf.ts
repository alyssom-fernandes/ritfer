// Ritfer: o texto de um PDF, lido neste aparelho pelo pdf.js (Apache-2.0), que só se carrega quando alguém abre um PDF.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import leitor from "pdfjs-dist/legacy/build/pdf.min.mjs?url";
import oficina from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { trazer } from "./guardados";
import { emLinhas, semRepetidos, type Pedaco } from "./paginas";

interface Pagina {
  getTextContent(): Promise<{ items: { str?: string; transform?: number[]; width?: number; height?: number }[] }>;
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: object): { promise: Promise<void> };
  cleanup(): void;
}
interface Documento { numPages: number; getPage(n: number): Promise<Pagina> }
export interface Pdf {
  paginas: number;
  /** o texto das páginas escolhidas, sem cabeçalho e número de página; `semTexto`: as que são só imagem */
  ler(quais: number[], feito: (parte: number) => void): Promise<{ texto: string; semTexto: number[] }>;
  desenhar(n: number, largura: number): Promise<HTMLCanvasElement>;
  fechar(): void;
}

export async function abrirPdf(f: Blob, feito: (parte: number) => void): Promise<Pdf> {
  await trazer([{ url: leitor, bytes: 537769 }, { url: oficina, bytes: 1327591 }], feito);
  const pdfjs = await import(/* @vite-ignore */ new URL(leitor, location.href).href) as { GlobalWorkerOptions: { workerSrc: string }; getDocument(o: object): { promise: Promise<Documento>; destroy(): Promise<void> } };
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(oficina, location.href).href;
  const abertura = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false });
  let doc: Documento;
  try { doc = await abertura.promise; }
  catch (e) { throw new Error((e as { name?: string }).name === "PasswordException" ? "ele pede senha; salve uma cópia sem senha" : "o arquivo está com defeito ou não é um PDF"); }
  const linhasDe = async (n: number) => {
    const p = await doc.getPage(n), alto = p.getViewport({ scale: 1 }).height;
    const pedacos: Pedaco[] = (await p.getTextContent()).items.filter((i) => i.str !== undefined && i.transform).map((i) => ({ t: i.str!, x: i.transform![4], y: alto - i.transform![5], l: i.width ?? 0, a: Math.abs(i.transform![3]) || i.height || 10 }));
    p.cleanup();
    return { linhas: emLinhas(pedacos), alto };
  };
  return {
    paginas: doc.numPages,
    async ler(quais, feito) {
      const lidas = [], semTexto: number[] = [];
      for (const [k, n] of quais.entries()) {
        const p = await linhasDe(n);
        if (p.linhas.reduce((s, l) => s + l.t.replace(/\s/g, "").length, 0) < 12) semTexto.push(n);
        lidas.push(p); feito((k + 1) / quais.length);
      }
      return { texto: semRepetidos(lidas), semTexto };
    },
    async desenhar(n, largura) {
      const p = await doc.getPage(n), v = p.getViewport({ scale: largura / p.getViewport({ scale: 1 }).width }), c = document.createElement("canvas");
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: v }).promise;
      p.cleanup();
      return c;
    },
    fechar: () => void abertura.destroy().catch(() => {}),
  };
}
