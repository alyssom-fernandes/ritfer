// Ritfer: o armazém da prática, neste aparelho (IndexedDB, um banco por língua).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Guarda o que os exercícios fora do FSRS produzem: os eventos de prática (tipo, item, acerto),
// o banco de erros por padrão, a caixa de candidatos, as gravações da pessoa e o tempo de
// leitura e de escuta por dia. Nada disso mexe no agendamento: só vira cartão quando a
// pessoa escolhe. Fica no aparelho (não sincroniza pelo AnkiWeb); vai junto nos backups do app
// (nucleo.ts, `backupCriar`).
//
// Cada língua tem o seu banco, todos iguais: o "ritfer-pratica" de sempre é o inglês, e as outras são
// "ritfer-pratica-es", "-fr"… Assim nenhum registro ganhou campo, o histórico do inglês fica onde
// está e uma versão antiga do app continua abrindo o dela. As funções valem para a língua que está na
// tela (lib/lingua/atual.svelte.ts) quando são chamadas; o último parâmetro escolhe outra.
//
// Gravado é só o que passou do `oncomplete` da transação: um pedido que deu certo ainda pode ser
// desfeito no fim, por falta de espaço (onda 2, D5). O que não entrou fica numa fila na memória, as
// leituras já contam com ele, a faixa "não está salvando" aparece (a mesma da coleção, em
// wasm.ts) e o app tenta de novo: na próxima gravação, ao voltar ao app e a cada 15 s.

import { colecao } from "../mudancas";
import { lingua } from "../lingua/atual.svelte";
import { LINGUAS, type IdLingua } from "../lingua/linguas";
import { avisarFalhaDaPratica, ligarPratica } from "../wasm";

export type TipoPratica =
  | "ditado" | "conectada" | "contraste" | "ordem-ouvida" | "escada" | "pares" | "historia" | "radio"
  | "dialogo" | "roleplay" | "sistema" | "fala" | "escrita" | "shadowing" | "transferencia" | "nivel" | "legenda" | "tema" | "reconstruir" | "acento"
  /** os exercícios próprios de cada língua, com o nome deles na frente do item (proprios.ts), e a lição pronta */
  | "proprio" | "licao-pronta";

export interface Evento {
  id?: number;
  em: number;
  tipo: TipoPratica;
  /** o que foi praticado: uma frase, um par, um padrão */
  item: string;
  ok: boolean;
  /** item que a pessoa nunca tinha visto naquele exercício (mede a transferência) */
  novo?: boolean;
  detalhe?: Record<string, unknown>;
}

export interface Candidato {
  lema: string;
  forma: string;
  frase: string;
  fonte: string;
  em: number;
  arquivado?: boolean;
  /** quantas vezes a pessoa guardou (ou encontrou de novo) esta palavra */
  vezes?: number;
}

export interface ErroPadrao {
  padrao: string;
  rotulo: string;
  vezes: number;
  ultimo: number;
  /** acertos seguidos depois do último erro: com 3, o padrão sai da fila de reparo */
  acertosDepois: number;
  exemplos: { errado: string; certo: string; em: number }[];
}

export interface Gravacao {
  id?: number;
  chave: string;
  em: number;
  tipo: string;
  blob: Blob;
  nota?: string;
}

const NOME = "ritfer-pratica";
const nomeDoBanco = (l: IdLingua) => (l === "en" ? NOME : `${NOME}-${l}`);
/** Não subir: uma versão antiga do app ainda pode abrir estes dados, e recusaria um banco mais novo. */
const VERSAO = 1;
type Loja = "eventos" | "candidatos" | "erros" | "gravacoes" | "kv";

/** A prática que não foi gravada; `cota`: o aparelho está sem espaço. */
export class ErroPratica extends Error {
  cota: boolean;
  constructor(e: unknown) {
    const nome = e instanceof Error || e instanceof DOMException ? `${e.name}: ${e.message}` : String(e);
    super(nome);
    this.name = "ErroPratica";
    this.cota = /quota/i.test(nome);
  }
}

/** O depósito de uma língua: o banco dela e o que ainda não entrou nele. */
interface Deposito {
  l: IdLingua;
  banco: Promise<IDBDatabase> | null;
  /** depois de um banco que não respondeu, um respiro: cada tela não espera o prazo de novo */
  respiroAte: number;
  fila: Mudanca[];
  descarregando: Promise<boolean> | null;
  relogio?: ReturnType<typeof setTimeout>;
  falha: ErroPratica | null;
  /** chaves lidas quando o banco não abria: quem as leu recebeu o padrão, não o que está guardado */
  lidasAsCegas: Set<string>;
}
const depositos = new Map<IdLingua, Deposito>();
function deposito(l: IdLingua): Deposito {
  let d = depositos.get(l);
  if (!d) depositos.set(l, (d = { l, banco: null, respiroAte: 0, fila: [], descarregando: null, falha: null, lidasAsCegas: new Set() }));
  return d;
}

