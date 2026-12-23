// Ritfer: a mesma grafia pode ser um nome e uma forma de verbo: "la talla" é o tamanho, "él talla" é esculpir;
// "a building" é um prédio, "is building" é construir. Quem diz é a palavra de antes. O montador
// (conteudo/ferramentas/montar-lingua.mjs) usa as mesmas listas para medir, nas frases, qual das duas é a mais comum.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
const l = (s: string) => new Set(s.split(" "));
/** depois destas vem nome; depois destas vem verbo. O alemão se resolve pela maiúscula e o japonês, pelo cortador. */
export const ANTES: Record<string, { nome: Set<string>; verbo: Set<string> } | undefined> = {
  en: {
    nome: l("the a an my your his her its our their this that these those no some any every each another other of in on at for with from by about into after before without under over between good new old big small little great best first second last next same whole own one two three four five six ten many much more few several"),
    verbo: l("i you he she it we they who to not never always often just also don't didn't doesn't won't can't couldn't wouldn't shouldn't will would can could shall should may might must let let's has have had having been get got i'm he's she's it's we're they're you're i've you've we've they've i'd he'd she'd we'd they'd i'll he'll she'll it'll we'll they'll you'll"),
  },
  es: {
    nome: l("el la los las un una unos unas mi tu su mis tus sus nuestro nuestra nuestros nuestras este esta estos estas ese esa esos esas aquel aquella aquellos aquellas al del de a en con sin por para sobre entre hasta desde cada otro otra otros otras mucho mucha muchos muchas poco poca pocos pocas toda algún alguna ningún ninguna cualquier qué buen buena mal mala gran nuevo nueva primer primera segundo segunda último última mismo misma dos tres cuatro cinco seis diez cien"),
    verbo: l("yo tú vos usted él ella nosotros nosotras ellos ellas ustedes no nunca siempre ya me te se nos lo le les que quien si he has ha hemos han había habían haya hubiera"),
  },
  fr: {
    nome: l("le la les l' un une des du de d' au aux mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ce cet cette ces en dans avec sans pour par sur sous entre chaque quelque quelques plusieurs aucun aucune quel quelle bon bonne petit petite grand grande nouveau nouvelle premier première dernier dernière même deux trois quatre cinq six dix"),
    verbo: l("je j' tu il elle on nous vous ils elles ça qui ne n' me m' te t' se s' y ai as a avons avez ont avait avaient suis es est sommes êtes sont était étaient pas jamais"),
  },
};
// "is married", "está roto", "very interesting": depois destas vem adjetivo, e no inglês o gerúndio é do verbo
const SER: Record<string, Set<string>> = { en: l("is are am was were be been being seem seems very so too more most really quite"), es: l("es son era eran fue ser sea está están estaba estar muy más tan menos demasiado bien"), fr: l("est sont était très plus si trop bien moins") };
// "this means", "each", "a": plural em -s não vem depois delas, então é o verbo
const UM = l("this that each every another a an one it");
/** O que a palavra de antes diz sobre `w`: "nome", "verbo" ou nada. */
export function depoisDe(lingua: string, w: string, antes: string | undefined): "nome" | "verbo" | undefined {
  const q = ANTES[lingua];
  if (!q || antes === undefined) return undefined;
  if (lingua === "en" && w.endsWith("s") && UM.has(antes)) return "verbo";
  if (SER[lingua]?.has(antes)) return lingua === "en" && w.endsWith("ing") && !/^(very|so|too|more|most|really|quite)$/.test(antes) ? "verbo" : "nome";
  return q.nome.has(antes) ? "nome" : q.verbo.has(antes) ? "verbo" : undefined;
}
/** Entre as leituras possíveis de `w` (a mais comum primeiro), a que cabe depois de `antes`. */
export function leituraNoContexto(lingua: string, w: string, leituras: string[], antes: string | undefined): string {
  const outra = leituras.find((x) => x !== w), q = outra && leituras.includes(w) ? depoisDe(lingua, w, antes) : undefined;
  return q === "nome" ? w : q === "verbo" ? outra! : leituras[0];
}
