// Ritfer: monta os dados de uma língua (frases, dicionário e formas) a partir de fontes livres.
// Serve para espanhol (es), francês (fr), alemão (de) e japonês (ja). Do inglês (en), só as frases: o dicionário
// dele é feito por dados-ingles.mjs, porque lá o verbete e o pivô são a mesma palavra.
// Copyright (C) 2026 Alyssom Fernandes
// Licença do script: GNU AGPL-3.0-or-later. Cada arquivo gerado leva a licença dos dados.
//
// Uso: node conteudo/ferramentas/lingua.mjs LINGUA ETAPA...    etapas: frases dicionario
// Entradas (dados/acervo/linguas, baixado à parte; ver ORIGEM.md de lá):
//   tatoeba/<iso3>.frases.bz2, por-<iso3>.links.bz2, user_languages.tar.bz2, users_sentences.csv
//   wiktionary/en-<Nome>.jsonl.gz, pt-todos.jsonl.gz, pivo.jsonl (conteudo/ferramentas/pivo.mjs)
//   frequencia/<lingua>.json (conteudo/ferramentas/frequencia.py)
// Saídas em conteudo/<lingua>/dados: frases.tsv, frequencia.json, dicionario.json, formas.json
import { createReadStream, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { formasPt, palavrasPt, PT_FORTE, PT_LEVE } from "./portugues.mjs";

export const LINGUAS = {
  en: { iso3: "eng", nome: "English" },
  es: { iso3: "spa", nome: "Spanish" },
  fr: { iso3: "fra", nome: "French" },
  de: { iso3: "deu", nome: "German" },
  ja: { iso3: "jpn", nome: "Japanese" },
};
const LETRA_PALAVRA = { es: "aeouy", fr: "aàyô", de: "" };
const [lingua, ...etapas] = process.argv.slice(2);
const L = LINGUAS[lingua];
if (!L) { console.error("língua: en, es, fr, de ou ja"); process.exit(1); }
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fontes = join(raiz, "dados", "acervo", "linguas");
const saida = join(raiz, "conteudo", lingua, "dados");
mkdirSync(saida, { recursive: true });

const linhasDe = (fluxo) => createInterface({ input: fluxo, crlfDelay: Infinity });
/** bz2 em fluxo: o Node não descomprime bz2, o bzip2 do Git sim. */
const bz = (arq) => linhasDe(spawn("bzip2", ["-dc", arq], { stdio: ["ignore", "pipe", "inherit"] }).stdout);
const gz = (arq) => linhasDe(createReadStream(arq).pipe(createGunzip()));
const nfc = (t) => t.normalize("NFC");
const RE = /\p{L}+(?:['’·-]\p{L}+)*/gu;
const seg = lingua === "ja" ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
/** palavras de um texto na língua (minúsculas; no japonês, pelo cortador do sistema) */
export function palavras(t) {
  if (seg) return [...seg.segment(t)].filter((s) => s.isWordLike).map((s) => s.segment);
  let x = nfc(t).toLowerCase().replace(/’/g, "'");
  // francês: l'eau, qu'il, j'ai contam como duas palavras
  if (lingua === "fr") x = x.replace(/\b(l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu|quoiqu)'/g, "$1' ");
  return x.match(RE) ?? [];
}
if (etapas.includes("frases")) {
  const t = join(fontes, "tatoeba");
  const pares = [];
  for await (const l of bz(join(t, `por-${L.iso3}.links.bz2`))) { const [a, b] = l.split("\t"); pares.push([+a, +b]); }
  const idPt = new Set(pares.map((p) => p[0])), idL = new Set(pares.map((p) => p[1]));
  const ler = async (iso, ids) => {
    const m = new Map();
    for await (const l of bz(join(t, `${iso}.frases.bz2`))) {
      const c = l.split("\t");
      if (ids.has(+c[0])) m.set(+c[0], [nfc(c[2]).replace(/\s+/g, " ").trim(), c[3] === "\\N" ? "" : c[3]]);
    }
    return m;
  };
  const [fPt, fL] = await Promise.all([ler("por", idPt), ler(L.iso3, idL)]);
  const nativo = { por: new Set(), [L.iso3]: new Set() };
  for await (const l of linhasDe(spawn("tar", ["-xjOf", "user_languages.tar.bz2"], { cwd: t, stdio: ["ignore", "pipe", "inherit"] }).stdout)) {
    const [li, n, u] = l.split("\t");
    if (n === "5" && nativo[li]) nativo[li].add(u);
  }
  const nota = new Map();
  for await (const l of linhasDe(createReadStream(join(t, "users_sentences.csv")))) {
    const [, id, r] = l.split("\t");
    if (idPt.has(+id) || idL.has(+id)) nota.set(+id, (nota.get(+id) ?? 0) + +r);
  }
  const porFrase = new Map();
  for (const [a, b] of pares) { if (fPt.has(a) && fL.has(b)) (porFrase.get(b) ?? porFrase.set(b, []).get(b)).push(a); }
  const conta = { total: porFrase.size, reprovada: 0, tamanho: 0, repetida: 0, portugal: 0, ok: 0, nativo: 0 };
  const vistas = new Map();
  const linhas = [];
  for (const [id, trads] of porFrase) {
    const [texto, autor] = fL.get(id);
    if ((nota.get(id) ?? 0) < 0) { conta.reprovada++; continue; }
    const n = palavras(texto).length;
    if (n < 2 || n > 20 || texto.length > 160) { conta.tamanho++; continue; }
    const ehNativo = nativo[L.iso3].has(autor) || (nota.get(id) ?? 0) > 0;
    // a melhor tradução: sem marca de Portugal, de quem é nativo do português, bem avaliada
    const cand = trads.filter((p) => (nota.get(p) ?? 0) >= 0).map((p) => {
      const [tp, ap] = fPt.get(p);
      return { p, tp, ap, forte: PT_FORTE.test(tp), v: (nativo.por.has(ap) ? 2 : 0) + ((nota.get(p) ?? 0) > 0 ? 1 : 0) - (PT_LEVE.test(tp) ? 1 : 0) };
    }).filter((c) => !c.forte).sort((x, y) => y.v - x.v || x.p - y.p);
    if (!cand.length) { conta.portugal++; continue; }
    const chave = texto.toLowerCase().replace(/[\p{P}\s]/gu, "");
    if (vistas.has(chave)) {
      conta.repetida++;
      const i = vistas.get(chave);
      if (ehNativo && !linhas[i].nativo) linhas[i] = { id, texto, autor, ...cand[0], nativo: true, n };
      continue;
    }
    vistas.set(chave, linhas.length);
    linhas.push({ id, texto, autor, ...cand[0], nativo: ehNativo, n });
  }
  conta.ok = linhas.length; conta.nativo = linhas.filter((l) => l.nativo).length;
  const semTab = (c) => String(c).replace(/\t/g, " ");
  // no inglês sobra frase: quem escolhe as que vão no pacote é dados-ingles.mjs
  writeFileSync(join(saida, lingua === "en" ? "frases-todas.tsv" : "frases.tsv"), ["t\tpt\tid\tautor\tpt_id\tpt_autor\tnativo",
    ...linhas.map((l) => [l.texto, l.tp, l.id, l.autor, l.p, l.ap, l.nativo ? 1 : 0].map(semTab).join("\t"))].join("\n"));
  console.log("frases", lingua, JSON.stringify(conta));
}

if (etapas.includes("dicionario") && lingua !== "en") {
  let freq = JSON.parse(readFileSync(join(fontes, "frequencia", `${lingua}.json`), "utf8"));
  const postoPt = new Map(JSON.parse(readFileSync(join(fontes, "frequencia", "pt.json"), "utf8")).map(([w], i) => [w, i + 1]));
  // vocabulário que interessa: a lista de frequência e tudo o que aparece nas frases
  const frases = readFileSync(join(saida, "frases.tsv"), "utf8").split("\n").slice(1).map((l) => l.split("\t"));
  const baixa = (w) => nfc(w).toLowerCase().replace(/’/g, "'");
  // o nome da língua entra na busca: "fin" traz derivados de outras línguas antes da própria palavra
  const cabeca = new RegExp('"word": ("(?:[^"\\\\]|\\\\.)*"), "lang": "' + L.nome + '"');
  /** a palavra de origem, sem o que a extração às vezes cola nela ("laufen 'to run'", "Kuss which was deprecated…") */
  const origem = (x) => x && baixa(x.replace(/\s+(?:[‘'“"(]|which was).*$/, ""));
  // leitura prévia: de que palavra vem cada forma, e que grafias com ß são de antes da reforma do alemão
  const origens = new Map();
  for await (const l of gz(join(fontes, "wiktionary", `en-${L.nome}.jsonl.gz`))) {
    const m = l.match(cabeca);
    if (!m || !(l.includes('"form_of"') || /ß|ss/.test(m[1]))) continue;
    const w = baixa(JSON.parse(m[1])), a = origens.get(w) ?? origens.set(w, []).get(w);
    const e = JSON.parse(l);
    for (const s of e.senses ?? []) {
      const de = origem(s.form_of?.[0]?.word), outra = origem(s.alt_of?.[0]?.word), t = s.tags ?? [];
      a.push({ de: de === w ? null : de, nome: e.pos === "name", verbete: !de && !outra && e.pos !== "name", suica: !!outra && outra !== w && outra.replace(/ß/g, "ss") === w, velha: t.some((x) => ["archaic", "obsolete", "misspelling"].includes(x)) || /deprecated|superseded|former/i.test(`${s.alt_of?.[0]?.word ?? ""} ${s.glosses?.at(-1) ?? ""}`) || (!!outra && outra === w.replace(/ß/g, "ss")) });
    }
  }
  if (lingua === "de") freq = comEszett(freq);
  writeFileSync(join(saida, "frequencia.json"), JSON.stringify(freq.map(([w]) => w).slice(0, 40000)));
  const posto = new Map(freq.map(([w], i) => [w, i + 1]));
  const vocab = new Set(posto.keys());
  for (const f of frases) for (const w of palavras(f[0])) vocab.add(w);
  // a palavra de origem entra junto: "heutigen" só se explica por "heutig", que a lista não traz. Ela só responde por
  // quem não tem outra saída: "mesa" também é forma de "mesar" (arrancar o cabelo), e isso não ajuda ninguém
  const daLista = new Set(vocab);
  for (let borda = [...vocab]; borda.length;) borda = borda.flatMap((w) => (origens.get(w) ?? []).filter((x) => x.de && !x.velha && !vocab.has(x.de)).map((x) => (vocab.add(x.de), x.de)));
  /** A lista de frequência escreve todo ß como ss ("strasse", "heisst"). A grafia de verdade sai do Wiktionary e das
   *  frases: "Straße" toma o lugar de "strasse", e quando as duas existem ("Masse" e "Maße") o uso nas frases decide.
   *  A grafia de antes da reforma ("daß", "Kuß", "gewiße") não volta. */
  function comEszett(lista) {
    const deSs = new Map(), vezes = new Map();
    for (const f of frases) for (const w of palavras(f[0])) if (/ß|ss/.test(w)) vezes.set(w, (vezes.get(w) ?? 0) + 1);
    // nome próprio não conta: "Riß" é um rio, e nem por isso "riß" (rasgou) voltou a se escrever assim
    const velha = (w, n = 0) => { const a = origens.get(w)?.filter((x) => !x.nome || x.velha); return !!a?.length && n < 4 && a.every((x) => x.velha || (x.de?.includes("ß") && velha(x.de, n + 1))); };
    for (const w of new Set([...origens.keys(), ...vezes.keys()])) if (w.includes("ß") && !velha(w)) { const k = w.replace(/ß/g, "ss"); (deSs.get(k) ?? deSs.set(k, new Set()).get(k)).add(w); }
    // "Masse" é palavra por si, e fica mesmo que as frases só tragam "Maße"; "Strasse" é só o jeito suíço de escrever
    const suico = (w, n = 0) => { const a = origens.get(w)?.filter((x) => !x.nome); return !a?.length || (n < 4 && a.every((x) => x.suica || (x.de && suico(x.de, n + 1)))); };
    // sem uso nas frases, a conta de cima não sabe: estas escrevem-se com ss (ou levam só um dos dois ß)
    const ASSIM = { rußen: "russen", boß: "boss", roß: "ross", vermeßen: "vermessen", ablaßen: "ablassen", abgelaßen: "abgelassen", mißhandelt: "misshandelt", mißverstehen: "missverstehen", reißverschluß: "reißverschluss",
      schloßen: "schlossen", geschoß: "geschoss", geschoße: "geschosse", obergeschoß: "obergeschoss", untergeschoß: "untergeschoss" };
    const nova = [], tem = new Set();
    let trocadas = 0;
    for (const [w, v] of lista) {
      const outras = [...(deSs.get(w) ?? [])].filter((x) => x !== w), n = (x) => vezes.get(x) ?? 0;
      const total = n(w) + outras.reduce((s, x) => s + n(x), 0);
      const ficam = !outras.length ? [w] : total >= 3 ? [...outras, w].filter((x) => n(x) / total >= 0.1).sort((a, b) => n(b) - n(a)) : [...outras];
      if (outras.length && !ficam.includes(w) && (total < 3 ? !suico(w) : origens.get(w)?.some((x) => x.verbete && !x.velha))) ficam.push(w);
      if (!ficam.includes(w)) trocadas++;
      for (const f of ficam) { const x = ASSIM[f] ?? f; if (!tem.has(x)) { tem.add(x); nova.push([x, v]); } }
    }
    console.log(`ß: ${trocadas} palavras da lista de frequência voltaram à grafia alemã`);
    return nova;
  }
  const POS = { noun: "s", name: "np", verb: "v", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", det: "det", article: "art", intj: "interj", num: "num", particle: "part", phrase: "loc", prep_phrase: "loc", proverb: "loc", contraction: "contr", counter: "cont", suffix: "suf", prefix: "pref", character: null, symbol: null, letter: null, punct: null, romanization: null };
  const RUIM = new Set(["obsolete", "archaic", "rare", "dated", "historical", "misspelling", "nonstandard", "alt-of", "alternative", "abbreviation", "initialism", "pronunciation-spelling"]);
  const dic = new Map(), formas = new Map();
  const somaForma = (f, lema, m) => {
    if (f === lema) return;
    const a = formas.get(f) ?? formas.set(f, new Map()).get(f);
    if (!a.has(lema)) a.set(lema, m ?? "");
  };
  const fracas = new Map(), fraca = (f, lema) => { if (f !== lema) (fracas.get(f) ?? fracas.set(f, new Set()).get(f)).add(lema); };
  // 1ª leitura: verbetes (sentidos em inglês, som, gênero) e formas flexionadas
  let lidas = 0;
  for await (const l of gz(join(fontes, "wiktionary", `en-${L.nome}.jsonl.gz`))) {
    lidas++;
    const mw = l.match(cabeca);
    if (!mw) continue;
    const w = nfc(JSON.parse(mw[1])).replace(/’/g, "'"), k = baixa(w);
    if (!vocab.has(k)) continue;
    // letra sozinha é abreviatura, nota de dicionário ou peça de xadrez ("m: frade"): só vale a que é palavra na língua
    if (/^\p{Script=Latin}$/u.test(k) && !LETRA_PALAVRA[lingua]?.includes(k)) continue;
    let e; try { e = JSON.parse(l); } catch { continue; }
    const classe = POS[e.pos];
    if (!classe) continue;
    const proprios = [];
    const cabecalho = (e.head_templates ?? []).map((h) => h.expansion ?? "").join(" ");
    // "fin m or (archaic) f": o arcaico é do gênero, não do sentido, e a extração marca todos os sentidos
    const daCabeca = new Set([...RUIM].filter((t) => cabecalho.includes(`(${t})`) && e.senses.every((s) => (s.tags ?? []).includes(t))));
    for (const s of e.senses ?? []) {
      const alvo = origem(s.form_of?.[0]?.word) ?? null;
      if (alvo) { if (!(s.tags ?? []).some((t) => ["obsolete", "archaic", "misspelling"].includes(t))) somaForma(k, alvo, (s.tags ?? []).filter((t) => t !== "form-of").join(" ")); else fraca(k, alvo); continue; }
      const alt = origem(s.alt_of?.[0]?.word);
      // sigla não é forma de palavra: "no" não é "noroeste", "eu" não é "États-Unis". Já "buen" e "peli" são a própria
      // palavra encurtada, e o Wiktionary também as marca como abreviatura
      if (alt) {
        const t = new Set(s.tags ?? []), curta = t.has("apocopic") || t.has("clipping");
        if ((!curta && ["abbreviation", "initialism", "acronym"].some((x) => t.has(x))) || ["misspelling", "obsolete", "archaic"].some((x) => t.has(x))) fraca(k, alt); else somaForma(k, alt, "variante");
        continue;
      }
      if ((s.tags ?? []).some((t) => RUIM.has(t) && !daCabeca.has(t)) || !s.glosses?.length) continue;
      const g = s.glosses.at(-1);
      if (g.length < 160) proprios.push({ en: g, r: (s.tags ?? []).filter((t) => ["colloquial", "slang", "vulgar", "formal", "Spain", "Mexico", "Argentina", "Latin-America", "Switzerland", "Austria", "Canada", "Quebec", "Belgium", "figuratively", "reflexive", "transitive", "intransitive"].includes(t)) });
    }
    if (!proprios.length) continue;
    const sons = (e.sounds ?? []).filter((s) => s.ipa);
    const am = sons.find((s) => (s.tags ?? []).some((t) => /Latin-America/.test(t)) && s.ipa.startsWith("/")) ?? sons.find((s) => s.ipa.startsWith("/") && !(s.tags ?? []).some((t) => /Spain|Austria|Switzerland|Quebec|Canada|Louisiana/.test(t))) ?? sons[0];
    const args = cabecalho.replace(/\bor \((?:archaic|obsolete|rare|dated|nonstandard|proscribed)[^)]*\) [mfn]\b/g, "");
    let genero = null;
    if (classe === "s") {
      if (lingua === "de") { const m = args.match(/\b([mfn])\b(?: or ([mfn])\b)?/); genero = m ? m[1] + (m[2] ?? "") : null; }
      else if (lingua !== "ja") genero = /\bm or f\b|\bm f\b|\bmf\b/.test(args) ? "mf" : /\bf\b/.test(args) ? "f" : /\bm\b/.test(args) ? "m" : null;
    }
    const v = dic.get(k) ?? dic.set(k, { t: w, ipa: null, s: [] }).get(k);
    // a sigla ("NE", nord-est) vem antes da palavra comum no arquivo: no título e no som manda a de caixa baixa
    if (w === k && v.t !== w) { for (const s of v.s) s.t ??= v.t; v.t = w; v.ipa = null; }
    if (!v.ipa && am && w === v.t) v.ipa = am.ipa;
    v.s.push({ c: classe, ...(genero ? { g: genero } : {}), en: proprios.slice(0, 8), pt: [], ...(w !== v.t ? { t: w } : {}) });
  }
  // 2ª: o português. Três fontes, da mais direta à menos: o Wikcionário em português (verbete da
  // língua e traduções dos verbetes portugueses) e as tabelas de tradução do Wiktionary em inglês.
  const cand = new Map(); // palavra -> classe -> Map(pt -> {n, sentido})
  const CL = { noun: "s", verb: "v", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", det: "det", article: "art", intj: "interj", num: "num", particle: "part", phrase: "loc", name: "np", contraction: "contr" };
  const poe = (w, classe, pt, fonte, sentido, ingles) => {
    const k = baixa(w).replace(/^(?:der|die|das|el|la|los|las|le|les|l') ?/, (m) => (vocab.has(baixa(w)) ? m : ""));
    if (!vocab.has(k)) return;
    // "lembrar (alguém de algo)" fica "lembrar"; "cai fora! - (coloquial: ...)" fica "cai fora!"
    const p = nfc(pt).replace(/\s+/g, " ").replace(/\s*-?\s*\([^)]*\)\s*$/, "").replace(/[.;:,]+$/, "").trim();
    if (!p || p.length > 60) return;
    const porClasse = cand.get(k) ?? cand.set(k, new Map()).get(k);
    const m = porClasse.get(classe) ?? porClasse.set(classe, new Map()).get(classe);
    const x = m.get(p) ?? m.set(p, { n: 0, f: new Set(), en: new Set() }).get(p);
    x.n++; x.f.add(fonte); if (ingles) x.en.add(ingles);
  };
  for await (const l of gz(join(fontes, "wiktionary", "pt-todos.jsonl.gz"))) {
    const proprio = l.includes(`"lang_code": "${lingua}", "lang": "`) ;
    if (!proprio && !l.includes('"lang_code": "pt", "lang": "Português"')) continue;
    let e; try { e = JSON.parse(l); } catch { continue; }
    const classe = CL[e.pos];
    if (!classe || !e.word) continue;
    if (e.lang_code === lingua) {
      for (const s of e.senses ?? []) for (const g of s.glosses ?? []) {
        if (/^(?:flex[ãa]o|forma|plural|feminino|masculino|singular|particípio|gerúndio|terceira|primeira|segunda|o mesmo que|vide|ver|abreviatura|sigla)\b/i.test(g)) continue;
        // "casa; moradia" vira duas; uma definição longa fica inteira
        for (const p of g.split(/\s*[;,]\s*/).length <= 4 && g.length < 60 ? g.split(/\s*[;,]\s*/) : [g]) poe(e.word, classe, p, "wp", null);
      }
    } else if (e.lang_code === "pt") {
      for (const t of e.translations ?? []) if (t.lang_code === lingua && t.word) poe(t.word, classe, e.word, "tp", t.sense ?? null);
    }
  }
  // o inglês de cada palavra portuguesa, em todas as tabelas: é com ele que o sentido se confere adiante
  const inglesDe = new Map(), tabelasDe = new Map();
  for await (const l of linhasDe(createReadStream(join(fontes, "wiktionary", "pivo.jsonl")))) {
    const e = JSON.parse(l), classe = CL[e.pos];
    if (!classe) continue;
    for (const p of e.pt) { const k = classe + "|" + nfc(p.w).toLowerCase(); (inglesDe.get(k) ?? inglesDe.set(k, new Set()).get(k)).add(e.en.toLowerCase()); }
    if (!e[lingua]) continue;
    for (const p of new Set(e.pt.map((x) => classe + "|" + nfc(x.w).toLowerCase()))) tabelasDe.set(p, (tabelasDe.get(p) ?? 0) + 1);
    for (const x of e[lingua]) for (const p of e.pt) if (!(p.g ?? []).includes("archaic")) poe(x.w, classe, p.w, "pv", null, e.en);
  }
  // 3ª: o uso. Quantas vezes a tradução aparece junto da palavra nas frases do Tatoeba decide a ordem.
  // Conta a palavra portuguesa nas formas dela (carro, carros; falar, falou), nunca o começo igual
  // ("carro" não é uso de "carroça"), e desconta o que aparece junto só por acaso ("ser", "de").
  const lemasDe = (w) => [w, ...(formas.get(w)?.keys() ?? [])];
  const juntos = new Map(), nPt = new Map(), nL = new Map();
  const alvo = new Map(); // forma portuguesa -> candidatas que ela conta
  for (const porClasse of cand.values()) for (const [c, m] of porClasse) for (const p of m.keys()) for (const x of formasPt(p, c)) (alvo.get(x) ?? alvo.set(x, new Set()).get(x)).add(p);
  for (const f of frases) {
    const ps = [...new Set(palavras(f[0]).flatMap(lemasDe))].filter((w) => cand.has(w));
    const q = palavrasPt(f[1]), achadas = new Set();
    for (let a = 0; a < q.length; a++) for (let n = 1; n <= 3 && a + n <= q.length; n++) for (const p of alvo.get(q.slice(a, a + n).join(" ")) ?? []) achadas.add(p);
    for (const p of achadas) nPt.set(p, (nPt.get(p) ?? 0) + 1);
    for (const w of ps) {
      nL.set(w, (nL.get(w) ?? 0) + 1);
      const minhas = new Set([...cand.get(w).values()].flatMap((m) => [...m.keys()]));
      for (const p of achadas) if (minhas.has(p)) juntos.set(w + "|" + p, (juntos.get(w + "|" + p) ?? 0) + 1);
    }
  }
  const usoDe = (w, p) => { const n = juntos.get(w + "|" + p) ?? 0, acaso = ((nL.get(w) ?? 0) * (nPt.get(p) ?? 0)) / frases.length; return n > acaso * 3 ? n : 0; };
  if (process.env.RITFER_PROVAS) writeFileSync(process.env.RITFER_PROVAS, JSON.stringify(Object.fromEntries([...cand].map(([w, pc]) => [w, Object.fromEntries([...pc].map(([c, m]) => [c, [...m].map(([p, x]) => [p, [...x.f].join("+"), x.n, [...x.en], usoDe(w, p), postoPt.get(p.toLowerCase()) ?? 99999])]))]))));
  // 4ª: a prova. Um sentido só entra se o inglês da palavra portuguesa está na definição do verbete
  // ("caminhão" é truck, e truck não define "carro"), se o uso nas frases confirma, ou se duas fontes
  // dizem o mesmo. Sorteio de 22/12/2026: sem isto, dois de cinco verbetes traziam sentido errado.
  const cabecas = (g) => g.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").toLowerCase().split(/\s*[;,:]\s*|\s+or\s+/).map((x) => x.replace(/^(?:to|a|an|the)\s+/, "").replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const singular = (x) => x.replace(/-/g, "").replace(/(?:es|s)\b/g, "");
  /** o inglês de `p` define este verbete? Primeiro igual a uma das definições; depois, só com o inglês da
   *  própria tabela que juntou as duas, dentro da definição ("regulation" em "set of regulations"). Gíria não prova. */
  const confere = (s, p, daTabela) => {
    const en = inglesDe.get(s.c + "|" + p.toLowerCase()), defs = s.en.filter((x) => !(x.r ?? []).some((r) => r === "slang" || r === "vulgar" || r === "colloquial"));
    if (en && defs.some((x) => cabecas(x.en).some((y) => en.has(y)))) return true;
    return defs.some((x) => { const t = " " + singular(x.en.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^\p{L}\s-]/gu, " ")) + " "; return [...daTabela].some((y) => y.length > 3 && t.includes(" " + singular(y) + " ")); });
  };
  /** parentes de verdade ("eliminación" e "eliminação"): vindos de uma tabela de tradução, não são falsos amigos */
  const parente = (a, b) => {
    a = a.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/cion$/, "cao").replace(/dad$/, "dade").replace(/ll/g, "l"); b = b.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    if (Math.min(a.length, b.length) < 5) return false;
    let l = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = n; }
    return l[b.length] / Math.max(a.length, b.length) <= 0.3;
  };
  // português de Portugal, quando há outra opção: "pelos vistos", "comboio", "actividade"
  const DE_LA = /^(?:pelos vistos|autocarro|comboio|telem[óo]vel|rapariga|cave|sertã|deitar fora|em linha|ecrã|talho|peúga|frigorífico|casa de banho|pequeno-almoço|chávena|sanita|travão|camião|camionista|registo|utente|montra|guarda-redes|betão|biberão|agrafo|rebuçado|ementa|portagem|boleia|berma|relva|miúdo|puto|equipa|ténis|desporto|desportivo|golo|carta de condução|blogue|bilhete de identidade|hospedeira|passeio|grelhador|magoar|percurso|fixe|tareia|gajo|bué)$/;
  const semAcento = (x) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ct/g, "t").replace(/c[cç]/g, "c").replace(/pt/g, "t").replace(/-/g, "");
  const brasileiro = (l) => { const f = l.filter((x) => !DE_LA.test(x.p) && !(/ct|cç|pç|[óé][nm]/.test(x.p) && l.some((y) => y !== x && semAcento(y.p) === semAcento(x.p)))); return f.length ? f : l; };
  const PESO = { wp: 2, tp: 2, pv: 1 };
  const ordem = (w, m) => {
    let l = [...m].map(([p, x]) => ({ p, u: usoDe(w, p), f: [...x.f].reduce((s, y) => s + PESO[y], 0) + Math.min(x.n, 4) / 4, r: postoPt.get(p.toLowerCase()) ?? 99999 }));
    const total = l.reduce((s, x) => s + x.u, 0);
    // tradução que o uso não confirma e que quase ninguém escreve no Brasil sai, se houver outra
    if (total >= 5) l = l.filter((x) => x.u / total >= 0.02 || (x.f >= 2 && x.r < 20000));
    const boas = l.filter((x) => x.r < 60000 || /[ -]/.test(x.p));
    if (boas.length) l = boas;
    const v = (x) => (total ? (x.u / total) * 12 : 0) + Math.log2(x.u + 1) * 0.6 + x.f - Math.log10(x.r) - Math.max(0, x.p.split(" ").length - 2) * 1.5;
    return l.sort((a, b) => v(b) - v(a));
  };
  const obj = {};
  let comPt = 0;
  const NO_MAX = 4;
  /** as candidatas de uma classe repartidas pelos verbetes dela: cada palavra vai ao verbete que a define */
  const reparte = (k, verbetes, m) => {
    let l = brasileiro(ordem(k, m));
    // "sol" e "Sol" são uma tradução só; e palavra de um gênero não traz o par do outro ("mecánico: mecânica")
    const menores = new Set(l.map((x) => x.p)), generos = new Set(verbetes.map((s) => s.g ?? "")), g = generos.size === 1 ? [...generos][0] : "";
    l = l.filter((x) => { const b = x.p[0].toLowerCase() + x.p.slice(1); return b === x.p || !menores.has(b); });
    const fem = g === "f" || (!g && /feminine/.test([...(formas.get(k)?.values() ?? [])].join(" ")));
    if (g === "m" || fem) l = l.filter((x) => !(fem ? /o$/.test(x.p) && menores.has(x.p.slice(0, -1) + "a") : /a$/.test(x.p) && menores.has(x.p.slice(0, -1) + "o")));
    const total = l.reduce((s, x) => s + x.u, 0), onde = new Map(verbetes.map((s) => [s, []]));
    const comDef = verbetes.filter((s) => s.en.length), definida = l.some((x) => comDef.some((s) => confere(s, x.p, m.get(x.p).en)));
    const sobra = [];
    // uma tabela só, sem uso: vale quando a palavra portuguesa quase só traduz esta ("padrão" traduz tanta
    // coisa que uma tabela com "vara" não prova nada) ou quando é parente dela
    const fraca = (x) => { const y = m.get(x.p); return x.u < 2 && y.f.size === 1 && y.n === 1 && !(comDef.length && y.f.has("wp")) && !parente(k, x.p) && 1 / (tabelasDe.get(verbetes[0].c + "|" + x.p.toLowerCase()) ?? 1) < 0.2; };
    l = l.filter((x) => !(comDef.length && fraca(x)));
    for (const x of l) {
      const donos = comDef.filter((s) => confere(s, x.p, m.get(x.p).en)), fontes = m.get(x.p).f.size;
      if (donos.length) for (const s of donos) onde.get(s).push(x);
      else if ((x.u >= 3 && x.u / total >= 0.1) || (!definida && parente(k, x.p)) || (x.u >= 1 && fontes >= 2) || (!comDef.length && (fontes >= 2 || m.get(x.p).f.has("wp")))) onde.get(verbetes[0]).push(x);
      else sobra.push(x);
    }
    // nada passou: fica a melhor, se veio de tradução direta ou de duas fontes; senão a definição responde sozinha
    if (![...onde.values()].some((x) => x.length)) { const x = sobra.find((y) => m.get(y.p).f.size >= 2 || !m.get(y.p).f.has("pv") || m.get(y.p).n >= 2) ?? (comDef.length ? null : sobra[0]); if (x) onde.get(verbetes[0]).push(x); }
    for (const [s, xs] of onde) s.pt = xs.sort((a, b) => l.indexOf(a) - l.indexOf(b)).filter((x, i) => i === 0 || x.u >= 2 || (i < 3 && (m.get(x.p).f.size >= 2 || m.get(x.p).n >= 2) && x.r < 15000)).slice(0, NO_MAX).map((x) => x.p);
  };
  // quantas vezes a palavra vem com maiúscula no meio da frase: "como" quase nunca é o lago Como
  const nome2 = new Map();
  for (const f of frases) for (const m of nfc(f[0]).matchAll(/(?<=[\p{L}\p{N},;] )\p{L}+/gu)) { const k = baixa(m[0]), a = nome2.get(k) ?? nome2.set(k, [0, 0]).get(k); a[m[0] === k ? 0 : 1]++; }
  const eNome = (k) => { const [a, b] = nome2.get(k) ?? [0, 0]; return a + b ? b / (a + b) : 0; };
  const LUGAR = /\b(?:country|continent|city|capital|town|village|state|province|region|island|islands|ocean|sea|river|mountain|mountains|planet|language|department|municipality)\b/i;
  for (const [k, v] of dic) {
    for (const [c, m] of cand.get(k) ?? []) {
      let vs = v.s.filter((s) => s.c === c);
      if (!vs.length) { vs = [{ c, pt: [], en: [] }]; v.s.push(vs[0]); }
      reparte(k, vs, m);
    }
    // nome de pessoa não se traduz; nome próprio que não é lugar só fica quando a palavra não é outra coisa
    for (const s of v.s) if (s.c === "np" && s.en.some((x) => /\b(?:given name|surname)\b/.test(x.en))) { s.pt = []; s.nome = 1; }
    // nome de pessoa que o Wikcionário em português põe como substantivo ("juan: João") é nome, e classe
    // sem definição em inglês só fica quando não há outra, ou quando o uso confirma palavra nova
    const nome = v.s.some((s) => s.nome), ditas = new Set(v.s.filter((s) => s.en.length).flatMap((s) => s.pt));
    if (v.s.some((s) => s.en.length)) v.s = v.s.filter((s) => s.en.length || (!nome && s.pt.some((p) => usoDe(k, p) >= 3 && !ditas.has(p))));
    const outra = v.s.some((s) => s.c !== "np" && s.pt.length);
    if (eNome(k) < 0.2 && lingua !== "de" && lingua !== "ja" && nome2.has(k)) v.s = v.s.filter((s) => s.c !== "np").map((s) => ({ ...s, pt: s.pt.filter((p) => p !== k[0].toUpperCase() + k.slice(1)) }));
    let l = v.s.filter((s) => s.c !== "np" || !outra || (eNome(k) >= 0.2 && s.pt.length && s.en.some((x) => LUGAR.test(x.en))));
    if (lingua !== "de" && eNome(k) < 0.5) l = [...l.filter((s) => s.c !== "np"), ...l.filter((s) => s.c === "np")];
    // verbete sem português só fica se nenhum outro da palavra tem; e o mesmo sentido não aparece duas vezes
    if (l.some((s) => s.pt.length)) l = l.filter((s) => s.pt.length);
    const juntas = [];
    for (const s of l) {
      const igual = s.pt.length && juntas.find((x) => x.c === s.c && x.pt.join("|") === s.pt.join("|"));
      if (!igual) { juntas.push(s); continue; }
      igual.en.push(...s.en);
      if (s.g && igual.g && s.g !== igual.g) igual.g = "mf";
    }
    v.s = juntas;
    if (v.s.some((s) => s.pt.length)) comPt++;
  }
  for (const [k, porClasse] of cand) if (!dic.has(k) && ([...k].length > 1 || LETRA_PALAVRA[lingua] === undefined || LETRA_PALAVRA[lingua].includes(k))) { const s = [...porClasse].map(([c, m]) => { const x = { c, pt: [], en: [] }; reparte(k, [x], m); return x; }).filter((x) => x.pt.length); if (s.length) { dic.set(k, { t: k, ipa: null, s }); comPt++; } }
  for (const k of [...dic.keys()].sort((a, b) => (posto.get(a) ?? 1e9) - (posto.get(b) ?? 1e9))) obj[k] = dic.get(k);
  // "notas" é plural de "nota" e também gíria para metido; "rayos", raios e uma praga. Quando o uso nunca
  // confirma o verbete próprio e confirma o da palavra de origem, o próprio sai e quem responde é a origem.
  let saiu = 0;
  // nas frases em que a grafia aparece, a tradução traz o sentido dela ou o da palavra de origem?
  const pesa = new Map(); // forma -> [próprio, origem]
  const fmt = (w) => new Set((obj[w]?.s ?? []).flatMap((s) => s.pt.flatMap((p) => [...formasPt(p, s.c)])));
  const guardado = new Map(), de = (w) => guardado.get(w) ?? guardado.set(w, fmt(w)).get(w);
  for (const f of frases) {
    const q = palavrasPt(f[1]), tem = new Set(); for (let a = 0; a < q.length; a++) for (let n = 1; n <= 3 && a + n <= q.length; n++) tem.add(q.slice(a, a + n).join(" "));
    for (const w of new Set(palavras(f[0]))) {
      if (!obj[w] || !formas.has(w)) continue;
      const x = pesa.get(w) ?? pesa.set(w, [0, 0]).get(w);
      if ([...de(w)].some((y) => tem.has(y))) x[0]++;
      if ([...formas.get(w).keys()].some((o) => o !== w && daLista.has(o) && [...de(o)].some((y) => tem.has(y)))) x[1]++;
    }
  }
  for (const [f, m] of formas) {
    const v = obj[f]; if (!v) continue;
    const [meu, dela] = pesa.get(f) ?? [0, 0];
    if (![...m.keys()].some((l) => l !== f && daLista.has(l) && obj[l]?.s.some((s) => s.pt.length)) || meu > dela) continue;
    const vale = v.s.filter((s) => s.en.some((x) => !(x.r ?? []).some((r) => r === "slang" || r === "vulgar" || r === "colloquial")));
    if (vale.length) { v.s = vale; v.d = 1; } else { delete obj[f]; dic.delete(f); saiu++; }
  }
  console.log(`${saiu} verbetes que só escondiam a palavra de origem; ${Object.values(obj).filter((v) => v.d).length} ficam depois dela`);
  const fo = {};
  // "étrangères" vem de "étrangère", que vem de "étranger": a que não tem verbete passa adiante. A que tem não passa:
  // "weist" é de "weisen" (mostrar), que também é plural de "Weise" (jeito), e o caminho acabava em "jeito"
  const ate = (f, serve, n = 0) => [...new Set([...(formas.get(f)?.keys() ?? [])].flatMap((x) => (dic.has(x) ? (serve(x) ? [x] : []) : n < 3 ? ate(x, serve, n + 1) : [])))].filter((x) => x !== f);
  const temPt = (w) => !!dic.get(w)?.s.some((x) => x.pt.length), leva = (w) => temPt(w) || [].concat(fo[w] ?? []).some(temPt);
  const guarda = (f, ls) => { const l = ls.some(temPt) ? ls.filter(temPt) : ls; if (l.length) fo[f] = l.length === 1 ? l[0] : l; };
  for (const f of formas.keys()) if (vocab.has(f)) guarda(f, ate(f, (x) => daLista.has(x)));
  // o que segue é a segunda chance de quem não chega a português nenhum; o verbete vazio que houver sai da frente
  const segunda = (w, ls) => { guarda(w, ls); delete obj[w]; };
  // abreviatura, grafia antiga e erro comum respondem pela palavra inteira: "aprox", "click", "razon"
  for (const [f, m] of fracas) if (vocab.has(f) && !leva(f)) { const ls = [...m].flatMap((x) => (temPt(x) ? [x] : [].concat(fo[x] ?? []).filter(temPt))); if (ls.length) segunda(f, [...new Set(ls)]); }
  // escrita sem acento, como em mensagem ("tambien", "tres", "fuer"): responde a palavra com acento, se for uma só
  const semSinal = (w) => w.normalize("NFD").replace(/\p{M}/gu, ""), comSinal = new Map();
  const escritas = (w) => [semSinal(w), ...(lingua === "de" ? [w.replace(/[äöü]/g, (x) => ({ ä: "ae", ö: "oe", ü: "ue" })[x])] : [])].filter((x) => x !== w);
  if (lingua !== "ja") for (const [w] of freq) if (leva(w)) for (const x of escritas(w)) (comSinal.get(x) ?? comSinal.set(x, []).get(x)).push(w);
  // com verbete próprio, ainda que só em inglês, é outra palavra ("aise" não é "aisé"); em alemão, também com origem
  // própria: o trema muda a palavra ("Forderung" é exigência, "Förderung" é incentivo)
  const outra = (w) => !!dic.get(w)?.s.length || (lingua === "de" && !!(fo[w] || formas.has(w)));
  for (const [w] of freq) { const l = !leva(w) && !outra(w) ? comSinal.get(w) : null; if (l?.length === 1) segunda(w, temPt(l[0]) ? [l[0]] : [].concat(fo[l[0]])); }
  // por último, a origem que nem a lista nem as frases trazem; a que ninguém usou sai do dicionário
  const deFora = new Set();
  for (const f of formas.keys()) if (vocab.has(f) && !leva(f)) { const ls = ate(f, temPt); if (ls.length) { segunda(f, ls); for (const x of ls) deFora.add(x); } }
  for (const w of Object.keys(obj)) if (!daLista.has(w) && !deFora.has(w)) delete obj[w];
  writeFileSync(join(saida, "dicionario.json"), JSON.stringify(obj));
  writeFileSync(join(saida, "formas.json"), JSON.stringify(fo));
  // a régua: as 15.000 mais comuns achadas (direto ou pela forma) e com português
  const acha = (w) => [w, ...[].concat(fo[w] ?? [])].map((x) => obj[x]).filter(Boolean);
  for (const n of [1000, 5000, 15000]) {
    const top = freq.slice(0, n).map(([w]) => w);
    const no = top.filter((w) => acha(w).length), pt = no.filter((w) => acha(w).some((v) => v.s.some((s) => s.pt.length)));
    console.log(`${lingua}: das ${n} mais comuns, ${no.length} no dicionário, ${pt.length} com português`);
    if (n === 1000) console.log("  sem português:", top.filter((w) => !pt.includes(w)).slice(0, 60).join(" "));
  }
  console.log(`dicionário ${lingua}: ${lidas} verbetes lidos, ${Object.keys(obj).length} palavras (${comPt} com português), ${Object.keys(fo).length} formas`);
}
