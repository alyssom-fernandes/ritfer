// Ritfer: em que língua está um texto curto, pelas palavras mais comuns de cada uma e pelas letras que só
// ela tem. Serve para sugerir a língua de um baralho; quem decide é a pessoa.
// As listas são as 140 palavras mais comuns do wordfreq 3.1.1 (CC BY-SA 4.0).
// Copyright (C) 2026 Alyssom Fernandes
// Licença do código: GNU AGPL-3.0-or-later

import type { IdLingua } from "./linguas";

type Id = IdLingua | "pt";
const LISTAS: Record<Exclude<Id, "ja">, string> = {
  pt: "de a o que e do em da é para não um uma com no se na por os eu como as mais dos mas foi ao me você ser seu sua tem são das ou à ele muito isso já nos também quando está meu pelo ela vai só dia pela sobre bem até mesmo pode pessoas te ter tudo ainda aqui fazer minha anos todos quem sem agora entre era seus nas assim depois este onde vou brasil mundo estão esse tempo vida essa eles há porque tenho casa nada the ver melhor bom foram sempre ano grande esta vez aos apenas coisa sou suas dois nunca todo quero mim parte outros hoje sei tão então nem nossa faz cidade qual às deus quer estou trabalho nós durante estado forma novo pra seja dias maior outro primeiro será",
  en: "the to and of a in i is for that you it on with this was be as are have at he not by but from my or we an your all so his they me if one can will just like about up out what has when more do no were who had it's their there her which time get been would she new people how don't some also them now other i'm its our than good only after first him into know see two make over think any then could back these us want because go well said way most much very where even should may here need really did right work year years being day too going before off why made still take got many never those life say world down great through you're last s that's",
  es: "de la que el en y a los no un se por es del las con una para lo su al como me más si pero te o mi le este sus esta todo ya ha cuando yo ser son sin hay está fue tu muy sobre también todos eso tiene nos porque qué así años dos bien entre puede desde hasta hacer ahora era esto vez hace nada ni donde parte solo algo tiempo día uno mejor mucho tan ver vida e ese han mismo siempre tengo cada después están gente esa estado estoy mundo va año les mas otro otros gracias otra cosas gran menos nunca personas tanto antes poco sea había tener trabajo durante ellos lugar creo cómo hecho quiero sólo aunque contra cuenta decir gobierno país soy todas casa estos forma he nuevo sido él aquí",
  fr: "de la le et l à les est en des d un que a pas une du il pour dans je qui c au ce sur qu par on ne plus avec j n mais se vous s ça tu elle son y ai ou si sont tout fait nous comme être bien ils cette faire sa aux même me ont t m était été mon ses lui aussi peut deux leur moi ces quand après suis très tous sans avoir non où va encore alors avait entre temps ans autres dit ma là peu autre france rien dire monde te fois faut toujours voir bon contre votre avant depuis donc notre sous jamais vie moins dont toi déjà quoi soit trop leurs ton toute chez gens juste oui vraiment ainsi as grand pays français mes beaucoup jour quelques comment",
  de: "die der und in das ich ist nicht zu den von mit es ein auf für im sie eine sich auch dem des als er an dass so bei wie aber aus hat sind nach noch wir du war nur wenn oder wird was werden einen am man um haben einer zum kann über da dann einem schon habe ja mehr mir sein vor mal zur durch hier mich bis doch ihr immer jetzt diese wurde wieder keine alle sehr können muss uns bin unter vom gut gibt hatte ihre dieser gegen seine alles also geht viel zeit ab ganz machen denn meine damit dir will einfach ohne weil beim etwas waren zwei mein eines kein seit soll selbst wo dich menschen hab heute kommt nichts nun würde leben wer macht anderen deutschland ihm jahr ob ihn jahren seiner viele",
};
// a palavra que várias línguas têm vale menos para cada uma: "de" não decide entre português e espanhol
const PESO = new Map<string, Partial<Record<Id, number>>>();
// consoante solta não é prova: vem de "t'aime" e "m'a", e também de "v = s / t" num baralho de Física
for (const [l, texto] of Object.entries(LISTAS)) for (const w of texto.split(" ")) if (w.length > 1 || /[aeoyàéè]/.test(w)) PESO.set(w, { ...PESO.get(w), [l]: 0 });
for (const x of PESO.values()) { const n = Object.keys(x).length; for (const l of Object.keys(x)) x[l as Id] = 1 / (n * n); }
const LETRAS: [Id, RegExp, number][] = [
  ["es", /[ñ¿¡]/g, 2], ["pt", /[ãõ]|ções|ção|lh[aeo]|nh[aeo]/g, 1.2], ["de", /[ßäö]|sch|(?<=\p{L})ung(?!\p{L})/gu, 1.2], ["fr", /[œèùëïû]|eaux?(?!\p{L})|(?<!\p{L})(?:qu|[ldjmnsc])['’]/gu, 1.2],
];

/** Cada sinal de língua num texto: a palavra ou a letra que o deu, e quanto vale. O japonês se reconhece pelo kana. */
function sinais(texto: string, poe: (l: Id, sinal: string, v: number) => void): void {
  const s = texto.normalize("NFC").toLowerCase();
  for (const [k] of s.matchAll(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)) poe("ja", k, 1);
  // letra grudada em número é código ou fórmula, e não palavra: o "am" de "cmy0am5" não é alemão
  const t = s.replace(/’/g, "'").replace(/[\p{L}\p{N}]*\p{N}[\p{L}\p{N}]*/gu, " ");
  for (const [w] of t.matchAll(/\p{L}+(?:'\p{L}+)?/gu)) for (const [l, v] of Object.entries(PESO.get(w) ?? {})) poe(l as Id, w, v!);
  for (const [l, re, v] of LETRAS) for (const [m] of t.matchAll(re)) poe(l, `…${m}`, v);
}

/** Pontos de cada língua num texto. */
export function pontos(texto: string): Partial<Record<Id, number>> {
  const out: Partial<Record<Id, number>> = {};
  sinais(texto, (l, _, v) => { out[l] = (out[l] ?? 0) + v; });
  return out;
}

/** A língua de um conjunto de textos (o mesmo campo de vários cartões); nula na dúvida. */
export function adivinhar(textos: string[], minimo = 1.5, folga = 1.6): Id | null {
  // o mesmo sinal repetido em todos os cartões continua sendo uma prova só: ele vale no máximo 1,2, menos que o mínimo
  const por = new Map<string, number>(), soma: Partial<Record<Id, number>> = {};
  for (const t of textos) sinais(t, (l, s, v) => { const k = `${l} ${s}`, ja = por.get(k) ?? 0, mais = Math.min(v, 1.2 - ja); if (mais > 0) { por.set(k, ja + mais); soma[l] = (soma[l] ?? 0) + mais; } });
  const [a, b] = Object.entries(soma).sort((x, y) => y[1] - x[1]);
  // pede um mínimo de sinal e uma folga sobre a segunda colocada
  return a && a[1] >= minimo && a[1] >= (b?.[1] ?? 0) * folga ? (a[0] as Id) : null;
}

/** Um lado de cartão, num baralho de língua sabida: está nela ou em português? Um pedaço curto que não dá sinal
 *  nenhum ("casa") fica com a língua do baralho. */
export function emQualLado(texto: string, l: IdLingua): IdLingua | "pt" {
  const p = pontos(texto);
  return (p.pt ?? 0) > (p[l] ?? 0) ? "pt" : l;
}

/** De que língua é um baralho: a que aparece num dos campos e não é o português. */
export function linguaDosCampos(cartoes: string[][]): IdLingua | null {
  const n = Math.max(0, ...cartoes.map((c) => c.length));
  const achadas = Array.from({ length: n }, (_, i) => adivinhar(cartoes.map((c) => c[i] ?? ""))).filter((x): x is IdLingua => !!x && x !== "pt");
  if (achadas[0]) return achadas[0];
  // baralho nos dois sentidos: metade dos cartões pergunta em português, metade na língua, e cada campo sai
  // misturado. Aqui cada cartão se separa no lado mais português e no outro, e a prova pedida é maior
  const lados = cartoes.filter((c) => c.length > 1).map((c) => {
    const p = c.map((t) => { const { pt = 0, ...outras } = pontos(t); return pt - Math.max(0, ...Object.values(outras)); });
    return [c[p.indexOf(Math.max(...p))], c[p.indexOf(Math.min(...p))]];
  });
  const l = adivinhar(lados.map((x) => x[1]), 4, 3);
  if (l && l !== "pt" && adivinhar(lados.map((x) => x[0])) === "pt") return l;
  return maioria(lados);
}

/** Um voto por cartão: alguns de outra matéria no meio ("O que é a casa?" num baralho de inglês) somam sinais do
 *  português dos dois lados e derrubavam a conta acima, mas não mudam o que o baralho é. A língua precisa de 8 cartões, de um
 *  terço de todos e do dobro dos que têm português dos dois lados; o cartão curto demais para dizer não vota. */
function maioria(lados: string[][]): IdLingua | null {
  const votos = new Map<Id, number>();
  let contra = 0;
  for (const [a, b] of lados) {
    const pa = pontos(a), { pt = 0, ...outras } = pontos(b), [l, v] = Object.entries(outras).sort((x, y) => y[1] - x[1])[0] ?? [];
    if (l && v! >= 0.5 && v! >= pt * 1.6 && (pa.pt ?? 0) >= (pa[l as Id] ?? 0)) votos.set(l as Id, (votos.get(l as Id) ?? 0) + 1);
    else if (pt >= 0.8 && pt > (v ?? 0)) contra++;
  }
  const [l, n] = [...votos].sort((x, y) => y[1] - x[1])[0] ?? [];
  return l && n! >= 8 && n! * 3 >= lados.length && n! >= contra * 2 ? (l as IdLingua) : null;
}
