// Ritfer: a lição pronta, de uns cinco minutos. Aqui se escolhem os itens e a ordem deles; a tela é a
// LicaoPronta.svelte. Sem Svelte e sem DOM: prova em licao.teste.mjs.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uma lição gira em torno de uma capacidade da trilha e de um trecho só: aquecer com o que já escapou, ouvir e
// entender o trecho, montar frases dele, notar a gramática da capacidade, falar e fechar com o item mais fraco,
// agora digitado. De uma lição para a outra a fonte muda (o diálogo, um texto, a situação, o outro contraste),
// e cada resposta fica gravada como no exercício de origem: a trilha anda sem regra nova.

import type { Capacidade, Contraste, Dialogo, ItemEscolha, ItemEscrita, Nivel, Pergunta, PerguntaLida, Proprio, Situacao, Texto } from "../lingua/conteudo";
import { completar, NADA } from "../lingua/conteudo";
import { escolherItens, itensDe, misturar, sorteio, vozesDoPar, type GrupoPares, type Item, type ItemEscolhaP, type Visto } from "../lingua/exercicios/rodada";
import { letrasDaVez, type Le } from "../lingua/letras";
import type { Evento, TipoPratica } from "./armazem";
import { chaveContraste } from "./conteudo";
import { feito, type EstadoPasso } from "./dominio";
import { itemDoProprio, tipoDoProprio } from "./proprios";

export type Bloco = "aquecer" | "letras" | "ouvir" | "montar" | "notar" | "falar" | "fechar";
export interface FalaLicao { t: string; pt: string; a?: string; q?: string }
/** O que se digita: a palavra que falta na frase, ou a frase inteira que se ouviu. */
export interface ItemEscrever { id: string; modo: "lacuna" | "ditado"; f?: string; t: string; pt: string; r: string[]; e?: string; a?: string }
/** Onde a resposta fica gravada: o mesmo tipo e item do exercício de origem. */
export interface Registro { tipo: TipoPratica; item: string; nivel?: Nivel }
interface Base { id: string; bloco: Bloco; reg?: Registro; /** a instrução, numa linha */ como?: string }
export type PassoLicao = Base & (
  | { tela: "ouvir"; falas: FalaLicao[] }
  | { tela: "item"; x: Item }
  | { tela: "escrever"; x: ItemEscrever }
  /** uma letra do japonês (Kana.svelte) ou um kanji (Kanji.svelte) */
  | { tela: "letra"; x: ItemEscrita; nova: boolean }
  | { tela: "repetir"; x: FalaLicao }
  | { tela: "responder"; pergunta: string }
  | { tela: "situacao"; situacao: string }
  /** decidido na hora, pelo que mais escapou */
  | { tela: "fechar" });
export interface Fonte { tipo: "dialogo" | "texto"; id: string; titulo: string; /** o título está na língua */ naLingua: boolean; /** quanto do diálogo ou do texto entrou, de 0 a 1 */ parte: number }
export interface Licao { id: string; dia: string; capacidade: string; nivel: Nivel; titulo: string; consigo: string; /** qual lição desta capacidade, a partir de 1 */ vez: number; fonte: Fonte; passos: PassoLicao[] }

export interface Material { capacidades: Capacidade[]; contrastes: Contraste[]; dialogos: Dialogo[]; situacoes: Situacao[]; perguntas: Pergunta[]; proprios: Proprio[]; textos: Texto[] }
export interface Passado { /** em ordem de data */ eventos: Evento[]; estados: Map<string, EstadoPasso[]>; nivel?: Nivel; /** japonês: o que a pessoa já lê */ le?: Le | null }
export interface Pedido {
  lingua: string; /** o dia do app, AAAA-MM-DD */ dia: string; capacidade?: string;
  /** a frase em palavras, com a pontuação presa a elas */ cortar?: (t: string) => string[];
}

const ORDEM: Nivel[] = ["A1", "A2", "B1", "B2"];
const DIA = 86_400_000;
/** depois de três lições a trilha segue, e o que ficou por firmar volta nos aquecimentos */
export const LICOES_POR_CAPACIDADE = 3;
const JANELA: Record<Nivel, number> = { A1: 6, A2: 7, B1: 8, B2: 8 };
const MAIOR_JANELA = 8, PECAS = 7;
const A_MAIS: Record<Nivel, number> = { A1: 1, A2: 2, B1: 2, B2: 2 };

