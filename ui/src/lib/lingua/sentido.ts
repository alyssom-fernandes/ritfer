// Ritfer: o sentido que a palavra tem nesta frase. O dicionário traz uma ordem só ("cough": tossir, tosse), e a frase
// pede outra: "Do you have a cough?" é tosse. Quem decide primeiro é a tradução da própria frase; quando ela não
// mostra nenhuma das traduções do verbete, ou mostra as de duas classes, decide a palavra de antes ("a cough", "I cough").
// Nada é inventado: a função só muda a ordem do que o dicionário já diz.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { IdLingua } from "./linguas";
import type { Sentido, Verbete } from "./conteudo";

const DE_CONTEUDO = new Set(["noun", "verb", "adj", "adv", "intj", "num"]);
const liso = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** o começo das formas que não saem do radical */
const IRREGULARES: Record<string, RegExp> = {
  ser: /^(sou|es|e|somos|sao|era|eram|foi|foram|fui|seja|sejam|sera|serao|seria|sido|sendo)$/, estar: /^(est|esta$)/, ir: /^(vou|vai|vamos|vao|foi|foram|fui|ia|iam|ira|irao|iria|va|ido|indo)$/,
  ter: /^(tenho|tem|temos|tinh|tive|teve|tiver|tera|terei|teria|tenha|tido|tendo)/, vir: /^(venho|vem|vim|veio|viera|vinha|vira|viria|venha|vindo|viemos)/, ver: /^(vejo|ve|veem|vemos|vi|viu|viram|via|veja|visto|vendo|vera|vimos)$/,
  fazer: /^(fac|faz|fiz|fez|feit|fara|farei|faria)/, dizer: /^(dig|diz|diss|dit|dira|direi|diria)/, trazer: /^(trag|traz|troux|trara|traria)/, poder: /^(pod|poss|pud)/,
  querer: /^(quer|quis|queir)/, saber: /^(sei|sab|soub|saib)/, dar: /^(dou|da|damos|dao|dei|deu|deram|dava|de|deem|dara|daria|dado|dando)$/, por: /^(ponh|poe|pus|punh|post|pora|poria|pondo)/,
  ler: /^(leio|le|leem|lemos|li|leu|leram|lia|leia|lido|lendo|lera)$/, sair: /^(sai|say)/, cair: /^(cai)/, ouvir: /^(ouv|ouc)/, pedir: /^(ped|pec)/, perder: /^(perd|perc)/, dormir: /^(dorm|durm)/, sentir: /^(sent|sint)/, seguir: /^(segu|sig)/, vestir: /^(vest|vist)/,
};
const FIM_DE_VERBO = /^(o|a|as|am|amos|ei|ou|aram|ava|avam|avamos|ado|ada|ados|adas|ando|ar|arei|ara|arao|aria|ariam|e|es|em|emos|i|iu|eu|eram|ia|iam|iamos|ido|ida|idos|idas|endo|indo|er|ir|era|ira|irao|erao|eria|iria|imos|asse|esse|isse|assem|essem|issem|arem|erem|irem|armos|ermos|irmos|e-.*|a-.*|ar-.*)$/;

/** 3: a palavra igual; 2: uma flexão dela; 0: não está na frase. Tradução de duas palavras vale pela expressão inteira. */
export function naTraducao(glosa: string, classe: string, pt: string): 0 | 2 | 3 {
  const g = liso(glosa).replace(/\s*\([^)]*\)/g, "").replace(/[^\p{L}\s-]/gu, "").trim(); if (!g) return 0;
  const frase = liso(pt), ps: string[] = frase.match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];
  if (/\s/.test(g)) return ` ${ps.join(" ")} `.includes(` ${g} `) ? 3 : 0;
  if (ps.includes(g)) return 3;
  if (classe === "verb") {
    if (IRREGULARES[g]) return ps.some((p) => IRREGULARES[g].test(p)) ? 2 : 0;
    if (!/(ar|er|ir)$/.test(g) || g.length < 5) return 0;
    // ficar, fiquei; pagar, paguei; começar, comecei (sem o cedilha já é igual)
    const r = g.slice(0, -2), raizes = [r, r.replace(/c$/, "qu"), r.replace(/g$/, "gu"), r.replace(/gu$/, "g")];
    return ps.some((p) => raizes.some((x) => p.startsWith(x) && FIM_DE_VERBO.test(p.slice(x.length)))) ? 2 : 0;
  }
  if (g.length < 3) return 0;
  // plural e gênero: tosse e tosses, frio e fria, mês e meses, lição e lições, animal e animais
  const formas = new Set([g, g + "s", g + "es", g.replace(/m$/, "ns"), g.replace(/ao$/, "oes"), g.replace(/l$/, "is"), g.replace(/r$/, "res"), g.replace(/z$/, "zes")]);
  if (classe !== "verb") for (const f of [...formas]) { formas.add(f.replace(/o(s?)$/, "a$1")); formas.add(f.replace(/a(s?)$/, "o$1")); }
  return ps.some((p) => formas.has(p)) ? 2 : 0;
}

