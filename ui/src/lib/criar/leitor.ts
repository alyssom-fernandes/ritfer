// Ritfer: ler o texto de uma foto, neste aparelho. O leitor é o Tesseract (Apache-2.0), em português, servido pelo próprio
// app: a foto não vai a lugar nenhum. Só se baixa quando a pessoa pede.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import lingua from "@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz?url";
import motor from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import chamada from "tesseract.js/dist/tesseract.esm.min.js?url";
import oficina from "tesseract.js/dist/worker.min.js?url";
import { noAparelho, trazer } from "./guardados";
import { abrirImagem } from "./midia";

/** os tamanhos dos arquivos instalados (conferidos em propor.teste.mjs) */
export const PECAS = [{ url: chamada, bytes: 63220 }, { url: oficina, bytes: 111307 }, { url: motor, bytes: 3899472 }, { url: lingua, bytes: 1392239 }];
export const TAMANHO = PECAS.reduce((s, x) => s + x.bytes, 0);
export const temLeitor = () => noAparelho(PECAS.map((x) => x.url));
export const trazerLeitor = (feito: (parte: number) => void) => trazer(PECAS, feito);

interface Trabalhador {
  recognize(i: HTMLCanvasElement, o?: object, s?: object): Promise<{ data: { text: string; confidence: number; blocks: Bloco[] | null } }>;
  terminate(): Promise<unknown>;
}
interface Linha { text: string; confidence: number; bbox: { x0: number; x1: number; y0: number; y1: number } }
interface Bloco { paragraphs: { lines: Linha[] }[] }
let vivo: Promise<Trabalhador> | null = null;
let andamento: (p: number) => void = () => {};
let sossego: ReturnType<typeof setTimeout> | undefined;

async function abrir(): Promise<Trabalhador> {
  const { default: T } = await import(/* @vite-ignore */ new URL(chamada, location.href).href) as { default: { createWorker: (l: string, oem: number, o: object) => Promise<Trabalhador> } };
  const inteiro = (u: string) => new URL(u, location.href).href;
  // o Tesseract monta "langPath/por.traineddata.gz": com o "#", o que ele acrescenta fica de fora do endereço pedido, e vale o
  // arquivo do app, com o nome que ele tiver. (Entregar os dados prontos não serve: a versão 7 os usa como nome da língua.)
  return new Promise((certo, ruim) => T.createWorker("por", 1, {
    workerPath: inteiro(oficina), corePath: inteiro(motor), langPath: `${inteiro(lingua)}#`, workerBlobURL: false, cacheMethod: "none",
    errorHandler: (e: unknown) => ruim(new Error(`o leitor não abriu (${e})`)),
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") andamento(m.progress); },
  }).then(certo, ruim));
}
/** O texto de uma imagem, com os parágrafos separados. `certeza`: de 0 a 100, a do próprio leitor. */
export async function lerImagem(imagem: Blob | HTMLCanvasElement, feito: (parte: number) => void): Promise<{ texto: string; certeza: number }> {
  clearTimeout(sossego);
  andamento = feito;
  vivo ??= abrir().catch((e) => { vivo = null; throw e; });
  const t = await vivo, { data } = await t.recognize(imagem instanceof Blob ? await preparar(imagem) : imagem, {}, { text: true, blocks: true });
  // o motor ocupa a memória do aparelho: parado um minuto, sai
  sossego = setTimeout(() => { void vivo?.then((x) => x.terminate()); vivo = null; }, 60_000);
  const paragrafos = (data.blocks ?? []).flatMap((b) => b.paragraphs.map((p) => p.lines.filter((l) => l.confidence > 35 && /[\p{L}\p{N}]/u.test(l.text)).map((l) => l.text.trim()).join("\n"))).filter(Boolean);
  return { texto: (paragrafos.length ? paragrafos.join("\n\n") : data.text).replace(/[|¦](?=\s)/g, "").trim(), certeza: data.confidence };
}
/** A foto de pé, em cinza e num tamanho bom de ler: letra pequena cresce, foto enorme diminui. */
async function preparar(b: Blob): Promise<HTMLCanvasElement> {
  const i = await abrirImagem(b), maior = Math.max(i.w, i.h), k = maior > 2600 ? 2600 / maior : maior < 1300 ? Math.min(2.2, 1700 / maior) : 1;
  const c = document.createElement("canvas"); c.width = Math.round(i.w * k); c.height = Math.round(i.h * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.filter = "grayscale(1)"; x.imageSmoothingQuality = "high";
  x.drawImage(i.fonte, 0, 0, c.width, c.height); i.largar();
  return c;
}
