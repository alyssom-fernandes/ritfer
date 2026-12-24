// Ritfer: os baralhos prontos (docs/baralhos-prontos.md): a vitrine, a prévia e o arquivo de cada um, que só se baixa
// quando a pessoa pede, e o cartão de amostra desenhado como o núcleo vai gravar (crates/ritfer-core/src/prontos.rs).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { doAcervo } from "../acervo";
import { cartoesDaNota, tipoPadrao } from "../criar/previa";

export interface Fonte { nome: string; url?: string; licenca: string; em: string }
export interface Credito { titulo: string; autor: string; licenca: string; licenca_url?: string; origem: string; mudou?: string }
export interface Pronto {
  id: string; nome: string; resumo: string; area: string;
  /** o que se digita para achar e não está no nome */
  busca: string;
  /** notas é o que se grava; cartoes, o que se estuda (o invertido e a imagem dão mais de um) */
  notas: number; cartoes: number; bytes: number;
  arquivo: string; previa: string; /** o crédito de cada imagem */ creditos?: string;
  assuntos: { nome: string; cartoes: number }[];
  amostra: { frente: string; verso: string }; capa?: string;
  fontes: Fonte[];
}
export interface Mascara { x: number; y: number; w: number; h: number; r: string }
export interface CartaoPronto {
  k: string; a?: string; tipo: "basico" | "invertido" | "lacuna" | "digitar" | "imagem";
  frente?: string; verso?: string; texto?: string; extra?: string; imagem?: string; mascaras?: Mascara[]; cabecalho?: string;
}
type Midia = Record<string, { d: string; c?: string }>;
export interface Previa { cartoes: CartaoPronto[]; midia: Midia }
export interface Arquivo extends Previa { id: string; nome: string; fontes: Fonte[]; creditos: Credito[] }

const PASTA = "/baralhos/";
export const SEM_REDE = "Sem internet, não dá para ver os cartões prontos.";
async function pedir(nome: string, sinal?: AbortSignal): Promise<Response> {
  let r: Response;
  try { r = await fetch(doAcervo(PASTA + nome), { signal: sinal, cache: nome === "indice.json" ? "no-cache" : "default" }); } catch (e) { if (sinal?.aborted) throw e; throw new Error(SEM_REDE); }
  // um endereço que não existe devolve a página do app, com 200
  if (!r.ok || !/json/.test(r.headers.get("content-type") ?? "")) throw new Error("Os cartões prontos não responderam. Tente de novo.");
  return r;
}
const guardados = new Map<string, Promise<unknown>>();
/** Uma vez por abertura do app; o que falhou se pede de novo. */
function uma<T>(nome: string, fazer: () => Promise<T>): Promise<T> {
  const g = guardados.get(nome) as Promise<T> | undefined;
  if (g) return g;
  const p = fazer();
  guardados.set(nome, p);
  p.catch(() => guardados.delete(nome));
  return p;
}
export const vitrine = (): Promise<Pronto[]> => uma("indice.json", async () => ((await (await pedir("indice.json")).json()) as { baralhos: Pronto[] }).baralhos);
export const previa = (p: Pronto): Promise<Previa> => uma(p.previa, async () => (await pedir(p.previa)).json() as Promise<Previa>);
export const creditos = (p: Pronto): Promise<Credito[]> => uma(p.creditos!, async () => (await pedir(p.creditos!)).json() as Promise<Credito[]>);
/** O baralho inteiro, com o andamento de 0 a 1. Não fica na memória: depois de posto, ele mora na coleção. */
export async function trazer(p: Pronto, andou: (parte: number) => void, sinal?: AbortSignal): Promise<Arquivo> {
  const r = await pedir(p.arquivo, sinal);
  if (!r.body) return r.json() as Promise<Arquivo>;
  const leitor = r.body.getReader(), partes: Uint8Array<ArrayBuffer>[] = [];
  for (let tem = 0; ;) {
    const { done, value } = await leitor.read().catch((e: unknown) => { if (sinal?.aborted) throw e; throw new Error("A internet caiu no meio. Tente de novo."); });
    if (done) break;
    partes.push(value); tem += value.length;
    andou(Math.min(1, tem / p.bytes));
  }
  return JSON.parse(await new Blob(partes).text()) as Arquivo;
}