/** Abre o banco. Se não abrir, rejeita e a próxima chamada tenta de novo. */
function abrir(d: Deposito): Promise<IDBDatabase> {
  if (d.banco) return d.banco;
  if (Date.now() < d.respiroAte) return Promise.reject(new Error("o banco da prática não respondeu"));
  const este = new Promise<IDBDatabase>((ok, erro) => {
    const r = indexedDB.open(nomeDoBanco(d.l), VERSAO);
    // o Safari às vezes nunca responde: não prende a prática para sempre
    const prazo = setTimeout(() => { d.respiroAte = Date.now() + 10_000; erro(new Error("o banco da prática não respondeu")); }, 8000);
    r.onupgradeneeded = () => {
      const db = r.result;
      const ev = db.createObjectStore("eventos", { keyPath: "id", autoIncrement: true });
      ev.createIndex("em", "em");
      ev.createIndex("tipo", "tipo");
      db.createObjectStore("candidatos", { keyPath: "lema" });
      db.createObjectStore("erros", { keyPath: "padrao" });
      const g = db.createObjectStore("gravacoes", { keyPath: "id", autoIncrement: true });
      g.createIndex("chave", "chave");
      db.createObjectStore("kv");
    };
    r.onsuccess = () => {
      clearTimeout(prazo);
      const db = r.result;
      if (d.banco !== este) { db.close(); return; } // passou do prazo: outra abertura já valeu
      // conexão derrubada (o Safari faz isso ao voltar do segundo plano): a próxima abre outra
      db.onclose = () => { if (d.banco === este) d.banco = null; };
      db.onversionchange = () => { db.close(); if (d.banco === este) d.banco = null; };
      ok(db);
    };
    r.onerror = () => { clearTimeout(prazo); erro(r.error ?? new Error("o banco da prática não abriu")); };
  });
  d.banco = este;
  este.catch(() => { if (d.banco === este) d.banco = null; });
  return este;
}

function pedido<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, falha) => { r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
}
/** Uma loja para ler, ou nulo se o banco não abre agora. Uma conexão morta é trocada por outra. */
async function loja(d: Deposito, nome: Loja): Promise<IDBObjectStore | null> {
  for (let vez = 0; ; vez++) {
    const este = d.banco;
    try {
      return (await abrir(d)).transaction(nome).objectStore(nome);
    } catch {
      if (d.banco === este) d.banco = null;
      if (vez) return null;
    }
  }
}

/** A mesma loja, com a certeza de que nenhuma gravação da fila está no meio: senão, o que ela leva
 *  contaria duas vezes (no banco e na fila). Quem recebe a loja lê a fila logo em seguida. */
async function lojaQuieta(d: Deposito, nome: Loja): Promise<IDBObjectStore | null> {
  for (let vez = 0; ; vez++) {
    if (d.descarregando) await d.descarregando;
    const l = await loja(d, nome);
    if (!d.descarregando || vez > 20) return l;
  }
}
/** O valor como está agora (quem chamou pode mudar o objeto depois). Lança se não der para guardar. */
const copia = <T>(v: T): T => structuredClone(v);

/** Uma mudança ainda não gravada: do valor que está no banco para o novo (`undefined` tira). Sem
 *  `chave`, é um registro a mais numa loja de número automático. Como parte do valor de agora, a
 *  leitura e a gravação ficam na mesma transação, e tentar de novo mais tarde não perde nada. */
interface Mudanca { loja: Loja; chave?: IDBValidKey; mudar: (antes: unknown) => unknown }

