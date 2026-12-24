// Ritfer: como a voz deve ler um texto, quando o jeito de escrever a engana: data, ano, hora e milhar em alemão;
// hora, "vas-y" e palavra de fora em francês. Devolve o texto para a voz, ou undefined se ela já lê certo.
// As trocas de palavra moram em conteudo/<l>/voz.json ({"pull": "pule"}); fonemas.py mostra quais faltam.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CONTEUDO = join(dirname(fileURLToPath(import.meta.url)), "..");
const tabelas = new Map();
/** As trocas de palavra da língua, numa expressão só; a caixa da primeira letra se mantém. */
function trocas(lingua) {
  if (tabelas.has(lingua)) return tabelas.get(lingua);
  const p = join(CONTEUDO, lingua, "voz.json"), t = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
  const chaves = Object.keys(t).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const x = chaves.length ? { t, re: new RegExp(`(?<![\\p{L}\\p{M}])(?:${chaves.join("|")})(?![\\p{L}\\p{M}])`, "giu") } : null;
  tabelas.set(lingua, x);
  return x;
}
function porTabela(lingua, s) {
  const x = trocas(lingua);
  return x ? s.replace(x.re, (w) => { const n = x.t[w] ?? x.t[w.toLowerCase()] ?? x.t[w[0].toUpperCase() + w.slice(1).toLowerCase()]; return n === undefined ? w : w[0] !== w[0].toLowerCase() ? n[0].toUpperCase() + n.slice(1) : n; }) : s;
}

// ---- alemão
const UN = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const DEZ = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
/** 0 a 999.999 por extenso; `dentro`: "ein" no lugar de "eins" (einhundert, eintausend). */
export function numeroDe(n, dentro = false) {
  if (n < 20) return n === 1 && dentro ? "ein" : UN[n];
  if (n < 100) return (n % 10 ? (n % 10 === 1 ? "ein" : UN[n % 10]) + "und" : "") + DEZ[Math.floor(n / 10)];
  if (n < 1000) return (n < 200 ? "" : numeroDe(Math.floor(n / 100), true)) + "hundert" + (n % 100 ? numeroDe(n % 100) : "");
  return (n < 2000 ? "" : numeroDe(Math.floor(n / 1000), true)) + "tausend" + (n % 1000 ? numeroDe(n % 1000) : "");
}
const anoDe = (n) => numeroDe(Math.floor(n / 100)) + "hundert" + (n % 100 ? numeroDe(n % 100) : "");
/** O ordinal com a terminação do caso: am dritten März, der dritte März, Montag, dritter März. */
export function ordinalDe(n, fim) {
  const base = { 1: "erst", 3: "dritt", 7: "siebt", 8: "acht" }[n] ?? numeroDe(n) + (n < 20 ? "t" : "st");
  return base + fim;
}
const MES = "(?:Januar|Jänner|Februar|Feber|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)";
function alemao(s) {
  return s
    // 7:12 Uhr, 8.10 Uhr, 8.00 Uhr
    .replace(/(\d{1,2})[:.](\d\d) Uhr/g, (_, h, m) => `${numeroDe(+h, true)} Uhr${+m ? " " + numeroDe(+m) : ""}`)
    // 3.000 e 1.200
    .replace(/\d{1,3}\.\d{3}(?!\d)/g, (n) => numeroDe(+n.replace(".", "")))
    // o dia do mês, o andar e o dia que retoma o mês já dito (vom 2. bis zum 23. August)
    .replace(new RegExp(`(?:(\\p{L}+) )?(\\d{1,2})\\. (?=${MES}(?!\\p{L})|Stock|Etage|bis |zurück)`, "gu"), (_, antes, n) => {
      const fim = /^(?:am|zum|vom|im|beim|dem|den|des|vorm|ab|bis|seit)$/i.test(antes ?? "") ? "en" : /^(?:der|die|das)$/i.test(antes ?? "") ? "e" : "er";
      return `${antes ? antes + " " : ""}${ordinalDe(+n, fim)} `;
    })
    // anos: neunzehnhundertvierundachtzig, e não eintausendneunhundert…
    .replace(/(?<![\d.])1[1-9]\d\d(?![\d.]\d| Euro)/g, (n) => anoDe(+n));
}
/** O que só o espeak lê errado: o h de Weihnacht é mudo; sprichst e streichst têm o ch macio. */
const macios = (s) => s.replace(/(W|w)eihnacht(?!sessen)/g, "$1einacht").replace(/(?<=\p{L}ei|\p{L}i)chst(?!\p{L})/gu, "chßt");
/** A emenda das compostas mais comuns: sem ela a voz lê "Haupt-s-tadt" e "Dienstagab-end". */
const emendas = (s) => s
  .replace(/(?<=\p{L}{3})(stadt|straßen?|steige?s?|stiefel|schmerzen)(?!\p{L})/gu, (w) => "-" + w[0].toUpperCase() + w.slice(1))
  .replace(/(?<=(?:Mon|Diens|Donners|Frei|Sams|Sonn)tag|Mittwoch|Feier)(abend|morgen|mittag|nachmittag|vormittag|nacht)(?=s?(?!\p{L}))/gu, (w) => "-" + w[0].toUpperCase() + w.slice(1));