export const licoesDe = (eventos: Evento[]) => eventos.filter((e) => e.tipo === "licao-pronta");

/** A capacidade da próxima lição: a primeira, a partir do nível da pessoa, com menos de três lições e ainda não
 *  firme. Depois de duas seguidas na mesma, entra a seguinte, e a terceira vem mais tarde. */
export function capacidadeDaVez(caps: Capacidade[], h: Passado): Capacidade | null {
  if (!caps.length) return null;
  const feitas = licoesDe(h.eventos).map((e) => e.item), n = (c: Capacidade) => feitas.filter((x) => x === c.id).length;
  const firme = (c: Capacidade) => { const e = h.estados.get(c.id) ?? []; return c.passos.length > 0 && c.passos.every((_, k) => feito(e[k])); };
  const ini = Math.max(0, caps.findIndex((c) => ORDEM.indexOf(c.nivel) >= ORDEM.indexOf(h.nivel ?? "A1")));
  const ordem = [...caps.slice(ini), ...caps.slice(0, ini)];
  const abertas = ordem.filter((c) => !firme(c) && n(c) < LICOES_POR_CAPACIDADE);
  if (abertas.length > 1 && feitas.at(-1) === abertas[0].id && feitas.at(-2) === abertas[0].id) return abertas[1];
  if (abertas.length) return abertas[0];
  // a trilha inteira já teve as suas lições: volta a que ficou menos firme; no empate, a de menos lições
  const falta = (c: Capacidade) => { const e = h.estados.get(c.id) ?? []; return c.passos.filter((_, k) => !feito(e[k])).length; };
  return [...ordem].sort((a, b) => falta(b) - falta(a) || n(a) - n(b))[0];
}

/** A melhor janela de falas seguidas: a que tem mais perguntas; no empate, a menor e a que começa antes. */
export function janela(total: number, onde: number[], tamanho: number, inicios: number[]): [number, number] {
  if (total <= tamanho + 2) return [0, total];
  let melhor: [number, number, number] = [inicios[0] ?? 0, Math.min(total, (inicios[0] ?? 0) + tamanho), -1];
  for (let t = tamanho; t <= MAIOR_JANELA; t++) for (const i of inicios) {
    if (i + Math.min(4, t) > total) continue;
    const f = Math.min(total, i + t), n = Math.min(2, onde.filter((o) => o >= i && o < f).length);
    if (n > melhor[2]) melhor = [i, f, n];
  }
  return [melhor[0], melhor[1]];
}

interface Trecho { fonte: Fonte; falas: (FalaLicao & { k: number })[]; perguntas: PerguntaLida[]; eu?: string }
/** `usos`: quantas lições já saíram daqui; cada uma pega outra parte, enquanto houver */
function trechoDe(x: { d: Dialogo } | { t: Texto }, nivel: Nivel, usos: number): Trecho {
  const dial = "d" in x, falas: FalaLicao[] = dial ? x.d.falas.map((f) => ({ t: f.t, pt: f.pt, a: f.a, q: x.d.nomes[f.q] ?? f.q })) : x.t.paragrafos.flatMap((p) => p.f.map(([t, pt, a]) => ({ t, pt, a, q: p.q })));
  const ps = ((dial ? (x.d as Dialogo & { perguntas?: PerguntaLida[] }).perguntas : x.t.perguntas) ?? []).filter((p) => p.onde !== undefined && p.onde < falas.length);
  let inicios = falas.map((_, k) => k);
  if (!dial) { inicios = []; let n = 0; for (const p of x.t.paragrafos) { inicios.push(n); n += p.f.length; } }
  let livres = inicios, [de, ate] = janela(falas.length, ps.map((p) => p.onde!), JANELA[nivel], livres);
  for (let n = 0; n < usos; n++) {
    const fora = (l: number[]) => l.filter((k) => (k >= ate || k + JANELA[nivel] <= de) && k + 4 <= falas.length);
    // sem começo de parágrafo livre, vale qualquer frase; se já saiu tudo, começa de novo
    livres = [fora(livres), fora(falas.map((_, k) => k)), inicios].find((l) => l.length)!;
    [de, ate] = janela(falas.length, ps.map((p) => p.onde!), JANELA[nivel], livres);
  }
  // a do assunto por último: ela é do texto inteiro
  const dentro = ps.filter((p) => p.onde! >= de && p.onde! < ate).sort((a, b) => Number(a.tipo === "assunto") - Number(b.tipo === "assunto")).slice(0, 2);
  return {
    fonte: { tipo: dial ? "dialogo" : "texto", id: dial ? x.d.id : x.t.id, titulo: dial ? x.d.titulo : x.t.titulo_pt || x.t.titulo, naLingua: !dial && !x.t.titulo_pt, parte: (ate - de) / falas.length },
    falas: falas.slice(de, ate).map((f, k) => ({ ...f, k: de + k })), eu: dial ? x.d.nomes[x.d.eu] ?? x.d.eu : undefined,
    perguntas: dentro.map((p) => ({ ...p, onde: p.onde! - de })).sort((a, b) => a.onde! - b.onde!),
  };
}

