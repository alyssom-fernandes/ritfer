// Ritfer: corta um parágrafo em inglês em frases.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
const ABREV = /(?<![\p{L}\d])(Mr|Mrs|Ms|Dr|St|Jr|Sr|Sra|Dra|Profa?|Sta|vs|etc|Gen|Gov|Sen|Rep|Lt|Col|Capt|U\.S|U\.N|U\.K|D\.C|[A-HJ-Z])\.$/u;
/** quem falou, depois das aspas: "You lazy girl!" Anita shouted. */
const DISSE = /^(?:[A-Z][\p{L}’'-]*\s){1,4}(?:said|says|asked|asks|shouted|shouts|cried|cries|replied|replies|answered|answers|called|calls|whispered|laughed|yelled|screamed|thought|exclaimed|told|begged|warned|added|agreed|wondered|explained|announced|suggested|sang|roared|sighed|continued|muttered|chuckled|giggled|growled|moaned|demanded|ordered|insisted|complained|screeched|squeaked|croaked|hissed|bellowed|declared|mumbled|gasped|sobbed|wailed|pleaded|promised|repeated|responded|snapped|wept)\b/u;
/** corta um parágrafo em frases: não para em "Mr." nem em "9:30 a.m. on", nem antes de "disse ela" */
export function cortar(p) {
  const t = p.trim().replace(/\s+/g, " "), out = []; let de = 0;
  for (const m of t.matchAll(/[.!?…]+["”’')\]]*(?=\s|$)/g)) {
    const ate = m.index + m[0].length, resto = t.slice(ate).trimStart();
    if (/^(["“'‘(—–-]\s*)?\p{Ll}/u.test(resto) || (/["”]$/.test(m[0]) && (/^I (said|say|asked|ask|answered|thought|shouted|replied)[.]/.test(resto) || DISSE.test(resto))) || (m[0] === "." && ABREV.test(t.slice(de, ate))) || (/\b[ap]\.m\.$/.test(t.slice(de, ate)) && !/^["“]?[A-Z]/.test(resto)) || (/\bNo\.$/.test(t.slice(de, ate)) && /^\d/.test(resto))) continue;
    out.push(t.slice(de, ate).trim()); de = ate;
  }
  if (t.slice(de).trim()) out.push(t.slice(de).trim());
  return out;
}