// ---- francês
function frances(s) {
  return s
    .replace(/(?<!\d)(\d{1,2}) h(?: (\d\d))?(?![\p{L}\d])/gu, (_, h, m) => `${+h === 1 ? "une heure" : `${+h} heures`}${+m ? " " + +m : ""}`)
    .replace(/([a-zà-ÿ])-y(?!\p{L})/giu, "$1-i")
    .replace(/(C|c)omment allez-vous/g, "$1omment-t-allez-vous")
    // de 81 a 99 o t de vingt é mudo
    .replace(/(Q|q)uatre-vingt-(?=\p{L})/gu, "$1uatre-vin-");
}

/** Todo algarismo por extenso, para a voz que lê a palavra escrita; telefone vai em pares, e o prefixo, número a número. */
function algarismosDe(s) {
  const um = (n) => (n[0] === "0" ? [...n].map((c) => UN[+c]).join(" ") : numeroDe(+n));
  return s
    .replace(/\d+(?: \d+)+/g, (n) => n.split(" ").map(um).join(", "))
    .replace(/(?<=: )112(?!\d)/g, "eins, eins, zwei")
    .replace(/(?<![\d.,])(\d{1,4})([a-z]?)(?![\d]|[.,:]\d)/g, (_, n, letra) => um(n) + (letra ? " " + letra.toUpperCase() : ""));
}
const REGRAS = { de: alemao, fr: frances };
/** aviso escrito em maiúsculas ("CHERS VOISINS"): a voz soletraria; sigla sozinha (WLAN) fica como está */
const gritado = (l, t) => t.replace(/(?<![\p{L}'’])\p{Lu}[\p{Lu}'’]*(?:,? \p{Lu}[\p{Lu}'’]*)+(?![\p{L}'’])/gu, (m) => !/\p{Lu}{4}/u.test(m) ? m
  : l === "de" ? m.replace(/\p{Lu}+/gu, (p) => p[0] + p.slice(1).toLowerCase()) : m[0] + m.slice(1).toLowerCase());
/** `escrita`: a voz lê a palavra escrita, e não os fonemas do espeak (Pocket): só número, data e hora mudam. */
export function leituraDaVoz(lingua, texto, escrita = false) {
  const r = REGRAS[lingua], falado = gritado(lingua, texto);
  if (escrita) { const lido = r ? r(falado) : falado, novo = lingua === "de" ? algarismosDe(lido) : lido; return novo === texto ? undefined : novo; }
  // a tabela vem antes das emendas: ela conhece as palavras inteiras
  const lido = porTabela(lingua, r ? r(falado) : falado), novo = lingua === "de" ? emendas(macios(lido)) : lido;
  return novo === texto ? undefined : novo;
}