const separar = (t: string) => t.split(/\s+/).filter(Boolean);
/** saudação e assunto de carta ("Dear Ms. Reed,", "Subject: …") se ouvem, mas não são frase para montar ou dizer */
const inteira = (t: string) => !/[,:;]$/.test(t.trim()) && !/^\p{L}+\s?:/u.test(t);
/** A frase em até sete peças: as palavras vizinhas mais curtas andam juntas, sem atravessar um ponto. */
export function pecasDe(palavras: string[], maximo = PECAS, junto = " "): string[] {
  const p = [...palavras];
  while (p.length > maximo) {
    let onde = -1, menor = Infinity;
    for (let k = 0; k + 1 < p.length; k++) { const n = p[k].length + p[k + 1].length; if (!/[.!?…。！？]["”»']?$/.test(p[k]) && n < menor) { menor = n; onde = k; } }
    if (onde < 0) break;
    p.splice(onde, 2, p[onde] + junto + p[onde + 1]);
  }
  return p;
}
const limpa = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const raiz = (w: string) => limpa(w).toLowerCase();

/** O histórico de cada item, pela chave "tipo|item". */
function vistosDe(eventos: Evento[]): Map<string, Visto & { ultimo: boolean }> {
  const m = new Map<string, Visto & { ultimo: boolean }>();
  for (const e of eventos) {
    const k = `${e.tipo}|${e.item}`, v = m.get(k) ?? { n: 0, certas: 0, em: 0, ultimo: true };
    m.set(k, { n: v.n + 1, certas: v.certas + (e.ok ? 1 : 0), em: e.em, ultimo: e.ok });
  }
  return m;
}
const semente = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h | 0; };

const passoDoContraste = (c: Contraste, x: ItemEscolha, bloco: Bloco, como: string): PassoLicao => {
  const item = chaveContraste(c, x);
  return { id: `${bloco}:${item}`, bloco, tela: "item", como, reg: { tipo: "contraste", item }, x: { ...x, id: item, motor: "escolha" } as ItemEscolhaP };
};

export function montarLicao(m: Material, h: Passado, p: Pedido): Licao | null {
  const c = (p.capacidade && m.capacidades.find((x) => x.id === p.capacidade)) || capacidadeDaVez(m.capacidades, h);
  if (!c) return null;
  const antes = licoesDe(h.eventos), daqui = antes.filter((e) => e.item === c.id), vez = daqui.length + 1;
  const id = `${c.id}#${vez}`, acaso = sorteio(semente(`${p.lingua}|${p.dia}|${id}`));
  const vistos = vistosDe(h.eventos), visto = (r: Registro) => vistos.get(`${r.tipo}|${r.item}`);
  const cortar = p.cortar ?? separar, junto = p.lingua === "ja" ? "" : " ";
  const passo = (tipo: "dialogo" | "contraste" | "situacao" | "fala" | "texto") => c.passos.filter((x): x is Exclude<Capacidade["passos"][number], { tipo: "proprio" }> => x.tipo === tipo);

  // ---- o trecho: o diálogo, o texto da trilha e os outros textos da capacidade, do menos usado para o mais
  const usadas = antes.map((e) => String(e.detalhe?.fonte ?? "")), usos = (k: string) => usadas.filter((x) => x === k).length;
  const daTrilha = new Set(passo("texto").map((x) => x.id));
  const fontes = [
    ...passo("dialogo").flatMap((x) => { const d = m.dialogos.find((y) => y.id === x.id); return d ? [{ k: `dialogo:${d.id}`, x: { d } }] : []; }),
    ...m.textos.filter((t) => daTrilha.has(t.id)).map((t) => ({ k: `texto:${t.id}`, x: { t } })),
    ...misturar(m.textos.filter((t) => t.capacidade === c.id && t.nivel === c.nivel && !daTrilha.has(t.id)), acaso).map((t) => ({ k: `texto:${t.id}`, x: { t } })),
  ];
  if (!fontes.length) return null;
  const menos = Math.min(...fontes.map((f) => usos(f.k)));
  const t = trechoDe(fontes.find((f) => usos(f.k) === menos)!.x, c.nivel, menos), f = t.fonte;
  const chaveFala = (k: number) => `licao:${f.id}:${k}`;

  // ---- aquecer: o que a pessoa errou por último e ainda não acertou; depois, o que acertou há dois dias ou mais
  const teto = Math.max(ORDEM.indexOf(c.nivel), ORDEM.indexOf(h.nivel ?? "A1"));
  const doContraste = m.contrastes.filter((k) => ORDEM.indexOf(k.nivel) <= teto).flatMap((k) => k.itens.map((x) => ({ c: k, x, v: vistos.get(`contraste|${chaveContraste(k, x)}`) }))).filter((y) => y.v);
  const antigo = (a: { v?: Visto }, b: { v?: Visto }) => a.v!.em - b.v!.em, agora = h.eventos.at(-1)?.em ?? 0;
  const aquecer = [...doContraste.filter((y) => !y.v!.ultimo).sort(antigo), ...doContraste.filter((y) => y.v!.ultimo && agora - y.v!.em >= 2 * DIA).sort(antigo)]
    .slice(0, 2).map((y) => passoDoContraste(y.c, y.x, "aquecer", "Complete a frase"));

  // ---- letras: só no japonês, até a pessoa ler sozinha; o resto da lição encolhe para caber nos mesmos minutos
  const letras = letrasDe(m, h, p, vistos, antes.length, t.falas.map((y) => y.t).join(""));

  // ---- ouvir e entender: as perguntas do próprio diálogo ou texto; se faltarem, o sentido de uma fala
  const quantas = aquecer.length || letras.length ? 2 : 3;
  const entender: PassoLicao[] = t.perguntas.slice(0, quantas).map((q, k) => {
    const prova = t.falas[q.onde!];
    return { id: `ouvir:p${k}`, bloco: "ouvir", tela: "item", como: "O que você entendeu?", reg: { tipo: "radio", item: `${f.id}:p${prova.k}` },
      x: { id: `p${k}`, motor: "escolha", pergunta: q.q, o: q.o, c: q.c, pt: prova.pt, e: "", a: prova.a, prova: prova.t, emPt: ORDEM.indexOf(c.nivel) < 2 } as ItemEscolhaP };
  });
  const usadasNaPergunta = new Set(t.perguntas.map((q) => q.onde));
  for (const y of misturar(t.falas.filter((y, k) => !usadasNaPergunta.has(k) && inteira(y.t) && y.t.length >= 8), acaso).sort((a, b) => Number(a.pt.length > 70) - Number(b.pt.length > 70))) {
    if (entender.length >= quantas) break;
    const outras = misturar(t.falas.filter((z) => z.k !== y.k && z.pt !== y.pt), acaso).sort((a, b) => Math.abs(a.pt.length - y.pt.length) - Math.abs(b.pt.length - y.pt.length)).slice(0, 2);
    if (outras.length < 2) break;
    const o = misturar([y.pt, ...outras.map((z) => z.pt)], acaso);
    entender.push({ id: `ouvir:s${y.k}`, bloco: "ouvir", tela: "item", como: "O que esta fala quer dizer?", reg: { tipo: "radio", item: `${f.id}:s${y.k}` },
      x: { id: `s${y.k}`, motor: "escolha", f: y.t, o, c: o.indexOf(y.pt), pt: y.pt, e: "", a: y.a, emPt: true } as ItemEscolhaP });
  }

  // ---- montar: três falas do trecho, da mais curta à mais longa; do B1 em diante, a última se escreve de ouvido
  const ate = (n: number) => t.falas.filter((y) => inteira(y.t)).map((y) => ({ y, w: cortar(y.t) })).filter(({ w }) => w.length >= 3 && w.length <= n), curtas = ate(c.nivel === "A1" ? 10 : 15);
  const cabem = curtas.length >= 3 ? curtas : ate(18);
  const novas = cabem.filter(({ y }) => !visto({ tipo: "escada", item: chaveFala(y.k) })?.ultimo);
  const escolhidas = misturar(novas.length >= 3 ? novas : cabem, acaso).slice(0, letras.length ? 2 : 3).sort((a, b) => a.w.length - b.w.length);
  const soltas = t.falas.flatMap((y) => cortar(y.t).slice(1).map(limpa)).filter((w) => w && w.length <= 8 && w === w.toLowerCase());
  const montar: PassoLicao[] = escolhidas.map(({ y, w }, n): PassoLicao => {
    const reg: Registro = { tipo: "escada", item: chaveFala(y.k) };
    if (n === 2 && ORDEM.indexOf(c.nivel) >= 2) return { id: `montar:${y.k}`, bloco: "montar", tela: "escrever", como: "Escreva o que ouvir", reg, x: { id: `f${y.k}`, modo: "ditado", t: y.t, pt: y.pt, r: [y.t], a: y.a } };
    const pecas = pecasDe(w, PECAS, junto), tem = new Set(w.map(raiz));
    // peça a mais: uma palavra de outra fala que não aparece nesta, nem com outro final
    const aMais = misturar([...new Set(soltas)].filter((s) => !tem.has(s) && ![...tem].some((z) => z.length > 3 && s.length > 3 && z.slice(0, 4) === s.slice(0, 4))), acaso).slice(0, A_MAIS[c.nivel]);
    let l = misturar([...pecas, ...aMais], acaso);
    // embaralhar pode devolver a própria frase
    if (l.slice(0, pecas.length).join() === pecas.join()) l = [...l.slice(1), l[0]];
    return { id: `montar:${y.k}`, bloco: "montar", tela: "item", como: "Monte a frase", reg, x: { id: `f${y.k}`, motor: "montar", pt: y.pt, pecas: l, r: [y.t], e: "", a: y.a } };
  });

  // ---- notar: três itens do contraste menos firme; na terceira lição, do exercício próprio da língua
  const estados = h.estados.get(c.id) ?? [], estadoDo = (x: Capacidade["passos"][number]) => estados[c.passos.indexOf(x)];
  const nota = notar(m, c, vez, vistos, acaso, passo("contraste").filter((x) => !feito(estadoDo(x))).map((x) => x.id), new Set(aquecer.map((a) => a.reg!.item)));

  // ---- falar: duas falas em voz alta (as da pessoa que o aluno seria) e uma resposta; ou a situação inteira
  const falar: PassoLicao[] = [];
  const situacao = vez > 1 ? passo("situacao").find((x) => !feito(estadoDo(x)) && m.situacoes.some((y) => y.id === x.id)) : undefined;
  if (situacao) falar.push({ id: `falar:${situacao.id}`, bloco: "falar", tela: "situacao", situacao: situacao.id });
  else {
    const montadas = new Set(escolhidas.map(({ y }) => y.k)), cabe = t.falas.filter((y) => { const n = cortar(y.t).length; return inteira(y.t) && n >= 2 && n <= 18; });
    const minhas = [...cabe].sort((a, b) => Number(b.q === t.eu) - Number(a.q === t.eu) || Number(montadas.has(b.k)) - Number(montadas.has(a.k))).slice(0, 2).sort((a, b) => a.k - b.k);
    for (const y of minhas) falar.push({ id: `falar:f${y.k}`, bloco: "falar", tela: "repetir", reg: { tipo: "shadowing", item: chaveFala(y.k) }, x: { t: y.t, pt: y.pt, a: y.a, q: y.q } });
    const ps = [...passo("fala").map((x) => m.perguntas.find((y) => y.id === x.id)), ...m.perguntas.filter((y) => y.capacidade === c.id)].filter((x): x is Pergunta => !!x);
    const q = ps.find((x) => !vistos.get(`fala|${x.id}`)?.ultimo) ?? ps[0];
    if (q) falar.push({ id: `falar:q:${q.id}`, bloco: "falar", tela: "responder", pergunta: q.id });
  }

  return {
    id, dia: p.dia, capacidade: c.id, nivel: c.nivel, titulo: c.titulo, consigo: c.consigo, vez, fonte: f,
    passos: [...aquecer, ...letras, { id: "ouvir", bloco: "ouvir", tela: "ouvir", falas: t.falas.map(({ k: _k, ...y }) => y) }, ...entender, ...montar, ...nota.slice(0, letras.length ? 2 : 3), ...falar, { id: "fechar", bloco: "fechar", tela: "fechar" }],
  };
}

function letrasDe(m: Material, h: Passado, p: Pedido, vistos: Map<string, Visto & { ultimo: boolean }>, licoes: number, texto: string): PassoLicao[] {
  if (p.lingua !== "ja") return [];
  const de = (ex: string) => (m.proprios.find((x) => x.ex === ex)?.itens ?? []) as unknown as ItemEscrita[], kana = de("kana"), kanji = de("kanji"), ehKanji = new Set(kanji);
  const reg = (x: ItemEscrita): Registro => { const ex = ehKanji.has(x) ? "kanji" : "kana"; return { tipo: tipoDoProprio(ex), item: itemDoProprio(ex, x.id), nivel: x.nivel }; };
  const visto = (x: ItemEscrita) => { const r = reg(x); return vistos.get(`${r.tipo}|${r.item}`); };
  return letrasDaVez(kana, kanji, visto, { le: h.le ?? null, antes: Date.parse(`${p.dia}T00:00`), licoes, texto })
    .map(({ x, nova }) => ({ id: `letras:${x.id}`, bloco: "letras", tela: "letra", reg: reg(x), x, nova }));
}

/** As primeiras frases da regra, até umas duas linhas. */
export function regraCurta(regra: string, maximo = 100): string {
  let s = "";
  for (const f of regra.match(/[^.!?]+[.!?]+["”»]?\s*|[^.!?]+$/g) ?? [regra]) { if (s && (s + f).trim().length > maximo) break; s += f; }
  return s.trim();
}

function notar(m: Material, c: Capacidade, vez: number, vistos: Map<string, Visto & { ultimo: boolean }>, acaso: () => number, abertos: string[], fora: Set<string>): PassoLicao[] {
  const daCap = c.passos.flatMap((x) => (x.tipo === "contraste" ? [x.id] : [])), respostas = (id: string) => m.contrastes.find((k) => k.id === id)?.itens.reduce((n, x) => n + (vistos.get(`contraste|${chaveContraste({ id }, x)}`)?.n ?? 0), 0) ?? 0;
  if (vez >= LICOES_POR_CAPACIDADE || !abertos.length) { const l = doProprio(m, c, vistos, acaso); if (l.length) return l; }
  // o contraste menos praticado, entre os que ainda não estão firmes
  const id = [...(abertos.length ? abertos : daCap)].sort((a, b) => respostas(a) - respostas(b))[0], k = m.contrastes.find((x) => x.id === id);
  if (!k) return [];
  const v = (x: ItemEscolha) => vistos.get(`contraste|${chaveContraste(k, x)}`);
  const itens = misturar(k.itens.filter((x) => !fora.has(chaveContraste(k, x))), acaso).sort((a, b) => (v(a)?.em ?? 0) - (v(b)?.em ?? 0)).slice(0, 3);
  // a regra vem antes da primeira: é o que se vai notar
  return itens.map((x, n) => passoDoContraste(k, x, "notar", n ? "Complete a frase" : regraCurta(k.regra)));
}

/** Três itens do exercício próprio da capacidade, nas telas que a lição sabe mostrar. */
function doProprio(m: Material, c: Capacidade, vistos: Map<string, Visto & { ultimo: boolean }>, acaso: () => number): PassoLicao[] {
  for (const s of c.passos) {
    const p = s.tipo === "proprio" ? m.proprios.find((x) => x.ex === s.ex) : undefined;
    if (!p) continue;
    const reg = (item: string): Registro => ({ tipo: tipoDoProprio(p.ex), item: itemDoProprio(p.ex, item), nivel: c.nivel });
    const doItem = (item: string) => vistos.get(`${tipoDoProprio(p.ex)}|${itemDoProprio(p.ex, item)}`);
    if (p.motor === "ditado") {
      const l = (p.itens as unknown as { f: string; r: string[]; pt: string; e: string; a?: string }[]).map((x, k) => ({ x, item: `c${k + 1}` }));
      return misturar(l, acaso).sort((a, b) => (doItem(a.item)?.em ?? 0) - (doItem(b.item)?.em ?? 0)).slice(0, 2)
        .map(({ x, item }) => ({ id: `notar:${item}`, bloco: "notar", tela: "escrever", como: "Escreva o que ouvir", reg: { tipo: "conectada", item }, x: { id: item, modo: "ditado", t: x.f, pt: x.pt, r: x.r, e: x.e, a: x.a } }));
    }
    const itens = itensDe(p as unknown as { motor: string; itens: Record<string, unknown>[] });
    if (p.motor === "pares") {
      const grupos = itens.filter((x): x is GrupoPares => x.motor === "pares"), g = grupos[Math.floor(acaso() * grupos.length)];
      const pares = misturar(g?.pares.filter((x) => x[2] !== "controle") ?? [], acaso).slice(0, 3);
      return pares.map((x) => {
        const o = [x[0], x[1]], k = acaso() < 0.5 ? 0 : 1, sons = vozesDoPar(g, o[k], o[1 - k]).map((i) => g.sons![o[k]][i]!), item = `${g.id}:${o[k]}`;
        return { id: `notar:${item}`, bloco: "notar", tela: "item", como: "Qual palavra você ouviu?", reg: reg(item), x: { id: item, motor: "escolha", ouvido: true, o, c: k, pt: "", e: g.dica, a: sons[Math.floor(acaso() * sons.length)] } as ItemEscolhaP };
      });
    }
    const meus = itens.filter((x): x is Item => x.motor !== "pares");
    if (!meus.length) continue;
    const v = Object.fromEntries(meus.flatMap((x) => { const y = doItem(x.id); return y ? [[x.id, y]] : []; })), como = (p as Proprio & { comoPor?: Record<string, string> }).comoPor;
    return escolherItens(meus, { nivel: c.nivel, vistos: v, acaso, quantos: 3 }).map((x) => ({ id: `notar:${p.ex}:${x.id}`, bloco: "notar", tela: "item", como: como?.[x.motor] ?? p.como, reg: reg(x.id), x }));
  }
  return [];
}

// ---------------------------------------------------------------- o andamento
export interface Andamento {
  licao: Licao; i: number; fila: { k: number; volta: boolean }[];
  /** a primeira resposta de cada passo com resposta certa, na ordem em que aconteceu */
  feitas: { k: number; ok: boolean }[];
  /** o passo do fim, quando já se sabe qual é */ fim?: PassoLicao;
  /** o tempo com a lição à vista, em ms */ gasto: number;
}
export const MAXIMO_MS = 7 * 60_000;
const VOLTA_DEPOIS = 3;

export const comecarLicao = (licao: Licao): Andamento => ({ licao, i: 0, fila: licao.passos.map((_, k) => ({ k, volta: false })), feitas: [], gasto: 0 });
const vezDe = (a: Andamento) => a.fila[a.i];
export function passoDe(a: Andamento): PassoLicao | null {
  const v = vezDe(a), p = v && a.licao.passos[v.k];
  return !p ? null : p.tela === "fechar" ? a.fim ?? fechamento(a) : p;
}
/** as perguntas de sentido não voltam: a resposta já mostrou a fala que prova */
const podeVoltar = (p: PassoLicao) => (p.tela === "item" || p.tela === "escrever" || p.tela === "letra") && p.bloco !== "ouvir" && p.bloco !== "fechar";

/** Anota a resposta da vez. O errado volta depois de três, uma vez só e sempre antes do fechamento. */
export function responderLicao(a: Andamento, ok: boolean): Andamento {
  const v = vezDe(a), p = v && a.licao.passos[v.k];
  if (!p || v.volta || a.feitas.some((x) => x.k === v.k)) return a;
  const fila = [...a.fila];
  if (!ok && podeVoltar(p)) fila.splice(Math.min(fila.length - 1, a.i + 1 + VOLTA_DEPOIS), 0, { k: v.k, volta: true });
  return { ...a, fila, feitas: [...a.feitas, { k: v.k, ok }] };
}
/** Segue adiante. Passados sete minutos, o que falta fica para outra lição, e só o fechamento ainda vem. */
export function avancarLicao(a: Andamento, gasto = a.gasto): Andamento {
  const ultimo = a.fila.length - 1, i = gasto > MAXIMO_MS && a.i < ultimo ? ultimo : a.i + 1, novo = { ...a, i, gasto };
  return a.licao.passos[novo.fila[i]?.k]?.tela === "fechar" ? { ...novo, fim: fechamento(novo) ?? undefined } : novo;
}
export function progressoLicao(a: Andamento): string {
  const v = vezDe(a);
  if (!v) return "";
  return `${Math.min(a.licao.passos.length, v.k + 1)} de ${a.licao.passos.length}${v.volta ? ", de novo" : ""}`;
}
/** Dois erros seguidos ao montar: o próximo vem sem as peças a mais. */
export function semPecasAMais(a: Andamento, p: PassoLicao): PassoLicao {
  const u = a.feitas.slice(-2);
  if (p.tela !== "item" || p.x.motor !== "montar" || u.length < 2 || u.some((x) => x.ok || a.licao.passos[x.k].bloco !== "montar")) return p;
  const r = raiz(p.x.r[0].replace(/\s+/g, "")).replace(/[^\p{L}\p{N}]/gu, "");
  return { ...p, x: { ...p.x, pecas: p.x.pecas.filter((y) => r.includes(y.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))) } };
}

/** Agora não dá para falar: do passo de agora em diante, repetir vira escrever de ouvido. */
export function semFalar(a: Andamento): Andamento {
  const daqui = vezDe(a)?.k ?? 0;
  const passos = a.licao.passos.map((p, k): PassoLicao => (p.tela !== "repetir" || k < daqui ? p
    : { id: p.id, bloco: p.bloco, tela: "escrever", como: "Escreva o que ouvir", reg: p.reg && { ...p.reg, tipo: "escada" }, x: { id: p.id, modo: "ditado", t: p.x.t, pt: p.x.pt, r: [p.x.t], a: p.x.a } }));
  return { ...a, licao: { ...a.licao, passos } };
}

/** O item mais fraco volta em outro formato: a lacuna se digita, a frase montada se escreve de ouvido. */
export function fechamento(a: Andamento): PassoLicao | null {
  const ps = a.licao.passos, erradas = a.feitas.filter((x) => !x.ok).map((x) => ps[x.k]), base = { id: "fechar", bloco: "fechar" as const, tela: "escrever" as const };
  const lacuna = erradas.find((p) => p.tela === "item" && p.x.motor === "escolha" && !!p.x.f?.includes("___") && p.x.o[p.x.c] !== NADA && p.reg?.tipo === "contraste");
  if (lacuna?.tela === "item" && lacuna.x.motor === "escolha") {
    const x = lacuna.x, certa = x.o[x.c];
    return { ...base, como: "Agora sem as opções: escreva o que falta", reg: lacuna.reg, x: { id: x.id, modo: "lacuna", f: x.f, t: completar(x.f!, certa), pt: x.pt, r: [certa], e: x.e, a: x.a } };
  }
  const montadas = ps.filter((p) => p.bloco === "montar" && p.tela === "item" && p.x.motor === "montar");
  // com letras ainda por aprender, ou no A1, escreve-se de ouvido a mais curta: 14 palavras no primeiro dia só desanimam
  const letrasDe = (p: PassoLicao) => (p.tela === "item" && p.x.motor === "montar" ? p.x.r[0].length : Infinity);
  const frase = a.licao.nivel === "A1" || ps.some((p) => p.tela === "letra") ? montadas.reduce<PassoLicao | undefined>((m, p) => (!m || letrasDe(p) < letrasDe(m) ? p : m), undefined) : montadas.find((p) => erradas.includes(p)) ?? montadas.at(-1);
  if (frase?.tela === "item" && frase.x.motor === "montar") {
    const x = frase.x;
    return { ...base, como: "Para fechar, escreva o que ouvir", reg: frase.reg, x: { id: x.id, modo: "ditado", t: x.r[0], pt: x.pt, r: [x.r[0]], a: x.a } };
  }
  return null;
}

/** O fim: quantas de primeira, e o que grava na trilha como feito. */
export function resultadoDe(a: Andamento): { certas: number; total: number; feitas: boolean[]; trecho: number; escaparam: PassoLicao[] } {
  const ps = a.licao.passos, feitas = a.feitas.map((x) => x.ok), t = a.feitas.filter((x) => ["ouvir", "montar"].includes(ps[x.k].bloco));
  return { certas: feitas.filter(Boolean).length, total: feitas.length, feitas, trecho: t.length ? t.filter((x) => x.ok).length / t.length : 0, escaparam: a.feitas.filter((x) => !x.ok).map((x) => ps[x.k]) };
}
