// Ritfer: o português que os montadores de dados usam para escolher tradução (palavras, formas e marcas de Portugal).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
const nfc = (t) => t.normalize("NFC");
export const palavrasPt = (t) => nfc(t).toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];

// Marcas do português de Portugal: quem estuda aqui é do Brasil. As fortes tiram a frase; as leves só
// fazem perder para outra tradução.
export const PT_FORTE = /\b(autocarros?|comboios?|telem[óo]ve(?:l|is)|pequeno-almoço|casa de banho|rapariga(?:s)?|mi[úu]d[oa]s?|ecrãs?|equipas?|facto|contactos?|autoclismo|peúgas?|talho|connosco|sítios?|desporto|desportos|desportiv[oa]s?|económic[oa]s?|académic[oa]s?|bué|giro|giros|gira|giras|chávenas?|frigorífico|autoestrada|sandes|vós|vossos?|vossas?|convosco|haveis|sois|estais|tendes|ides|fazeis|quereis|podeis|sabeis|dizeis|andar de elétrico|deveras|imenso|acção|acções|direcção|projecto|projectos|objecto|objectos|activ[oa]s?|actual|actualmente|óptim[oa]s?|baptiz\w*|húmid[oa]s?|bebé|bebés|cómod[oa]s?|fenómen[oa]s?|ténis|génio|género|oxigénio|efémer[oa]|prémios?|matrimónio|património|demónios?|António|Mónica|Verónica|Jerónimo)\b|\b(?:est(?:ou|á|ás|amos|ão|ava|avas|ávamos|avam|ive|eve|ivemos|iveram)|ando|andas|anda|andam|andava|andavam) a \p{L}+[aeio]r\b/iu;
export const PT_LEVE = /\b(tu|teu|teus|tua|tuas|contigo|ti|te)\b|\p{L}+-(?:me|te|se|lhe|lhes|nos|o|a|os|as|lo|la|los|las|no|na)\b/iu;

