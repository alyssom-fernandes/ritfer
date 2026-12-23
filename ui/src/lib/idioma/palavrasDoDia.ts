// Ritfer: as palavras do dia. As palavras mais frequentes (pela lista do pacote) que a pessoa
// ainda não sabe, segundo o motor de palavras conhecidas; cada uma com a frase mais
// compreensível do acervo, pronta para virar cartão num toque.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// A lista do dia fica guardada neste aparelho: criar um cartão ou marcar "já sei" não puxa
// outra palavra no lugar (senão a lista nunca acabaria); "Mais 5" pede outras de propósito.

import { lingua } from "../lingua/atual.svelte";
import { lema, type Conhecimento } from "./conhecidas";
import { candidatas, type Candidata } from "./fabrica";
import { dicionario, frequencia, type Verbete } from "./pacote";

export const POR_DIA = 5;
/** uma lista por língua (a do inglês guarda a chave de sempre) */
const chave = () => "ritfer:palavras-do-dia" + (lingua.id === "en" ? "" : `-${lingua.id}`);

/** Só o inglês precisa desta lista: nas outras, o dicionário já marca os nomes. A lista de frequência vem das frases do Tatoeba: nomes de gente e de lugar aparecem lá no
 *  alto (Tom, Mary, Boston). Estes, entre as 3.000 primeiras, não servem de cartão. */
const NOMES = new Set(("tom mary john alice ken jim bob jack tony mike boston australia china japan york africa america " +
  "india europe france mars google mr mrs ms brazil tokyo washington paris asia canada korea mexico russia texas chicago " +
  "jackson germany london spain italy harvard england angeles fuji nobel " +
  // os que apareciam entre as 12.000 primeiras: nas frases do acervo, quase só com maiúscula
  "martin david virginia joe el maria jersey daniel george illinois hong mani sam william jack paul adams einstein apollo coco " +
  "ghana jean miami johns tina louis shanghai joseph chan oscar albert alaska titan richard richards sudan leo peter alexander " +
  "chad morocco ford facebook android twitter instagram youtube tiktok google hollywood benjamin jacob jacobs oliver caroline " +
  "jonah edward edwards henry vietnam netherlands norway switzerland singapore mali zimbabwe mozambique bolivia panama laos " +
  "iceland cameroon mississippi alabama austin hamilton lewis timothy steven nathan felix robin joshua brooks lee han bale " +
  "beryl adam earl mason phoenix usa eu esa cnn cdc bmi rna mrna gale draco bani ti ma pa las danielle daniels pew dev ids mart " +
  "jasmine amma tamil malik devi nina congo").split(" "));
/** palavras gramaticais muito comuns: são sabidas cedo e rendem cartões ruins */
const GRAMATICAIS = new Set(("a an the i you he she it we they me him her us them my your his its our their this that these " +
  "those is are was were be been am do does did have has had will would can could shall should may might must to of in on at " +
  "by for with from up down out over into about as and or but so if not no yes there here then than when where what who " +
  "which how why all some any very too also just only even oh ok").split(" "));
const CLASSES_FORA = new Set(["det", "pron", "prep", "conj", "particle", "intj", "article", "name", "contraction"]);

/** nome de gente, de lugar ou de marca: não é vocabulário para sugerir nem para testar */
export const ehNome = (w: string) => lingua.id === "en" && NOMES.has(w.toLowerCase());
const gramatical = (w: string) => lingua.id === "en" && GRAMATICAIS.has(w);

export interface PalavraDoDia { lema: string; posto: number }
interface Guardado { dia: string; palavras: PalavraDoDia[] }

/** o dia local (AAAA-MM-DD): a lista troca à meia-noite deste aparelho */
export function hoje(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ler(): Guardado | null {
  try {
    const g = JSON.parse(localStorage.getItem(chave()) ?? "null") as Guardado | null;
    return g && g.dia === hoje() && Array.isArray(g.palavras) ? g : null;
  } catch { return null; }
}
function gravar(g: Guardado) {
  try { localStorage.setItem(chave(), JSON.stringify(g)); } catch { /* vale só agora */ }
}

/** A lista de hoje, se já foi escolhida (para a biblioteca mostrar sem carregar o dicionário). */
export function listaGuardada(): PalavraDoDia[] | null {
  return ler()?.palavras ?? null;
}

/** serve de cartão: tem tradução em português e não é só palavra gramatical */
export function serve(v: Verbete | undefined): boolean {
  if (!v) return false;
  const comPt = v.sentidos.filter((s) => s.pt.length);
  return comPt.length > 0 && !CLASSES_FORA.has(comPt[0].classe);
}

/** As próximas `n` palavras mais frequentes que a pessoa não sabe, sem as de `fora`. */
export async function escolher(k: Conhecimento, n: number, fora: Set<string>): Promise<PalavraDoDia[]> {
  const [freq, d] = await Promise.all([frequencia(), dicionario()]);
  const out: PalavraDoDia[] = [];
  const vistos = new Set<string>();
  for (const [w, posto] of freq) {
    if (out.length >= n) break;
    if ((w.length < 2 && lingua.id !== "ja") || ehNome(w) || gramatical(w)) continue;
    const l = lema(w);
    if (vistos.has(l) || fora.has(l) || ehNome(l) || gramatical(l)) continue;
    vistos.add(l);
    // só a palavra nova de verdade: "estudando" já está num cartão; vista, suposta e sei contam como sabidas
    if (k.estado(l) !== "nova" || !serve(d[l])) continue;
    out.push({ lema: l, posto });
  }
  return out;
}

/** A lista de hoje: a guardada, ou uma nova (a guardada de ontem não vale). */
export async function palavrasDeHoje(k: Conhecimento): Promise<PalavraDoDia[]> {
  const g = ler();
  if (g) return g.palavras;
  const palavras = await escolher(k, POR_DIA, new Set());
  gravar({ dia: hoje(), palavras });
  return palavras;
}

/** Mais `POR_DIA` palavras no fim da lista de hoje (as já mostradas ficam de fora). */
export async function maisPalavras(k: Conhecimento): Promise<PalavraDoDia[]> {
  const g = ler() ?? { dia: hoje(), palavras: [] };
  const fora = new Set(g.palavras.map((p) => p.lema));
  const novas = await escolher(k, POR_DIA, fora);
  const palavras = [...g.palavras, ...novas];
  gravar({ ...g, palavras });
  return palavras;
}

/** A frase do acervo mais fácil com a palavra (a primeira da fábrica), ou null. */
export async function melhorFrase(l: string, k: Conhecimento): Promise<Candidata | null> {
  return (await candidatas(l, k))[0] ?? null;
}