const ANTES_DE_NOME = new Set("a an the my your his our their its some any every each another at from of in on with without".split(" "));
const ANTES_DE_VERBO = new Set("can could will would shall should may might must i you we they he she don't doesn't didn't won't can't couldn't wouldn't shouldn't let's never always".split(" "));
type Pedido = "noun" | "verb" | "nao-nome" | null;
/** a classe que a palavra de antes, a terminação ou, no alemão, a maiúscula pede; sem certeza, nada */
function classePedida(o: Onde): Pedido {
  if (o.lingua === "de") return /^\p{Ll}/u.test(o.palavra) ? "nao-nome" : o.antes ? "noun" : null;
  if (o.lingua !== "en") return null;
  if (o.lema && o.palavra.toLowerCase() !== o.lema && /ed$/i.test(o.palavra)) return "verb";
  const a = (o.antes ?? "").toLowerCase().replace(/’/g, "'");
  return ANTES_DE_NOME.has(a) ? "noun" : ANTES_DE_VERBO.has(a) ? "verb" : null;
}
const serve = (classe: string, pede: Pedido) => (pede === "nao-nome" ? classe !== "noun" : classe === pede);

const naFrente = <T>(l: T[], i: number): T[] => (i <= 0 ? l : [l[i], ...l.slice(0, i), ...l.slice(i + 1)]);

export interface Onde { lingua: IdLingua; palavra: string; lema?: string; /** a palavra de antes, na mesma frase */ antes?: string; /** a tradução da frase */ pt?: string }

/** O mesmo verbete com o sentido desta frase na frente, e nele a tradução que a frase usou. */
export function pelaFrase(v: Verbete, onde: Onde): Verbete {
  const l = v.sentidos;
  if (!l.length || !DE_CONTEUDO.has(l[0].classe)) return v;
  const pede = classePedida(onde);
  /** cada sentido que a tradução mostra, com a melhor das traduções dele */
  const achados = !onde.pt ? [] : l.flatMap((s: Sentido, i) => {
    if (!DE_CONTEUDO.has(s.classe)) return [];
    let nota = 0, glosa = 0;
    s.pt.forEach((g, k) => { const n = naTraducao(g, s.classe, onde.pt!); if (n > nota) { nota = n; glosa = k; } });
    return nota ? [{ i, classe: s.classe, nota, glosa }] : [];
  });
  let bons = pede ? achados.filter((a) => serve(a.classe, pede)) : [];
  if (!bons.length) bons = achados;
  // "go to work" é trabalho e "want to work" é trabalhar: depois de "to", o verbo aparece inteiro na tradução
  if (onde.lingua === "en" && onde.antes?.toLowerCase() === "to" && bons.some((a) => a.nota === 3)) bons = bons.filter((a) => a.nota === 3);
  // "escova" pode ser o verbo e a coisa: entre classes diferentes vale a ordem do dicionário, e na mesma, a palavra igual
  const a = bons.filter((x) => x.classe === bons[0].classe).reduce<(typeof bons)[number] | null>((m, x) => (!m || x.nota > m.nota ? x : m), null);
  if (!a) {
    if (!pede || serve(l[0].classe, pede)) return v;
    const i = l.findIndex((s) => DE_CONTEUDO.has(s.classe) && serve(s.classe, pede) && s.pt.length);
    return i > 0 ? { ...v, sentidos: naFrente(l, i) } : v;
  }
  if (a.i === 0 && a.glosa === 0) return v;
  const escolhido = a.glosa ? { ...l[a.i], pt: naFrente(l[a.i].pt, a.glosa) } : l[a.i];
  return { ...v, sentidos: naFrente(l.map((x, i) => (i === a.i ? escolhido : x)), a.i) };
}

/** A palavra logo antes da enésima, se não houver ponto no meio. */
export function antesDe(ts: { t: string; palavra: boolean }[], n: number): string | undefined {
  let k = -1, antes: string | undefined;
  for (const x of ts) {
    if (!x.palavra) { if (/[.!?…:;]/.test(x.t)) antes = undefined; continue; }
    if (++k === n) return antes;
    antes = x.t;
  }
  return undefined;
}
