// Ritfer: as provas marcadas. A data de cada uma mora na coleção ("ritfer:provas", pelo número do baralho) e
// sincroniza pelo AnkiWeb: marcada no celular, aparece no computador. As contas são as de conta.ts.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { nucleo } from "../nucleo";
import { dataLocal, gravarHabito, lerHabito } from "../habito";
import { materias } from "../materias.svelte";
import type { Materia } from "../materias";
import type { Baralho } from "../nucleo";
import { ehData, momento, parteDeHoje, type Contas, type Marcada, type Momento } from "./conta";

const CHAVE = "ritfer:provas";
type Provas = Record<string, Marcada>;
let todas = $state.raw<Provas>({});
let pronto = $state(false);
/** o dia de hoje pelo relógio deste aparelho: uma prova é um dia do calendário */
let hoje = $state(dataLocal(new Date()));
/** de madrugada, o dia do calendário já virou e o do núcleo (que vira às 4 h) ainda não: um dia a menos na conta da reta */
let madrugada = 0;

const limpar = (v: unknown): Provas => Object.fromEntries(Object.entries((v ?? {}) as Record<string, Partial<Marcada>>)
  .filter(([id, m]) => Number(id) > 0 && ehData(m?.data)).map(([id, m]) => [id, { ...m, data: m.data!, desde: ehData(m.desde) ? m.desde : hoje }]));

export const provas = {
  get pronto() { return pronto; },
  get hoje() { return hoje; },
  /** a prova deste baralho */
  de: (baralhoId: number | null | undefined): Marcada | null => (baralhoId ? todas[baralhoId] ?? null : null),
  /** a prova da matéria: a do baralho dela ou, numa língua, a mais próxima entre os dela */
  daMateria(m: Materia | null | undefined): { baralho: number; marcada: Marcada; quando: Momento } | null {
    if (!m) return null;
    const ids = m.lingua ? m.partes.map((p) => p.id) : [Number(m.id.slice(1))];
    const l = ids.filter((id) => todas[id]).map((id) => ({ baralho: id, marcada: todas[id], quando: momento(todas[id], hoje) }));
    return l.sort((a, b) => (a.quando.dias < 0 ? 1e6 : a.quando.dias) - (b.quando.dias < 0 ? 1e6 : b.quando.dias))[0] ?? null;
  },
};

/** Lê de novo (ao abrir, ao sincronizar, ao virar o dia). */
export async function lerProvas(): Promise<void> {
  hoje = dataLocal(new Date());
  const [lidas, r] = await Promise.all([nucleo.lerConfig(CHAVE).catch(() => null).then(limpar), nucleo.resumo().catch(() => null)]);
  madrugada = r?.proximo_dia_ms && dataLocal(new Date(r.proximo_dia_ms - 86_400_000)) < hoje ? 1 : 0;
  todas = lidas;
  pronto = true;
}
async function gravar(novas: Provas): Promise<void> {
  await nucleo.gravarConfig(CHAVE, novas);
  todas = novas;
}
export async function marcar(baralhoId: number, data: string): Promise<void> {
  const era = todas[baralhoId];
  // outra data para a mesma prova: o que valia antes dela continua guardado
  await gravar({ ...todas, [baralhoId]: { ...era, data, desde: hoje } });
}
/** Tira a data, e os novos por dia voltam ao que eram. */
export async function tirar(baralhoId: number): Promise<void> {
  const era = todas[baralhoId];
  if (era && "antes" in era) await nucleo.provaRitmo(baralhoId, era.antes ?? null);
  const { [baralhoId]: _sai, ...ficam } = todas;
  await gravar(ficam);
}
/** Os novos por dia até a prova. O limite de antes se guarda uma vez só, para a data sair sem deixar rastro. */
export async function mudarRitmo(baralhoId: number, novos: number): Promise<number> {
  const r = await nucleo.provaRitmo(baralhoId, novos), era = todas[baralhoId];
  if (era && !("antes" in era)) await gravar({ ...todas, [baralhoId]: { ...era, antes: r.antes } });
  return r.novos;
}
export interface FinalDeHoje { materia: Materia; baralho: number; /** quantos cartões a parte de hoje ainda pede */ resta: number; /** dias já corridos da reta, para o núcleo */ desde: number; quando: Momento }
/** As revisões finais que ainda pedem algo hoje, uma por prova na reta final. */
export async function finaisDeHoje(): Promise<FinalDeHoje[]> {
  const l = materias.lista.flatMap((m) => { const p = provas.daMateria(m); return p && p.quando.fase === "reta" ? [{ materia: m, baralho: p.baralho, quando: p.quando }] : []; });
  const c = await Promise.all(l.map(async (x) => ({ ...x, desde: x.quando.naReta, resta: parteDeHoje(await contasDe(x.baralho, x.quando), x.quando).resta })));
  return c.filter((x) => x.resta > 0);
}
/** No dia da prova, o que falta é o que ainda não foi visto hoje (para aquecer); na reta, o que não passou desde que ela começou. */
export const contasDe = (baralhoId: number, m: Momento): Promise<Contas> => nucleo.provaContas(baralhoId, Math.max(0, m.dias), m.fase === "hoje" ? 1 : m.naReta && Math.max(1, m.naReta - madrugada));

/** O "Plano por data" dos Ajustes virou a prova de cada matéria: a data que já existia vem para cá, uma vez. */
export async function trazerPlanoAntigo(): Promise<void> {
  const h = await lerHabito(), d = h.data;
  if (!d) return;
  if (ehData(d.quando) && d.quando >= hoje) {
    const achar = (l: Baralho[], caminho: string): number | null => { for (const b of l) { const n = caminho ? `${caminho}::${b.nome.split("::").at(-1)}` : b.nome; if (n === d.baralho) return b.id; const f = achar(b.filhos, n); if (f) return f; } return null; };
    const arvore = d.baralho ? (await nucleo.baralhos()).baralhos : [];
    const ids = d.baralho ? [achar(arvore, "")] : materias.lista.filter((m) => !m.lingua && m.total).map((m) => Number(m.id.slice(1)));
    const novas = { ...todas };
    for (const id of ids) if (id && !novas[id]) novas[id] = { data: d.quando, desde: hoje };
    await gravar(novas);
  }
  await gravarHabito({ ...h, data: null });
}
