// Ritfer: o texto que a voz lê. Uso: node conteudo/ferramentas/leitura-voz.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { leituraDaVoz, numeroDe, ordinalDe } from "./leitura-voz.mjs";
let certas = 0, erradas = 0;
const quer = (tem, esperado, oque) => { if (tem === esperado) certas++; else { erradas++; console.log(`ERRADO ${oque}\n   veio:     ${tem}\n   esperava: ${esperado}`); } };
for (const [n, t] of [[0, "null"], [1, "eins"], [21, "einundzwanzig"], [30, "dreißig"], [77, "siebenundsiebzig"], [101, "hunderteins"], [212, "zweihundertzwölf"], [1200, "tausendzweihundert"], [3000, "dreitausend"], [21001, "einundzwanzigtausendeins"]]) quer(numeroDe(n), t, "número " + n);
for (const [n, f, t] of [[1, "er", "erster"], [3, "e", "dritte"], [7, "en", "siebten"], [8, "en", "achten"], [16, "er", "sechzehnter"], [20, "en", "zwanzigsten"], [31, "e", "einunddreißigste"]]) quer(ordinalDe(n, f), t, "ordinal " + n);
const casos = {
  de: {
    "Montag, 3. März.": "Montag, dritter März.", "Sein Termin im Amt ist am 14. Jänner um 7:45 Uhr.": "Sein Termin im Amt ist am vierzehnten Jänner um sieben Uhr fünfundvierzig.",
    "Auf der Rechnung stand der 18. Dezember.": "Auf der Rechnung stand der achtzehnte Dezember.", "Vom 2. bis zum 23. August bin ich im Urlaub.": "Vom zweiten bis zum dreiundzwanzigsten August bin ich im Urlaub.",
    "Ich rufe Sie dann ab dem 24. zurück.": "Ich rufe Sie dann ab dem vierundzwanzigsten zurück.", "Ihr Anselm Keller, 2. Stock": "Ihr Anselm Keller, zweiter Stock", "3. Jänner.": "dritter Jänner.",
    "Es gehörte meiner Tante, die es 1989 auf Raten gekauft hat.": "Es gehörte meiner Tante, die es neunzehnhundertneunundachtzig auf Raten gekauft hat.",
    "bestellt und 3.000 Euro angezahlt.": "bestellt und dreitausend Euro angezahlt.", "fällig: 1.200 Euro.": "fällig: tausendzweihundert Euro.", "Es fährt um 8.10 Uhr.": "Es fährt um acht Uhr zehn.", "um 8.00 Uhr los": "um acht Uhr los",
    "Endlich leuchtet die Nummer 212.": undefined, "Trotzdem vermissen wir ihn seit 2019.": undefined, "Telefon 089 44 12 90": undefined, "von 8 bis 12 Uhr": undefined, "um 1:05 Uhr": "um ein Uhr fünf",
    "Die Hauptstraße in der Altstadt.": "Die Haupt-Straße in der Alt-Stadt.", "Am Dienstagabend, am Sonntagmorgen.": "Am Dienstag-Abend, am Sonntag-Morgen.", "Frohe Weihnachten!": "Frohe Weinachten!",
    "Du sprichst gut.": "Du sprichßt gut.", "das nächste Mal": undefined, "Die Stadt schläft.": undefined, "Er bestellt Käsekuchen im Rathaus.": "Er bestellt Käse-Kuchen im Rat-Haus.", "Die CHEFIN kommt.": "Die Scheffin kommt.", "Zwei Straßen weiter": undefined,
  },
  fr: {
    "Le mercredi : de 10 h à 18 h.": "Le mercredi : de 10 heures à 18 heures.", "Le film commence à 21 h 30.": "Le film commence à 21 heures 30.", "à 1 h du matin": "à une heure du matin",
    "Vas-y, d'un coup sec !": "Vas-i, d'un coup sec !", "Bonjour, comment allez-vous ?": "Bonjour, comment-t-allez-vous ?", "Il y a du vent.": undefined, "J'y vais.": undefined, "12 hommes": undefined,
    "Elle a quatre-vingt-huit ans.": "Elle a quatre-vin-huit ans.", "quatre-vingts ans": undefined, "Pull bleu, pull rouge.": "Pule bleu, pule rouge.", "À partir d'aujourd'hui": "À partir d'aujourdui", "Je vis à Metz.": "Je vis à Mèsse.", "Il tourne une petite vis.": "Il tourne une petite visse.",
  },
  es: { "Son las 8.": undefined },
};
for (const [l, x] of Object.entries(casos)) for (const [t, e] of Object.entries(x)) quer(leituraDaVoz(l, t), e, `${l}: ${t}`);
console.log(`${certas} de ${certas + erradas} certas`);
process.exit(erradas ? 1 : 0);
