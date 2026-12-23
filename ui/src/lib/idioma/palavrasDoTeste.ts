// Ritfer: as palavras do teste de vocabulário do inglês, por faixa de frequência.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O sorteio direto da lista de frequência trazia nomes próprios em minúscula e palavras de outras
// línguas (tamil, malik, devi, nina): a lista sai de frases, e nome de gente e de lugar aparece nelas.
// Aqui cada palavra foi escolhida entre as que: estão na faixa; são a forma do dicionário; aparecem
// em minúscula no meio das frases do acervo (mais que com maiúscula); têm tradução no dicionário; e
// não se parecem com a palavra em português, que se acerta sem saber inglês.

/** faixa (até que posto da lista de frequência) -> palavras */
export const PALAVRAS_DO_TESTE: Record<number, string[]> = {
  250: "what know want about think when people help good home water house tell year money find always every never much still work last school leave".split(" "),
  500: "keep often hard together understand early late child young care happen drink brother ready wish coffee sister bring head fish walk river rain close outside".split(" "),
  1000: "lunch full sick hair forget voice least enjoy clothes dark garden listen instead mistake wine heart follow beach snow careful strange rather bank weight pain".split(" "),
  2000: "reach sugar although lucky road grass desk ride kiss spring shut ahead avoid chicken flower raise pair useful pencil corner loudly seek speed marry purpose".split(" "),
  3000: "lonely brush coal clever deserve basket pull button jungle headache silly wise shoulder laundry trap fool gain duty lightning ashamed tough shelf shoot fence scary".split(" "),
  4500: "dirt shade towel stretch blow root garbage donkey thunder kick narrow deny tent split useless hunter mayor struggle dare shortage settle sunset prayer rainy mushroom".split(" "),
  6500: "leather scholar closet roar stamp leak cemetery spinach swallow guest blouse pickle waist barn flashlight wisdom sidewalk humble dull faucet lizard cheat shell lettuce sunrise".split(" "),
  9000: "witness arrow thrust hatred cliff sorrow seal wage starve gullible rail gear weakness swamp sniff sober toothpick riddle gulp dump bold fourteen drenched mere stiff".split(" "),
};
