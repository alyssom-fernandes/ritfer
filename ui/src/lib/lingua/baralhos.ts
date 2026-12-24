// Ritfer: o que cada baralho é: uma das línguas ou outra matéria. A voz, o dicionário e as palavras
// conhecidas seguem isto.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O que a pessoa diz fica na configuração da coleção ("ritfer:linguas") e sincroniza; vale para os baralhos
// de dentro também. O que ela não disse é palpite, refeito a cada leitura: o tipo de nota do Ritfer diz a
// língua; sem ele, as palavras mais comuns nos campos. Na dúvida, o baralho fica sem língua.

import { nucleo, type Baralho, type NotasEstudo } from "../nucleo";
import { linguaDosCampos } from "./adivinhar";
import { ehLingua, LINGUAS, type IdLingua } from "./linguas";

export type DeQue = IdLingua | "outra";
const CHAVE = "ritfer:linguas";

export async function ditos(): Promise<Record<string, DeQue>> {
  const v = (await nucleo.lerConfig(CHAVE).catch(() => null)) as Record<string, unknown> | null;
  return Object.fromEntries(Object.entries(v ?? {}).filter((x): x is [string, DeQue] => ehLingua(x[1]) || x[1] === "outra"));
}
/** `null` volta para o palpite. */
export async function dizer(baralho: number, oque: DeQue | null): Promise<void> {
  const d = await ditos();
  sabidos.clear();
  if (oque) d[baralho] = oque; else delete d[baralho];
  await nucleo.gravarConfig(CHAVE, d);
}

/** O nome do tipo de nota que o app cria para cada língua (o do inglês é o de sempre, sem o nome dela). */
export const tipoDeNota = (l: IdLingua): string => (l === "en" ? "Ritfer Idioma" : `Ritfer Idioma (${LINGUAS[l].nome})`);
const DO_TIPO = new Map((Object.keys(LINGUAS) as IdLingua[]).map((l) => [tipoDeNota(l), l]));

const semHtml = (s: string) => s.replace(/<(rt|rp)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>|\[(?:sound|anki):[^\]]*\]|\[\/anki:tts\]/g, " ").replace(/&[a-z]+;/g, " ");
/** O palpite de cada baralho que tem notas; nulo quando não dá para dizer. */
export function palpites(r: NotasEstudo): Map<number, DeQue | null> {
  const tipos = new Map(r.tipos.map((t) => [t.id, DO_TIPO.get(t.nome.replace(/\+$/, ""))])), por = new Map<number, { notas: NotasEstudo["notas"]; tipo?: IdLingua }>();
  for (const n of r.notas) {
    const b = n.cartoes[0]?.baralho;
    if (b === undefined) continue;
    const x = por.get(b) ?? por.set(b, { notas: [] }).get(b)!;
    x.tipo ??= tipos.get(n.mid);
    x.notas.push(n);
  }
  // 60 notas bastam para reconhecer a língua, tiradas do baralho inteiro: só as primeiras (ou só as últimas) contam
  // o que foi criado num dia, e não o que o baralho é
  const amostra = <T>(l: T[]): T[] => (l.length <= 60 ? l : Array.from({ length: 60 }, (_, i) => l[Math.floor((i * l.length) / 60)]));
  return new Map([...por].map(([b, x]) => [b, x.tipo ?? linguaDosCampos(amostra(x.notas).map((n) => n.campos.slice(0, 6).map((c) => semHtml(c).slice(0, 300))))]));
}

/** De quem é cada baralho, com o que a pessoa disse na frente do palpite. */
export function resolver(arvore: Baralho[], ditas: Record<string, DeQue>, chutes: Map<number, DeQue | null>): Map<number, DeQue | null> {
  const out = new Map<number, DeQue | null>();
  const andar = (bs: Baralho[], herdada: DeQue | null) => {
    for (const b of bs) {
      const dita = ditas[b.id] ?? herdada;
      out.set(b.id, dita ?? chutes.get(b.id) ?? null);
      andar(b.filhos, dita);
    }
  };
  andar(arvore, null);
  return out;
}
/** A língua de alguns baralhos, sem ler a coleção inteira: o que a pessoa disse (nele ou num de cima) e, sem isso,
 *  o palpite por até 60 cartões de cada um. É o que o estudo e a escuta usam para a voz e o dicionário. */
const sabidos = new Map<number, DeQue | null>();
/** Até 60 cartões: os mais novos, os do meio e os mais velhos. Só com os mais novos, oito cartões de Direito criados
 *  hoje num baralho de inglês com 800 mudavam a matéria dele. */
async function amostraDe(id: number): Promise<{ pergunta: string; resposta: string }[]> {
  const a = await nucleo.buscar(`did:${id}`, 20), resto = a.total - a.itens.length;
  if (resto <= 0) return a.itens;
  if (resto <= 40) return [...a.itens, ...(await nucleo.buscar(`did:${id}`, 40, 20)).itens];
  const [b, c] = await Promise.all([Math.floor(a.total / 2), a.total - 20].map((de) => nucleo.buscar(`did:${id}`, 20, de)));
  return [...a.itens, ...b.itens, ...c.itens];
}
export async function linguaDe(ids: number[]): Promise<Map<number, DeQue | null>> {
  const falta = [...new Set(ids)].filter((id) => !sabidos.has(id));
  if (falta.length) {
    const [arvore, d] = await Promise.all([nucleo.baralhos().then((x) => x.baralhos), ditos()]), base = resolver(arvore, d, new Map());
    for (const id of falta) {
      const dito = base.get(id);
      if (dito) { sabidos.set(id, dito); continue; }
      const itens = await amostraDe(id).catch(() => []);
      sabidos.set(id, itens.length ? linguaDosCampos(itens.map((x) => [semHtml(x.pergunta).slice(0, 300), semHtml(x.resposta).slice(0, 300)])) : null);
    }
  }
  return new Map(ids.map((id) => [id, sabidos.get(id) ?? null]));
}
export async function linguasDosBaralhos(notas?: NotasEstudo): Promise<Map<number, DeQue | null>> {
  const [arvore, d, r] = await Promise.all([nucleo.baralhos().then((x) => x.baralhos), ditos(), notas ?? nucleo.notasEstudo()]);
  return resolver(arvore, d, palpites(r));
}