const liso = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** palavras que não dizem de que matéria se trata */
const VAZIAS = new Set("a as o os e de da das do dos em na nas no nos para por com um uma prova curso estudo estudar materia aula basico basica geral".split(" "));
/** áreas inteiras: sozinhas dizem algo, mas "Direito Civil" não é a Constituição, nem "Química Orgânica" os elementos */
const AMPLAS = new Set("direito lei leis historia geografia biologia quimica matematica fisica exatas humanas teoria musica arte medicina enfermagem saude ciencias enem concurso oab vestibular mundo brasil paises cidades".split(" "));
/** Os prontos sobre o que a pessoa escreveu, do que mais combina para o que menos. */
export function achar(lista: Pronto[], texto: string): Pronto[] {
  const procura = liso(texto).split(/[^a-z0-9]+/).filter((t) => t.length > 2 && !VAZIAS.has(t));
  if (!procura.length) return [];
  const pontos = (p: Pronto) => {
    const onde: [string, number][] = [[p.nome, 4], [p.area, 3], [p.busca, 3], [p.assuntos.map((a) => a.nome).join(" "), 1]];
    // o começo da palavra basta ("constitu"), nos dois sentidos: "bandeiras" acha "bandeira"
    const cada = procura.map((q) => Math.max(0, ...onde.map(([t, v]) => (liso(t).split(/[^a-z0-9]+/).some((x) => x.startsWith(q) || (x.length > 4 && q.startsWith(x))) ? v : 0))))
      // "História do Brasil" não são os quadros do Brasil: palavra ampla não vale pelo nome de um assunto
      .map((n, i) => (n === 1 && AMPLAS.has(procura[i]) ? 0 : n));
    if (cada.includes(0) && !cada.some((n, i) => n > 0 && !AMPLAS.has(procura[i]))) return 0;
    return cada.reduce((s, n) => s + n, 0);
  };
  return lista.map((p) => [p, pontos(p)] as const).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([p]) => p);
}

const aspas = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const TIPO_DE: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };
/** O primeiro cartão da nota, frente e verso, igual ao que o núcleo grava. */
export function lados(c: CartaoPronto, midia: Midia): { frente: string; verso: string; css: string; digitar: boolean } {
  const m = c.imagem ? midia[c.imagem] : undefined;
  const img = m && c.imagem ? `<img src="data:${TIPO_DE[c.imagem.split(".").pop()!]};base64,${m.d}" alt="Imagem da pergunta"${m.c ? ` title="${aspas(m.c)}"` : ""}>` : "";
  if (c.tipo === "imagem") {
    const desenho = (classe: string) => `${c.cabecalho ? `<div>${c.cabecalho}</div>` : ""}<div style="display: none">${(c.mascaras ?? []).map((x, i) => `<div class="${i ? "cloze-inactive" : classe}" data-shape="rect" data-left="${x.x}" data-top="${x.y}" data-width="${x.w}" data-height="${x.h}" data-text="${aspas(x.r)}" data-occludeinactive="1"></div>`).join("")}</div><div id="image-occlusion-container">${img}</div>`;
    return { frente: desenho("cloze"), verso: desenho("cloze-highlight") + (c.extra ? `<div>${c.extra}</div>` : ""), css: tipoPadrao(0, ["a", "b"]).css, digitar: false };
  }
  const tipo = tipoPadrao({ basico: 0, invertido: 1, digitar: 3, lacuna: 4 }[c.tipo], ["Frente", "Verso"]);
  const valores = c.tipo === "lacuna" ? [c.texto ?? "", c.extra ?? ""]
    : [img ? `${img}<br>${c.frente ?? ""}` : c.frente ?? "", c.extra ? `${c.verso ?? ""}<br><small>${c.extra}</small>` : c.verso ?? ""];
  const [x] = cartoesDaNota(tipo, valores);
  return { frente: x.frente, verso: x.verso, css: tipo.css, digitar: x.digitar };
}

/** Quantos dias até o último cartão novo aparecer. */
export const diasDe = (cartoes: number, porDia: number): number => Math.ceil(cartoes / porDia);
export const tamanho = (bytes: number): string => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`);
