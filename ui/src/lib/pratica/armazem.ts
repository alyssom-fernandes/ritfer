// Ritfer: o armazém da prática, neste aparelho (IndexedDB "ritfer-pratica").
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Guarda o que os exercícios fora do FSRS produzem: os eventos de prática (tipo, item, acerto),
// o banco de erros por padrão, a caixa de candidatos, as gravações da pessoa e o tempo de
// leitura e de escuta por dia. Nada disso mexe no agendamento: só vira cartão quando a
// pessoa escolhe. Fica no aparelho (não sincroniza pelo AnkiWeb). Sem IndexedDB (navegação
// privada, por exemplo), tudo funciona em memória e some ao fechar.

export type TipoPratica =
  | "ditado" | "conectada" | "contraste" | "ordem-ouvida" | "escada" | "pares" | "historia" | "radio"
  | "dialogo" | "roleplay" | "sistema" | "fala" | "escrita" | "shadowing" | "transferencia" | "nivel" | "legenda" | "tema" | "reconstruir" | "acento";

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
const VERSAO = 1;
let banco: Promise<IDBDatabase | null> | null = null;

function abrir(): Promise<IDBDatabase | null> {
  banco ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(NOME, VERSAO);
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
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
      r.onblocked = () => ok(null);
    } catch {
      ok(null);
    }
  });
  return banco;
}

// em memória, quando o IndexedDB não está disponível
const memoria = {
  eventos: [] as Evento[], candidatos: new Map<string, Candidato>(), erros: new Map<string, ErroPadrao>(),
  gravacoes: [] as Gravacao[], kv: new Map<string, unknown>(),
};

function pedido<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, falha) => { r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
}
async function loja(nome: string, modo: IDBTransactionMode = "readonly"): Promise<IDBObjectStore | null> {
  const db = await abrir();
  return db ? db.transaction(nome, modo).objectStore(nome) : null;
}

// ---------------------------------------------------------------- eventos

export async function registrar(ev: Omit<Evento, "em" | "id"> & { em?: number }): Promise<void> {
  const e: Evento = { ...ev, em: ev.em ?? Date.now() };
  // o dia com prática vai para a coleção (lib/dias.ts), para a semana e a sequência serem as
  // mesmas nos aparelhos; só o número do dia, uma vez por dia
  // (eventos antigos, de uma importação, entram de uma vez na próxima abertura do Hoje)
  if (Date.now() - e.em < 2 * 86_400_000) void import("../dias").then((m) => m.marcarPratica(e.em)).catch(() => {});
  const l = await loja("eventos", "readwrite");
  if (!l) { memoria.eventos.push(e); return; }
  await pedido(l.add(e));
}

export async function eventos(filtro: { desde?: number; tipo?: TipoPratica } = {}): Promise<Evento[]> {
  const l = await loja("eventos");
  let lista: Evento[];
  if (!l) lista = memoria.eventos;
  else if (filtro.tipo) lista = await pedido(l.index("tipo").getAll(filtro.tipo)) as Evento[];
  // com data, só o trecho do índice: os eventos crescem com os anos e o iPhone lê tudo a cada aba
  else if (filtro.desde !== undefined) lista = await pedido(l.index("em").getAll(IDBKeyRange.lowerBound(filtro.desde))) as Evento[];
  else lista = await pedido(l.getAll()) as Evento[];
  return lista.filter((e) => (filtro.desde === undefined || e.em >= filtro.desde) && (!filtro.tipo || e.tipo === filtro.tipo));
}