async function gravar(d: Deposito, ms: Mudanca[]): Promise<void> {
  colecao.mudancas++; // a tela do Hoje guardada deixa de valer
  const db = await abrir(d);
  const t = db.transaction([...new Set(ms.map((m) => m.loja))], "readwrite");
  const fim = new Promise<void>((ok, erro) => {
    t.oncomplete = () => ok();
    t.onabort = () => erro(t.error ?? new Error("a gravação foi interrompida"));
  });
  fim.catch(() => { /* quem espera por ele é o fim desta função; se algo lançar antes, ninguém espera */ });
  // as mudanças da mesma chave se aplicam juntas, sobre uma leitura só
  const porChave = new Map<string, Mudanca[]>();
  for (const m of ms) {
    if (m.chave === undefined) {
      try { t.objectStore(m.loja).add(m.mudar(undefined)); } catch (e) { t.abort(); throw e; }
      continue;
    }
    const k = `${m.loja}|${typeof m.chave}|${String(m.chave)}`;
    porChave.set(k, [...(porChave.get(k) ?? []), m]);
  }
  for (const grupo of porChave.values()) {
    const { loja: nome, chave } = grupo[0];
    const l = t.objectStore(nome);
    const q = l.get(chave!);
    q.onsuccess = () => {
      try {
        const v = grupo.reduce((antes, m) => m.mudar(antes), q.result as unknown);
        if (v === undefined) l.delete(chave!);
        else if (l.keyPath === null) l.put(v, chave!);
        else l.put(v);
      } catch { t.abort(); }
    };
  }
  await fim;
}
async function gravarComOutraVez(d: Deposito, ms: Mudanca[]): Promise<void> {
  const este = d.banco;
  try {
    await gravar(d, ms);
  } catch (e) {
    if (new ErroPratica(e).cota) throw e;
    // uma conexão morta não volta: fecha, esquece e tenta uma vez com outra
    if (este && d.banco === este) { void este.then((db) => db.close()).catch(() => {}); d.banco = null; }
    await gravar(d, ms);
  }
}

/** A faixa "não está salvando" fala por todas as línguas: só sai quando nenhuma tem falha. */
function avisar() {
  const e = [...depositos.values()].find((d) => d.falha)?.falha;
  avisarFalhaDaPratica(e ? { cota: e.cota, detalhe: e.message } : null);
}
function descarregar(d: Deposito): Promise<boolean> {
  d.descarregando ??= (async () => {
    await null; // sem isto, com a fila vazia o `finally` viria antes da atribuição
    try {
      while (d.fila.length) {
        const vao = d.fila.slice();
        await gravarComOutraVez(d, vao);
        d.fila = d.fila.slice(vao.length);
      }
      d.falha = null;
      avisar();
      return true;
    } catch (e) {
      d.falha = new ErroPratica(e);
      console.warn("ritfer: a prática não foi gravada", d.falha);
      avisar();
      clearTimeout(d.relogio);
      d.relogio = setTimeout(() => void descarregar(d), 15_000);
      return false;
    } finally { d.descarregando = null; }
  })();
  return d.descarregando;
}
/** Grava o que está na fila, em todas as línguas. Verdadeiro quando não sobrou nada na memória. */
export async function salvarPratica(): Promise<boolean> {
  return (await Promise.all([...depositos.values()].map(descarregar))).every(Boolean);
}
async function guardar(l: IdLingua, ...ms: Mudanca[]): Promise<boolean> {
  const d = deposito(l);
  d.fila.push(...ms);
  // uma gravação já em curso pode ter saído sem estas: depois dela, outra
  if (d.descarregando) await d.descarregando;
  return d.fila.length ? descarregar(d) : true;
}
ligarPratica(salvarPratica);
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if ([...depositos.values()].some((d) => d.fila.length)) void salvarPratica(); });
}

/** As línguas com prática neste aparelho. O inglês entra sempre; das outras, só as que já têm banco,
 *  para uma conta de todas não criar bancos vazios. */
export async function linguasComPratica(): Promise<IdLingua[]> {
  const nomes = await indexedDB.databases?.().then((v) => new Set(v.map((x) => x.name))).catch(() => null);
  return (Object.keys(LINGUAS) as IdLingua[]).filter((l) => l === "en" || !nomes || nomes.has(nomeDoBanco(l)) || depositos.has(l));
}

/** Tudo de uma loja, já com o que ainda espera na fila. */
async function tudo<T>(de: IdLingua, nome: Loja, ler: (l: IDBObjectStore) => IDBRequest<unknown[]> = (l) => l.getAll()): Promise<T[]> {
  const d = deposito(de), l = await lojaQuieta(d, nome);
  const espera = d.fila.filter((m) => m.loja === nome);
  const lista = l ? await pedido(ler(l)) as T[] : [];
  if (!espera.length) return lista;
  const novos = espera.filter((m) => m.chave === undefined).map((m) => m.mudar(undefined) as T);
  const chaveDe = (v: unknown) => (v as Record<string, unknown>)[nome === "candidatos" ? "lema" : nome === "erros" ? "padrao" : "id"];
  const mapa = new Map<unknown, unknown>(lista.map((v) => [chaveDe(v), v]));
  for (const m of espera) {
    if (m.chave === undefined) continue;
    const v = m.mudar(structuredClone(mapa.get(m.chave)));
    if (v === undefined) mapa.delete(m.chave); else mapa.set(m.chave, v);
  }
  return [...(mapa.values() as Iterable<T>), ...novos];
}

