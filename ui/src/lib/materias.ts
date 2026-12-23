// Ritfer: as matérias, que são o que a pessoa estuda: uma língua ou outro assunto.
//
// Um baralho de primeiro nível é uma matéria e os de dentro são os assuntos dela. Todos os baralhos de uma mesma
// língua formam uma matéria só, onde quer que estejam: quem tem "Frases", "Vocabulário" e "Idiomas::Inglês" estuda
// inglês, e não três coisas. Um baralho que só guarda outros ("Concurso", com "Inglês" e "Direito" dentro) se
// divide: o que é língua vai para a língua, e o resto continua com ele.
//
// Só tipos importados: roda também no teste (materias.teste.mjs).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { Baralho } from "./nucleo";
import type { IdLingua } from "./lingua/linguas";
import type { DeQue } from "./lingua/baralhos";

export interface Parte {
  id: number;
  /** o nome curto */
  nome: string;
  /** o nome inteiro no Anki ("Concurso::Direito") */
  caminho: string;
  /** o que há para hoje */
  n: number;
  total: number;
  baralho: Baralho;
}
export interface Materia {
  /** "es" para uma língua; "b" e o número do baralho para o resto */
  id: string;
  nome: string;
  lingua: IdLingua | null;
  /** os baralhos dela, na ordem em que se estuda; vazio numa língua que ainda não tem cartões */
  partes: Parte[];
  n: number;
  total: number;
}

export const paraHoje = (b: Pick<Baralho, "novos" | "aprendizado" | "revisao">): number => b.novos + b.aprendizado + b.revisao;
const NOMES: [IdLingua, RegExp][] = [
  ["en", /ingl[eê]s|english/i], ["es", /espanhol|espa[nñ]ol|spanish|castelhano/i], ["fr", /franc[eê]s|fran[cç]ais|french/i],
  ["de", /alem[aã]o|deutsch|german/i], ["ja", /japon[eê]s|japanese|日本語|\bjlpt\b/i],
];
/** A língua que o nome do baralho diz, se diz uma só. */
export function linguaDoNome(nome: string): IdLingua | null {
  const l = NOMES.filter(([, re]) => re.test(nome));
  return l.length === 1 ? l[0][0] : null;
}
const naoEhLingua = (d: DeQue | null | undefined): d is "outra" | null | undefined => !d || d === "outra";

/** Os cartões de cada língua num baralho, contando os de dentro. */
function cartoesPorLingua(b: Baralho, de: (id: number) => DeQue | null, m = new Map<IdLingua | null, number>()): Map<IdLingua | null, number> {
  const diretos = b.total - b.filhos.reduce((s, f) => s + f.total, 0);
  if (diretos > 0) { const d = de(b.id), l = naoEhLingua(d) ? null : d; m.set(l, (m.get(l) ?? 0) + diretos); }
  for (const f of b.filhos) cartoesPorLingua(f, de, m);
  return m;
}

/** Divide a árvore de baralhos em matérias. `de` é a língua de cada baralho (o palpite); `dita`, o que a pessoa disse. */
export function separar(arvore: Baralho[], de: (id: number) => DeQue | null, dita: (id: number) => DeQue | undefined = () => undefined, nomes: (l: IdLingua) => string = (l) => l): Materia[] {
  const linguas = new Map<IdLingua, Parte[]>(), outras: Materia[] = [];
  const curto = (n: string) => n.split("::").at(-1) ?? n;
  const parte = (b: Baralho, caminho: string): Parte => ({ id: b.id, nome: curto(b.nome), caminho, n: paraHoje(b), total: b.total, baralho: b });
  const daLingua = (l: IdLingua, p: Parte) => { (linguas.get(l) ?? linguas.set(l, []).get(l)!).push(p); };
  /** a língua do baralho inteiro; nula se não é língua; "dividir" quando ele só guarda coisas diferentes */
  const oQueE = (b: Baralho): IdLingua | null | "dividir" => {
    const d = dita(b.id);
    if (d) return d === "outra" ? null : d;
    const conta = cartoesPorLingua(b, de), achadas = [...conta].filter((x): x is [IdLingua, number] => x[0] !== null).sort((x, y) => y[1] - x[1]);
    const nome = linguaDoNome(curto(b.nome));
    if (nome && (!achadas.length || achadas[0][0] === nome)) return nome;
    if (!achadas.length && !b.filhos.some((f) => temDito(f))) return null;
    // uma língua só, e ela é a maior parte: as palavras soltas, que não dão sinal, são dela
    if (achadas.length === 1 && achadas[0][1] * 2 >= b.total) return achadas[0][0];
    const diretos = b.total - b.filhos.reduce((s, f) => s + f.total, 0);
    return b.filhos.length && diretos <= 0 ? "dividir" : null;
  };
  const temDito = (b: Baralho): boolean => dita(b.id) !== undefined || b.filhos.some(temDito);
  /** as partes que sobram para a matéria do baralho de cima */
  const repartir = (b: Baralho, caminho: string): Parte[] => {
    const e = oQueE(b);
    if (e === null) return [parte(b, caminho)];
    if (e !== "dividir") { daLingua(e, parte(b, caminho)); return []; }
    return b.filhos.flatMap((f) => repartir(f, `${caminho}::${curto(f.nome)}`));
  };
  for (const b of arvore) {
    // o filtrado vazio já passou, e o Padrão vazio nunca foi usado
    if (!b.total && (b.filtrado || b.id === 1)) continue;
    // o filtrado que a pessoa montou é uma sessão à parte, qualquer que seja a língua dele
    const l = b.filtrado ? [parte(b, b.nome)] : repartir(b, b.nome);
    if (l.length) outras.push({ id: `b${b.id}`, nome: curto(b.nome), lingua: null, partes: l, n: l.reduce((s, p) => s + p.n, 0), total: l.reduce((s, p) => s + p.total, 0) });
  }
  const prontas: Materia[] = [...linguas].map(([l, partes]) => ({ id: l, nome: nomes(l), lingua: l, partes, n: partes.reduce((s, p) => s + p.n, 0), total: partes.reduce((s, p) => s + p.total, 0) }));
  return ordenar([...prontas, ...outras]);
}
/** O que vem depois de um baralho na sessão do dia. */
export interface ProximoPasso {
  /** outro baralho da mesma matéria: segue sem pausa */
  mesma: boolean;
  nome: string; faltam: number;
  /** as matérias que ainda têm cartões hoje, na ordem em que vêm */
  outras: { id: string; nome: string; n: number }[];
  ir: () => void;
}

/** O que se sabe quando uma fila acaba. */
export interface DepoisDaqui {
  passo: ProximoPasso | null;
  /** cartões em aprendizado que ainda voltam hoje, mais tarde */
  maisTarde: number;
  feitasHoje: number; msHoje: number;
}

/** Sempre na mesma ordem, a do alfabeto: a lista não muda de lugar conforme o dia. */
export const ordenar = (l: Materia[]): Materia[] => [...l].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));

/** A busca do Anki que pega os cartões da matéria. */
export const buscaDaMateria = (m: Materia): string => {
  const l = m.partes.map((p) => `deck:"${p.caminho.replace(/([\\"*_])/g, "\\$1")}"`);
  return l.length === 1 ? l[0] : `(${l.join(" OR ")})`;
};