// Formas de uma palavra portuguesa, para achar a tradução numa frase.
const IRREG = {
  ser: "ser sou é somos são era eram éramos fui foi fomos foram seja sejam sejamos fosse fossem será serão seria seriam sido sendo", ir: "ir vou vai vamos vão ia iam íamos fui foi fomos foram vá irá irão iria indo ido fosse for",
  estar: "estar estou está estamos estão estava estavam estávamos estive esteve estivemos estiveram esteja estejam estivesse estiver estará estaria estado estando tá", ter: "ter tenho tem temos têm tinha tinham tínhamos tive teve tivemos tiveram tenha tenham tivesse tiver terá teria tido tendo",
  haver: "haver há havia houve haja houvesse haverá haveria", fazer: "fazer faço faz fazemos fazem fazia faziam fiz fez fizemos fizeram faça façam fizesse fizer fará farei faria feito fazendo", dizer: "dizer digo diz dizemos dizem dizia diziam disse dissemos disseram diga digam dissesse disser dirá direi diria dito dizendo",
  poder: "poder posso pode podemos podem podia podiam pude pôde pudemos puderam possa possam pudesse puder poderá poderia podido podendo", pôr: "pôr ponho põe pomos põem punha pus pôs pusemos puseram ponha posto pondo", vir: "vir venho vem vimos vêm vinha vinham vim veio viemos vieram venha venham viesse vier virá viria vindo",
  ver: "ver vejo vê vemos veem via viam vi viu vimos viram veja vejam visse vir verá veria visto vendo", dar: "dar dou dá damos dão dava davam dei deu demos deram dê deem desse der dará daria dado dando", saber: "saber sei sabe sabemos sabem sabia sabiam soube soubemos souberam saiba saibam soubesse souber saberá saberia sabido sabendo",
  querer: "querer quero quer queremos querem queria queriam quis quisemos quiseram queira queiram quisesse quiser quererá querido querendo", trazer: "trazer trago traz trazemos trazem trazia trouxe trouxemos trouxeram traga trouxesse trouxer trará traria trazido trazendo", ler: "ler leio lê lemos leem lia li leu leram leia lido lendo", sair: "sair saio sai saímos saem saía saí saiu saíram saia saiam saísse sairá saindo saído",
  pedir: "pedir peço pede pedimos pedem pedia pedi pediu pediram peça pedido pedindo", ouvir: "ouvir ouço ouve ouvimos ouvem ouvia ouvi ouviu ouviram ouça ouvido ouvindo", perder: "perder perco perde perdemos perdem perdia perdi perdeu perderam perca perdido perdendo", dormir: "dormir durmo dorme dormimos dormem dormia dormi dormiu dormiram durma dormido dormindo", cair: "cair caio cai caímos caem caía caí caiu caíram caia caindo caído",
};
const guardadas = new Map();
export function formasPt(p, classe) {
  const k = classe + "|" + p; if (guardadas.has(k)) return guardadas.get(k);
  const w = p.toLowerCase(), out = new Set([w]), poe = (x) => out.add(x);
  if (!/\s/.test(w)) {
    if (classe === "v" && /[aeiô]r$/.test(w)) {
      if (IRREG[w]) IRREG[w].split(" ").forEach(poe);
      else {
        const r = w.slice(0, -2), c = w.at(-2);
        const s = { a: "ar o a as amos am ava avam ávamos ei ou aram e em emos asse assem ará arei arão aria ariam ado ada ados adas ando armos arem", e: "er o e es emos em ia iam íamos i eu eram a am amos esse essem erá erei erão eria eriam ido ida idos idas endo ermos erem", i: "ir o e es imos em ia iam íamos i iu iram a am amos isse issem irá irei irão iria iriam ido ida idos idas indo irmos irem" }[c] ?? "";
        s.split(" ").forEach((x) => poe(r + x));
        // ficar -> fiquei, chegar -> cheguei, começar -> comecei, conhecer -> conheço, dirigir -> dirijo
        if (/c$/.test(r) && c === "a") ["ei", "e", "em", "emos"].forEach((x) => poe(r.slice(0, -1) + "qu" + x));
        if (/g$/.test(r) && c === "a") ["ei", "e", "em", "emos"].forEach((x) => poe(r + "u" + x));
        if (/ç$/.test(r)) ["ei", "e", "em", "emos"].forEach((x) => poe(r.slice(0, -1) + "c" + x));
        if (/c$/.test(r) && c !== "a") ["o", "a", "am", "amos"].forEach((x) => poe(r.slice(0, -1) + "ç" + x));
        if (/g$/.test(r) && c !== "a") ["o", "a", "am", "amos"].forEach((x) => poe(r.slice(0, -1) + "j" + x));
        if (/e[^aeiou]+$/.test(r) && c === "i") ["o", "a", "am", "amos"].forEach((x) => poe(r.replace(/e([^aeiou]+)$/, "i$1") + x));
      }
    } else {
      if (/ão$/.test(w)) { poe(w.slice(0, -2) + "ões"); poe(w + "s"); poe(w.slice(0, -2) + "ães"); }
      else if (/[aeou]l$/.test(w)) poe(w.slice(0, -1) + "is");
      else if (/il$/.test(w)) { poe(w.slice(0, -1) + "s"); poe(w.slice(0, -2) + "eis"); }
      else if (/m$/.test(w)) poe(w.slice(0, -1) + "ns");
      else if (/[rz]$/.test(w)) poe(w + "es");
      else if (!/s$/.test(w)) poe(w + "s");
      if (/o$/.test(w) && classe !== "adv") { poe(w.slice(0, -1) + "a"); poe(w.slice(0, -1) + "as"); }
      if (/or$/.test(w)) { poe(w + "a"); poe(w + "as"); }
    }
  }
  guardadas.set(k, out); return out;
}