// ---------------------------------------------------------------- eventos

/** Verdadeiro: gravado no aparelho. Falso: está na memória, a faixa avisou e o app tenta de novo. */
export async function registrar(ev: Omit<Evento, "em" | "id"> & { em?: number }, l: IdLingua = lingua.id): Promise<boolean> {
  const e: Evento = copia({ ...ev, em: ev.em ?? Date.now() });
  // o dia com prática vai para a coleção (lib/dias.ts), para a semana e a sequência serem as
  // mesmas nos aparelhos; só o número do dia, uma vez por dia
  // (eventos antigos, de uma importação, entram de uma vez na próxima abertura do Hoje)
  if (Date.now() - e.em < 2 * 86_400_000) void import("../dias").then((m) => m.marcarPratica(e.em)).catch(() => {});
  return guardar(l, { loja: "eventos", mudar: () => e });
}

export async function eventos(filtro: { desde?: number; tipo?: TipoPratica } = {}, de: IdLingua = lingua.id): Promise<Evento[]> {
  // com data, só o trecho do índice: os eventos crescem com os anos e o iPhone lê tudo a cada aba
  const { tipo, desde } = filtro;
  const lista = await tudo<Evento>(de, "eventos", (l) =>
    tipo ? l.index("tipo").getAll(tipo) : desde !== undefined ? l.index("em").getAll(IDBKeyRange.lowerBound(desde)) : l.getAll());
  return lista.filter((e) => (filtro.desde === undefined || e.em >= filtro.desde) && (!filtro.tipo || e.tipo === filtro.tipo));
}

/** Os eventos de todas as línguas, na ordem do tempo (os dias de estudo e a semana contam todas). */
export async function eventosDeTodas(filtro: { desde?: number; tipo?: TipoPratica } = {}): Promise<(Evento & { lingua: IdLingua })[]> {
  const listas = await Promise.all((await linguasComPratica()).map(async (l) => (await eventos(filtro, l)).map((e) => ({ ...e, lingua: l }))));
  return listas.flat().sort((a, b) => a.em - b.em);
}

/** Acertos por tipo de prática, em duas janelas: as últimas duas semanas e as duas anteriores. */
export async function resumoPorTipo(l: IdLingua = lingua.id): Promise<Map<TipoPratica, { recente: [number, number]; antes: [number, number]; novoRecente: [number, number] }>> {
  const agora = Date.now(), quinzena = 14 * 86400000;
  const lista = await eventos({ desde: agora - 2 * quinzena }, l);
  const m = new Map<TipoPratica, { recente: [number, number]; antes: [number, number]; novoRecente: [number, number] }>();
  for (const e of lista) {
    const r = m.get(e.tipo) ?? { recente: [0, 0], antes: [0, 0], novoRecente: [0, 0] };
    const janela = e.em >= agora - quinzena ? r.recente : r.antes;
    janela[1]++;
    if (e.ok) janela[0]++;
    if (e.novo && e.em >= agora - quinzena) { r.novoRecente[1]++; if (e.ok) r.novoRecente[0]++; }
    m.set(e.tipo, r);
  }
  return m;
}

// ---------------------------------------------------------------- candidatos

/** A caixa de candidatos guarda no máximo este tanto de itens ativos; o mais antigo vai para o arquivo. */
export const LIMITE_CANDIDATOS = 200;

export async function guardarCandidato(c: Omit<Candidato, "em"> & { em?: number }, l: IdLingua = lingua.id): Promise<boolean> {
  const ativos = (await candidatos(false, l)).filter((x) => x.lema !== c.lema).sort((a, b) => a.em - b.em);
  const em = c.em ?? Date.now();
  const novo = copia(c);
  const mudancas: Mudanca[] = [{
    loja: "candidatos", chave: c.lema,
    mudar: (antes) => ({ ...novo, em, arquivado: false, vezes: ((antes as Candidato | undefined)?.vezes ?? 0) + 1 }),
  }];
  for (const v of ativos.slice(0, Math.max(0, ativos.length + 1 - LIMITE_CANDIDATOS))) mudancas.push(arquivar(v.lema, true));
  return guardar(l, ...mudancas);
}