/** Acertos por tipo de prática, em duas janelas: as últimas duas semanas e as duas anteriores. */
export async function resumoPorTipo(): Promise<Map<TipoPratica, { recente: [number, number]; antes: [number, number]; novoRecente: [number, number] }>> {
  const agora = Date.now(), quinzena = 14 * 86400000;
  const lista = await eventos({ desde: agora - 2 * quinzena });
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

export async function guardarCandidato(c: Omit<Candidato, "em"> & { em?: number }): Promise<void> {
  const todos = await candidatos(true);
  const antes = todos.find((x) => x.lema === c.lema);
  const novo: Candidato = { ...c, em: c.em ?? Date.now(), arquivado: false, vezes: (antes?.vezes ?? 0) + 1 };
  const ativos = todos.filter((x) => !x.arquivado && x.lema !== c.lema).sort((a, b) => a.em - b.em);
  const l = await loja("candidatos", "readwrite");
  if (!l) {
    memoria.candidatos.set(novo.lema, novo);
  } else {
    await pedido(l.put(novo));
  }
  if (ativos.length + 1 > LIMITE_CANDIDATOS) {
    for (const v of ativos.slice(0, ativos.length + 1 - LIMITE_CANDIDATOS)) await arquivarCandidato(v.lema, true);
  }
}

export async function candidatos(comArquivados = false): Promise<Candidato[]> {
  const l = await loja("candidatos");
  const lista = l ? (await pedido(l.getAll()) as Candidato[]) : [...memoria.candidatos.values()];
  return lista.filter((c) => comArquivados || !c.arquivado).sort((a, b) => b.em - a.em);
}

export async function arquivarCandidato(lema: string, sim = true): Promise<void> {
  const l = await loja("candidatos", "readwrite");
  if (!l) { const c = memoria.candidatos.get(lema); if (c) c.arquivado = sim; return; }
  const c = await pedido(l.get(lema)) as Candidato | undefined;
  if (c) await pedido(l.put({ ...c, arquivado: sim }));
}

export async function removerCandidatos(lemas: string[]): Promise<void> {
  const l = await loja("candidatos", "readwrite");
  for (const lema of lemas) {
    if (!l) memoria.candidatos.delete(lema);
    else await pedido(l.delete(lema));
  }
}

// ---------------------------------------------------------------- banco de erros

export async function registrarErro(padrao: string, rotulo: string, exemplo?: { errado: string; certo: string }): Promise<void> {
  const l = await loja("erros", "readwrite");
  const atual = l ? (await pedido(l.get(padrao)) as ErroPadrao | undefined) : memoria.erros.get(padrao);
  const e: ErroPadrao = atual ?? { padrao, rotulo, vezes: 0, ultimo: 0, acertosDepois: 0, exemplos: [] };
  e.vezes++;
  e.ultimo = Date.now();
  e.acertosDepois = 0;
  e.rotulo = rotulo;
  if (exemplo && !e.exemplos.some((x) => x.errado === exemplo.errado)) e.exemplos = [{ ...exemplo, em: Date.now() }, ...e.exemplos].slice(0, 12);
  if (!l) memoria.erros.set(padrao, e);
  else await pedido(l.put(e));
}

/** Um acerto no padrão: três seguidos tiram o padrão da fila de reparo. */
export async function acertoNoPadrao(padrao: string): Promise<void> {
  const l = await loja("erros", "readwrite");
  const e = l ? (await pedido(l.get(padrao)) as ErroPadrao | undefined) : memoria.erros.get(padrao);
  if (!e) return;
  e.acertosDepois++;
  if (!l) memoria.erros.set(padrao, e);
  else await pedido(l.put(e));
}

export async function erros(): Promise<ErroPadrao[]> {
  const l = await loja("erros");
  const lista = l ? (await pedido(l.getAll()) as ErroPadrao[]) : [...memoria.erros.values()];
  return lista.sort((a, b) => (b.acertosDepois < 3 ? 1 : 0) - (a.acertosDepois < 3 ? 1 : 0) || b.ultimo - a.ultimo);
}

/** Os padrões que ainda pedem reparo (menos de 3 acertos seguidos depois do último erro). */
export async function errosPendentes(): Promise<ErroPadrao[]> {
  return (await erros()).filter((e) => e.acertosDepois < 3);
}

// ---------------------------------------------------------------- gravações

/** Guarda no máximo este tanto de gravações por item: a primeira e as mais recentes. */
const POR_ITEM = 3;

let idMemoria = 0;

export async function guardarGravacao(g: Omit<Gravacao, "id" | "em">): Promise<void> {
  const nova: Gravacao = { ...g, em: Date.now() };
  // a leitura vem antes de abrir a transação de escrita: um await no meio fecha a transação
  // (sem pedido pendente, o IndexedDB a encerra) e o add seguinte falha
  const ja = await gravacoes(g.chave);
  const l = await loja("gravacoes", "readwrite");
  if (!l) memoria.gravacoes.push({ ...nova, id: ++idMemoria });
  else await pedido(l.add(nova));
  // fica a primeira (para comparar a evolução) e as mais recentes
  if (ja.length + 1 > POR_ITEM) {
    const apagar = ja.slice(1, ja.length + 1 - POR_ITEM + 1);
    for (const x of apagar) await apagarGravacao(x.id!);
  }
}

export async function gravacoes(chave?: string): Promise<Gravacao[]> {
  const l = await loja("gravacoes");
  let lista: Gravacao[];
  if (!l) lista = memoria.gravacoes.filter((g) => !chave || g.chave === chave);
  else lista = chave ? (await pedido(l.index("chave").getAll(chave)) as Gravacao[]) : (await pedido(l.getAll()) as Gravacao[]);
  return lista.sort((a, b) => a.em - b.em);
}

export async function apagarGravacao(id: number): Promise<void> {
  const l = await loja("gravacoes", "readwrite");
  if (!l) { memoria.gravacoes = memoria.gravacoes.filter((g) => g.id !== id); return; }
  await pedido(l.delete(id));
}

// ---------------------------------------------------------------- chave e valor (tempo, preferências)

export async function lerKv<T>(chave: string, padrao: T): Promise<T> {
  const l = await loja("kv");
  if (!l) return (memoria.kv.get(chave) as T) ?? padrao;
  const v = await pedido(l.get(chave));
  return (v as T) ?? padrao;
}

export async function gravarKv(chave: string, valor: unknown): Promise<void> {
  const l = await loja("kv", "readwrite");
  if (!l) { memoria.kv.set(chave, valor); return; }
  await pedido(l.put(valor, chave));
}

// o dia local (sv dá AAAA-MM-DD): pelo UTC, o que se lê depois das 21h no Brasil caía no dia seguinte
export const dia = (ms = Date.now()) => new Date(ms).toLocaleDateString("sv");
export type TipoTempo = "leitura" | "escuta" | "video" | "fala";

/** Soma tempo de contato com o idioma (leitura, escuta, vídeo, fala) no dia de hoje. */
export async function somarTempo(tipo: TipoTempo, ms: number): Promise<void> {
  if (ms < 1000) return;
  const chave = `tempo:${dia()}`;
  const atual = await lerKv<Record<TipoTempo, number>>(chave, { leitura: 0, escuta: 0, video: 0, fala: 0 });
  // uma sessão esquecida aberta não conta mais que 30 minutos de uma vez
  atual[tipo] = (atual[tipo] ?? 0) + Math.min(ms, 30 * 60000);
  await gravarKv(chave, atual);
}

/** O tempo dos últimos `n` dias, contando hoje (n chaves de dia). */
export const tempoDosUltimosDias = (n: number) => tempoTotal(Date.now() - (n - 1) * 86400000);

/** O tempo de contato somado por tipo, desde uma data (ou desde sempre). */
export async function tempoTotal(desdeMs = 0): Promise<Record<TipoTempo, number>> {
  const l = await loja("kv");
  const total: Record<TipoTempo, number> = { leitura: 0, escuta: 0, video: 0, fala: 0 };
  const desde = dia(desdeMs || 0);
  const somar = (chave: string, v: Record<TipoTempo, number>) => {
    if (!chave.startsWith("tempo:") || chave.slice(6) < desde) return;
    for (const k of Object.keys(total) as TipoTempo[]) total[k] += v[k] ?? 0;
  };
  if (!l) { for (const [k, v] of memoria.kv) somar(k, v as Record<TipoTempo, number>); return total; }
  const chaves = await pedido(l.getAllKeys()) as string[];
  const valores = await pedido(l.getAll()) as Record<TipoTempo, number>[];
  chaves.forEach((k, i) => somar(k, valores[i]));
  return total;
}

/** Mede o tempo enquanto a tela está visível; chame o retorno para parar e somar. */
export function cronometro(tipo: TipoTempo): () => void {
  let inicio = document.visibilityState === "visible" ? Date.now() : 0;
  // grava a cada vez que a tela some: o iOS encerra o PWA em segundo plano sem rodar a limpeza
  const gravar = () => {
    if (!inicio) return;
    const ms = Date.now() - inicio;
    inicio = 0;
    void somarTempo(tipo, ms);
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

/** Tudo o que a prática guardou neste aparelho, em JSON aberto (sem as gravações de voz, que
 *  são áudio): eventos, erros, palavras guardadas e os valores avulsos (tempo, preferências). */
export async function exportarPratica(): Promise<string> {
  const todos = async (nome: string) => {
    const l = await loja(nome);
    return l ? await pedido(l.getAll()) : [];
  };
  const kv: Record<string, unknown> = {};
  const l = await loja("kv");
  if (l) {
    const chaves = await pedido(l.getAllKeys()) as IDBValidKey[];
    const valores = await pedido(l.getAll()) as unknown[];
    chaves.forEach((k, i) => { kv[String(k)] = valores[i]; });
  }
  return JSON.stringify({
    formato: "ritfer-pratica", versao: 1, exportado: new Date().toISOString(),
    eventos: await todos("eventos"), erros: await todos("erros"), candidatos: await todos("candidatos"), valores: kv,
  }, null, 1);
}

/** Junta neste aparelho a prática exportada de outro (o JSON de exportarPratica). Nada é apagado:
 *  eventos que faltam entram; erros e palavras guardadas ficam com a versão mais recente; os
 *  destaques se juntam pelo texto; o tempo de cada dia fica com o maior valor de cada tipo
 *  (somar contaria duas vezes ao importar o mesmo arquivo de novo, ou um arquivo que já trouxe o
 *  tempo daqui); outros valores só entram se aqui não existirem. */
export async function importarPratica(texto: string): Promise<{ eventos: number; erros: number; candidatos: number; valores: number }> {
  const d = JSON.parse(texto) as { formato?: string; eventos?: Evento[]; erros?: ErroPadrao[]; candidatos?: Candidato[]; valores?: Record<string, unknown> };
  if (d.formato !== "ritfer-pratica") throw new Error("Este arquivo não é uma exportação da prática do Ritfer.");
  const n = { eventos: 0, erros: 0, candidatos: 0, valores: 0 };
  const chaveEv = (e: Evento) => `${e.tipo}|${e.item}|${e.em}`;
  const temEv = new Set((await eventos()).map(chaveEv));
  // os dias da prática importada vão para a coleção na próxima abertura do Hoje (lib/dias.ts)
  try { localStorage.removeItem("ritfer:dias-pratica-juntados"); } catch { /* vale só agora */ }
  for (const e of d.eventos ?? []) {
    if (temEv.has(chaveEv(e))) continue;
    const { id: _id, ...sem } = e as Evento & { id?: number };
    await registrar(sem); temEv.add(chaveEv(e)); n.eventos++;
  }
  const le = await loja("erros", "readwrite");
  for (const x of d.erros ?? []) {
    if (!le) break;
    const aqui = await pedido(le.get(x.padrao)) as ErroPadrao | undefined;
    if (!aqui || x.ultimo > aqui.ultimo) { await pedido(le.put(x)); n.erros++; }
  }
  const lc = await loja("candidatos", "readwrite");
  for (const c of d.candidatos ?? []) {
    if (!lc) break;
    const aqui = await pedido(lc.get(c.lema)) as Candidato | undefined;
    if (!aqui || c.em > aqui.em) { await pedido(lc.put(c)); n.candidatos++; }
  }
  // as importadas respeitam o limite da caixa: as ativas mais antigas vão para o arquivo
  const ativos = (await candidatos()).sort((a, b) => a.em - b.em);
  for (const v of ativos.slice(0, Math.max(0, ativos.length - LIMITE_CANDIDATOS))) await arquivarCandidato(v.lema, true);
  for (const [k, v] of Object.entries(d.valores ?? {})) {
    if (k === "destaques" && Array.isArray(v)) {
      const aqui = await lerKv<{ id: string; vezes: number }[]>("destaques", []);
      const mapa = new Map(aqui.map((x) => [x.id, x]));
      for (const x of v as { id: string; vezes: number }[]) {
        const y = mapa.get(x.id);
        if (!y || x.vezes > y.vezes) { mapa.set(x.id, x); n.valores++; }
      }
      await gravarKv("destaques", [...mapa.values()]);
    } else if (k.startsWith("tempo:") && v && typeof v === "object") {
      const aqui = await lerKv<Record<string, number> | undefined>(k, undefined);
      if (!aqui) { await gravarKv(k, v); n.valores++; continue; }
      let mudou = false;
      for (const [tipo, ms] of Object.entries(v as Record<string, number>)) {
        if (typeof ms === "number" && ms > (aqui[tipo] ?? 0)) { aqui[tipo] = ms; mudou = true; }
      }
      if (mudou) { await gravarKv(k, aqui); n.valores++; }
    } else if ((await lerKv<unknown>(k, undefined)) === undefined) {
      await gravarKv(k, v); n.valores++;
    }
  }
  return n;
}
