// Ritfer: as classes de palavra do dicionário, ditas em português.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { Sentido } from "./conteudo";

const NOMES: Record<string, string> = {
  noun: "substantivo", name: "nome próprio", verb: "verbo", adj: "adjetivo", adv: "advérbio", pron: "pronome", det: "determinante", article: "artigo",
  prep: "preposição", conj: "conjunção", intj: "interjeição", num: "número", phrase: "expressão", contraction: "contração", particle: "partícula",
  prefix: "prefixo", suffix: "sufixo", counter: "contador", character: "ideograma", proverb: "provérbio", postp: "posposição", abbrev: "abreviação", symbol: "símbolo",
};
const GENEROS: Record<string, string> = { m: "masculino", f: "feminino", n: "neutro", mf: "masculino e feminino" };
/** "substantivo feminino", "verbo" */
export const nomeDaClasse = (s: Pick<Sentido, "classe" | "genero">): string =>
  (NOMES[s.classe] ?? s.classe) + (s.genero && (s.classe === "noun" || s.classe === "name") && GENEROS[s.genero] ? ` ${GENEROS[s.genero]}` : "");