export async function candidatos(comArquivados = false, l: IdLingua = lingua.id): Promise<Candidato[]> {
  return (await tudo<Candidato>(l, "candidatos")).filter((c) => comArquivados || !c.arquivado).sort((a, b) => b.em - a.em);
}

const arquivar = (lema: string, sim: boolean): Mudanca =>
  ({ loja: "candidatos", chave: lema, mudar: (antes) => antes && { ...(antes as Candidato), arquivado: sim } });
export const arquivarCandidato = (lema: string, sim = true, l: IdLingua = lingua.id): Promise<boolean> => guardar(l, arquivar(lema, sim));

export const removerCandidatos = (lemas: string[], l: IdLingua = lingua.id): Promise<boolean> =>
  guardar(l, ...lemas.map((lema): Mudanca => ({ loja: "candidatos", chave: lema, mudar: () => undefined })));

// ---------------------------------------------------------------- banco de erros

export async function registrarErro(padrao: string, rotulo: string, exemplo?: { errado: string; certo: string }, l: IdLingua = lingua.id): Promise<boolean> {
  const agora = Date.now();
  return guardar(l, {
    loja: "erros", chave: padrao,
    mudar: (antes) => {
      const a = (antes as ErroPadrao | undefined) ?? { padrao, rotulo, vezes: 0, ultimo: 0, acertosDepois: 0, exemplos: [] };
      const exemplos = exemplo && !a.exemplos.some((x) => x.errado === exemplo.errado) ? [{ ...exemplo, em: agora }, ...a.exemplos].slice(0, 12) : a.exemplos;
      return { ...a, rotulo, vezes: a.vezes + 1, ultimo: agora, acertosDepois: 0, exemplos };
    },
  });
}

/** Um acerto no padrão: três seguidos tiram o padrão da fila de reparo. */
export const acertoNoPadrao = (padrao: string, l: IdLingua = lingua.id): Promise<boolean> =>
  guardar(l, { loja: "erros", chave: padrao, mudar: (antes) => antes && { ...(antes as ErroPadrao), acertosDepois: (antes as ErroPadrao).acertosDepois + 1 } });

export async function erros(l: IdLingua = lingua.id): Promise<ErroPadrao[]> {
  return (await tudo<ErroPadrao>(l, "erros")).sort((a, b) => (b.acertosDepois < 3 ? 1 : 0) - (a.acertosDepois < 3 ? 1 : 0) || b.ultimo - a.ultimo);
}

/** Os padrões que ainda pedem reparo (menos de 3 acertos seguidos depois do último erro). */
export async function errosPendentes(l: IdLingua = lingua.id): Promise<ErroPadrao[]> {
  return (await erros(l)).filter((e) => e.acertosDepois < 3);
}

// ---------------------------------------------------------------- gravações

/** Guarda no máximo este tanto de gravações por item: a primeira e as mais recentes. */
const POR_ITEM = 3;

/** Guarda a voz da pessoa. Rejeita com `ErroPratica` (`cota`: sem espaço) quando não deu: o áudio
 *  é grande demais para esperar na memória, e quem gravou precisa saber na hora. */
export async function guardarGravacao(g: Omit<Gravacao, "id" | "em">, l: IdLingua = lingua.id): Promise<void> {
  const nova: Gravacao = { ...g, em: Date.now() };
  // fica a primeira (para comparar a evolução) e as mais recentes
  const ja = await gravacoes(g.chave, l);
  const saem = ja.length + 1 > POR_ITEM ? ja.slice(1, ja.length + 1 - POR_ITEM + 1) : [];
  try {
    await gravarComOutraVez(deposito(l), [
      { loja: "gravacoes", mudar: () => nova },
      ...saem.map((x): Mudanca => ({ loja: "gravacoes", chave: x.id!, mudar: () => undefined })),
    ]);
  } catch (e) {
    throw new ErroPratica(e);
  }
}

export async function gravacoes(chave?: string, de: IdLingua = lingua.id): Promise<Gravacao[]> {
  const lista = await tudo<Gravacao>(de, "gravacoes", (l) => (chave ? l.index("chave").getAll(chave) : l.getAll()));
  return lista.filter((g) => !chave || g.chave === chave).sort((a, b) => a.em - b.em);
}

export const apagarGravacao = (id: number, l: IdLingua = lingua.id): Promise<boolean> => guardar(l, { loja: "gravacoes", chave: id, mudar: () => undefined });

// ---------------------------------------------------------------- chave e valor (tempo, preferências)

/** Todos os valores avulsos, já com o que ainda espera na fila; nulo no lugar do banco que não abre. */
async function lerValores(de: IdLingua): Promise<{ mapa: Map<string, unknown>; cego: boolean }> {
  const d = deposito(de), l = await lojaQuieta(d, "kv");
  const espera = d.fila.filter((m) => m.loja === "kv");
  const mapa = new Map<string, unknown>();
  if (l) {
    const [chaves, valores] = await Promise.all([pedido(l.getAllKeys()), pedido(l.getAll())]);
    chaves.forEach((k, i) => mapa.set(String(k), valores[i]));
  }
  for (const m of espera) {
    const v = m.mudar(structuredClone(mapa.get(String(m.chave))));
    if (v === undefined) mapa.delete(String(m.chave)); else mapa.set(String(m.chave), v);
  }
  return { mapa, cego: !l };
}

export async function lerKv<T>(chave: string, padrao: T, de: IdLingua = lingua.id): Promise<T> {
  const d = deposito(de), l = await lojaQuieta(d, "kv");
  const espera = d.fila.filter((m) => m.loja === "kv" && m.chave === chave);
  if (!l) d.lidasAsCegas.add(chave); else d.lidasAsCegas.delete(chave);
  const v = espera.reduce<unknown>((antes, m) => m.mudar(antes), l ? await pedido(l.get(chave)) : undefined);
  return (v as T) ?? padrao;
}

/** Muda um valor a partir do que está guardado, numa transação só. */
export const mudarKv = <T>(chave: string, mudar: (antes: T | undefined) => T | undefined, l: IdLingua = lingua.id): Promise<boolean> =>
  guardar(l, { loja: "kv", chave, mudar: mudar as (antes: unknown) => unknown });

export async function gravarKv(chave: string, valor: unknown, l: IdLingua = lingua.id): Promise<boolean> {
  // quem leu às cegas partiu de uma lista vazia: gravar por cima apagaria a lista de verdade
  const cega = deposito(l).lidasAsCegas.has(chave);
  const fixo = copia(valor);
  return guardar(l, { loja: "kv", chave, mudar: (antes) => (cega ? juntarValores(antes, fixo) : fixo) });
}
function juntarValores(antes: unknown, novo: unknown): unknown {
  if (Array.isArray(antes) && Array.isArray(novo)) {
    const id = (x: unknown) => (x && typeof x === "object" && "id" in x ? String(x.id) : JSON.stringify(x));
    return [...new Map([...antes, ...novo].map((x) => [id(x), x])).values()];
  }
  const objeto = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
  if (objeto(antes) && objeto(novo)) return { ...(antes as object), ...(novo as object) };
  return antes !== undefined && (novo === "" || novo === undefined) ? antes : novo;
}

// o dia local (sv dá AAAA-MM-DD): pelo UTC, o que se lê depois das 21h no Brasil caía no dia seguinte
export const dia = (ms = Date.now()) => new Date(ms).toLocaleDateString("sv");
export type TipoTempo = "leitura" | "escuta" | "video" | "fala";

/** Soma tempo de contato com o idioma (leitura, escuta, vídeo, fala) no dia de hoje. */
export async function somarTempo(tipo: TipoTempo, ms: number, l: IdLingua = lingua.id): Promise<void> {
  if (ms < 1000) return;
  // uma sessão esquecida aberta não conta mais que 30 minutos de uma vez
  const soma = Math.min(ms, 30 * 60000);
  await mudarKv<Record<TipoTempo, number>>(`tempo:${dia()}`, (antes) => {
    const v = { leitura: 0, escuta: 0, video: 0, fala: 0, ...antes };
    v[tipo] = (v[tipo] ?? 0) + soma;
    return v;
  }, l);
}

/** O tempo dos últimos `n` dias, contando hoje (n chaves de dia). */
export const tempoDosUltimosDias = (n: number, l: IdLingua = lingua.id) => tempoTotal(Date.now() - (n - 1) * 86400000, l);

/** O tempo de contato somado por tipo, desde uma data (ou desde sempre). */
export async function tempoTotal(desdeMs = 0, l: IdLingua = lingua.id): Promise<Record<TipoTempo, number>> {
  const total: Record<TipoTempo, number> = { leitura: 0, escuta: 0, video: 0, fala: 0 };
  const desde = dia(desdeMs || 0);
  for (const [chave, v] of (await lerValores(l)).mapa) {
    if (!chave.startsWith("tempo:") || chave.slice(6) < desde) continue;
    for (const k of Object.keys(total) as TipoTempo[]) total[k] += (v as Record<TipoTempo, number>)[k] ?? 0;
  }
  return total;
}

/** O mesmo, somando todas as línguas. */
export async function tempoDeTodas(desdeMs = 0): Promise<Record<TipoTempo, number>> {
  const total: Record<TipoTempo, number> = { leitura: 0, escuta: 0, video: 0, fala: 0 };
  for (const t of await Promise.all((await linguasComPratica()).map((l) => tempoTotal(desdeMs, l)))) for (const k of Object.keys(total) as TipoTempo[]) total[k] += t[k];
  return total;
}

/** Mede o tempo enquanto a tela está visível; chame o retorno para parar e somar. */
export function cronometro(tipo: TipoTempo, l: IdLingua = lingua.id): () => void {
  let inicio = document.visibilityState === "visible" ? Date.now() : 0;
  // grava a cada vez que a tela some: o iOS encerra o PWA em segundo plano sem rodar a limpeza
  const gravar = () => {
    if (!inicio) return;
    const ms = Date.now() - inicio;
    inicio = 0;
    void somarTempo(tipo, ms, l);
  };
  const mudou = () => {
    if (document.visibilityState === "visible") { if (!inicio) inicio = Date.now(); }
    else gravar();
  };
  document.addEventListener("visibilitychange", mudou);
  window.addEventListener("pagehide", gravar);
  return () => {
    document.removeEventListener("visibilitychange", mudou);
    window.removeEventListener("pagehide", gravar);
    gravar();
  };
}

// ---------------------------------------------------------------- exportar

interface Exportada { eventos?: Evento[]; erros?: ErroPadrao[]; candidatos?: Candidato[]; valores?: Record<string, unknown> }
const exportarUma = async (l: IdLingua): Promise<Required<Exportada>> => ({
  eventos: await tudo<Evento>(l, "eventos"), erros: await tudo<ErroPadrao>(l, "erros"), candidatos: await tudo<Candidato>(l, "candidatos"),
  valores: Object.fromEntries((await lerValores(l)).mapa),
});
const temAlgo = (d: Exportada) => !!(d.eventos?.length || d.erros?.length || d.candidatos?.length || Object.keys(d.valores ?? {}).length);

/** Tudo o que a prática guardou neste aparelho, em JSON aberto (sem as gravações de voz, que
 *  são áudio): eventos, erros, palavras guardadas e os valores avulsos (tempo, preferências). O
 *  inglês fica na raiz, como sempre foi, e as outras línguas em `linguas`: um app antigo que
 *  importe este arquivo aproveita o inglês e deixa o resto. */
export async function exportarPratica(): Promise<string> {
  const linguas: Partial<Record<IdLingua, Exportada>> = {};
  for (const l of await linguasComPratica()) if (l !== "en") { const d = await exportarUma(l); if (temAlgo(d)) linguas[l] = d; }
  return JSON.stringify({
    formato: "ritfer-pratica", versao: 1, exportado: new Date().toISOString(),
    ...(await exportarUma("en")), ...(Object.keys(linguas).length ? { linguas } : {}),
  }, null, 1);
}

/** A prática para ir junto num backup, compacta; nula quando não há nada (ou um banco não abre: um
 *  backup vazio de um banco cheio enganaria). */
export async function praticaParaBackup(): Promise<string | null> {
  for (const l of await linguasComPratica()) if (!(await loja(deposito(l), "kv"))) return null;
  const d = JSON.parse(await exportarPratica()) as Exportada & { linguas?: Record<string, Exportada> };
  return temAlgo(d) || d.linguas ? JSON.stringify(d) : null;
}

/** Junta neste aparelho a prática exportada de outro (o JSON de exportarPratica). Nada é apagado:
 *  eventos que faltam entram; erros e palavras guardadas ficam com a versão mais recente; os
 *  destaques se juntam pelo texto; o tempo de cada dia fica com o maior valor de cada tipo
 *  (somar contaria duas vezes ao importar o mesmo arquivo de novo, ou um arquivo que já trouxe o
 *  tempo daqui); outros valores só entram se aqui não existirem. */
export async function importarPratica(texto: string): Promise<{ eventos: number; erros: number; candidatos: number; valores: number }> {
  const d = JSON.parse(texto) as Exportada & { formato?: string; linguas?: Partial<Record<IdLingua, Exportada>> };
  if (d.formato !== "ritfer-pratica") throw new Error("Este arquivo não é uma exportação da prática do Ritfer.");
  const n = { eventos: 0, erros: 0, candidatos: 0, valores: 0 };
  let recente = 0;
  for (const l of Object.keys(LINGUAS) as IdLingua[]) {
    const deles = l === "en" ? d : d.linguas?.[l];
    if (deles) recente = Math.max(recente, await importarUma(l, deles, n));
  }
  // os dias da prática importada vão para a coleção na próxima abertura do Hoje (lib/dias.ts)
  try { localStorage.removeItem("ritfer:dias-pratica-juntados"); } catch { /* vale só agora */ }
  if (Date.now() - recente < 2 * 86_400_000) void import("../dias").then((m) => m.marcarPratica(recente)).catch(() => {});
  return n;
}
/** Junta a prática de uma língua e soma em `n` o que entrou; devolve quando foi o evento mais novo. */
async function importarUma(l: IdLingua, d: Exportada, n: { eventos: number; erros: number; candidatos: number; valores: number }): Promise<number> {
  const chaveEv = (e: Evento) => `${e.tipo}|${e.item}|${e.em}`;
  const temEv = new Set((await eventos({}, l)).map(chaveEv));
  // tudo numa transação: um arquivo grande não faz milhares de gravações, e ou entra tudo ou nada
  const mudancas: Mudanca[] = [];
  let recente = 0;
  for (const e of d.eventos ?? []) {
    if (temEv.has(chaveEv(e))) continue;
    const { id: _id, ...sem } = e as Evento & { id?: number };
    mudancas.push({ loja: "eventos", mudar: () => sem });
    temEv.add(chaveEv(e)); n.eventos++;
    recente = Math.max(recente, e.em);
  }
  const errosAqui = new Map((await erros(l)).map((x) => [x.padrao, x]));
  for (const x of d.erros ?? []) {
    const aqui = errosAqui.get(x.padrao);
    if (!aqui || x.ultimo > aqui.ultimo) { mudancas.push({ loja: "erros", chave: x.padrao, mudar: () => x }); n.erros++; }
  }
  const candAqui = new Map((await candidatos(true, l)).map((c) => [c.lema, c]));
  for (const c of d.candidatos ?? []) {
    const aqui = candAqui.get(c.lema);
    if (!aqui || c.em > aqui.em) { candAqui.set(c.lema, c); mudancas.push({ loja: "candidatos", chave: c.lema, mudar: () => c }); n.candidatos++; }
  }
  // as importadas respeitam o limite da caixa: as ativas mais antigas vão para o arquivo
  const ativos = [...candAqui.values()].filter((c) => !c.arquivado).sort((a, b) => a.em - b.em);
  for (const v of ativos.slice(0, Math.max(0, ativos.length - LIMITE_CANDIDATOS))) mudancas.push(arquivar(v.lema, true));
  const { mapa: valores } = await lerValores(l);
  for (const [k, v] of Object.entries(d.valores ?? {})) {
    const aqui = valores.get(k);
    let novo: unknown;
    if (k === "destaques" && Array.isArray(v)) {
      const mapa = new Map(((aqui as { id: string; vezes: number }[] | undefined) ?? []).map((x) => [x.id, x]));
      let mudou = false;
      for (const x of v as { id: string; vezes: number }[]) {
        const y = mapa.get(x.id);
        if (!y || x.vezes > y.vezes) { mapa.set(x.id, x); n.valores++; mudou = true; }
      }
      if (mudou) novo = [...mapa.values()];
    } else if (k.startsWith("tempo:") && v && typeof v === "object") {
      const maior = { ...(aqui as Record<string, number> | undefined) };
      let mudou = false;
      for (const [tipo, ms] of Object.entries(v as Record<string, number>)) {
        if (typeof ms === "number" && ms > (maior[tipo] ?? 0)) { maior[tipo] = ms; mudou = true; }
      }
      if (mudou || !aqui) { novo = maior; n.valores++; }
    } else if (aqui === undefined) { novo = v; n.valores++; }
    if (novo !== undefined) { const fixo = novo; mudancas.push({ loja: "kv", chave: k, mudar: () => fixo }); }
  }
  if (mudancas.length) {
    try { await gravarComOutraVez(deposito(l), mudancas); } catch (e) { throw new ErroPratica(e); }
  }
  return recente;
}
