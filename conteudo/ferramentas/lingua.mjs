// Ritfer: monta os dados de uma língua (frases, dicionário e formas) a partir de fontes livres.
// Serve para espanhol (es), francês (fr), alemão (de) e japonês (ja).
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

export const LINGUAS = {
  es: { iso3: "spa", nome: "Spanish" },
  fr: { iso3: "fra", nome: "French" },
  de: { iso3: "deu", nome: "German" },
  ja: { iso3: "jpn", nome: "Japanese" },
};
const [lingua, ...etapas] = process.argv.slice(2);
const L = LINGUAS[lingua];
if (!L) { console.error("língua: es, fr, de ou ja"); process.exit(1); }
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
const palavrasPt = (t) => nfc(t).toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];

// Marcas do português de Portugal: quem estuda aqui é do Brasil. As fortes tiram a frase; as leves só
// fazem perder para outra tradução.
const PT_FORTE = /\b(autocarros?|comboios?|telem[óo]ve(?:l|is)|pequeno-almoço|casa de banho|rapariga(?:s)?|mi[úu]d[oa]s?|ecrãs?|equipas?|facto|contactos?|autoclismo|peúgas?|talho|connosco|sítios?|desporto|desportos|desportiv[oa]s?|económic[oa]s?|académic[oa]s?|bué|giro|giros|gira|giras|chávenas?|frigorífico|autoestrada|sandes|vós|vossos?|vossas?|convosco|haveis|sois|estais|tendes|ides|fazeis|quereis|podeis|sabeis|dizeis|andar de elétrico|deveras|imenso|acção|acções|direcção|projecto|projectos|objecto|objectos|activ[oa]s?|actual|actualmente|óptim[oa]s?|baptiz\w*|húmid[oa]s?|bebé|bebés|cómod[oa]s?|fenómen[oa]s?|ténis|génio|género|oxigénio|efémer[oa]|prémios?|matrimónio|património|demónios?|António|Mónica|Verónica|Jerónimo)\b|\b(?:est(?:ou|á|ás|amos|ão|ava|avas|ávamos|avam|ive|eve|ivemos|iveram)|ando|andas|anda|andam|andava|andavam) a \p{L}+[aeio]r\b/iu;
const PT_LEVE = /\b(tu|teu|teus|tua|tuas|contigo|ti|te)\b|\p{L}+-(?:me|te|se|lhe|lhes|nos|o|a|os|as|lo|la|los|las|no|na)\b/iu;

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
  writeFileSync(join(saida, "frases.tsv"), ["t\tpt\tid\tautor\tpt_id\tpt_autor\tnativo",
    ...linhas.map((l) => [l.texto, l.tp, l.id, l.autor, l.p, l.ap, l.nativo ? 1 : 0].map(semTab).join("\t"))].join("\n"));
  console.log("frases", lingua, JSON.stringify(conta));
}

if (etapas.includes("dicionario")) {
  const freq = JSON.parse(readFileSync(join(fontes, "frequencia", `${lingua}.json`), "utf8"));
  writeFileSync(join(saida, "frequencia.json"), JSON.stringify(freq.map(([w]) => w).slice(0, 40000)));
  const posto = new Map(freq.map(([w], i) => [w, i + 1]));
  const postoPt = new Map(JSON.parse(readFileSync(join(fontes, "frequencia", "pt.json"), "utf8")).map(([w], i) => [w, i + 1]));
  // vocabulário que interessa: a lista de frequência e tudo o que aparece nas frases
  const frases = readFileSync(join(saida, "frases.tsv"), "utf8").split("\n").slice(1).map((l) => l.split("\t"));
  const vocab = new Set(posto.keys());
  for (const f of frases) for (const w of palavras(f[0])) vocab.add(w);
  const baixa = (w) => nfc(w).toLowerCase().replace(/’/g, "'");
  const POS = { noun: "s", name: "np", verb: "v", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", det: "det", article: "art", intj: "interj", num: "num", particle: "part", phrase: "loc", prep_phrase: "loc", proverb: "loc", contraction: "contr", counter: "cont", suffix: "suf", prefix: "pref", character: null, symbol: null, letter: null, punct: null, romanization: null };
  const RUIM = new Set(["obsolete", "archaic", "rare", "dated", "historical", "misspelling", "nonstandard", "alt-of", "alternative", "abbreviation", "initialism", "pronunciation-spelling"]);
  const dic = new Map(), formas = new Map();
  const somaForma = (f, lema, m) => {
    if (f === lema) return;
    const a = formas.get(f) ?? formas.set(f, new Map()).get(f);
    if (!a.has(lema)) a.set(lema, m ?? "");
  };
  // 1ª leitura: verbetes (sentidos em inglês, som, gênero) e formas flexionadas
  let lidas = 0;
  for await (const l of gz(join(fontes, "wiktionary", `en-${L.nome}.jsonl.gz`))) {
    lidas++;
    const mw = l.match(/"word": ("(?:[^"\\]|\\.)*"), "lang": /);
    if (!mw) continue;
    const w = nfc(JSON.parse(mw[1])).replace(/’/g, "'"), k = baixa(w);
    if (!vocab.has(k)) continue;
    let e; try { e = JSON.parse(l); } catch { continue; }
    const classe = POS[e.pos];
    if (!classe) continue;
    const proprios = [];
    for (const s of e.senses ?? []) {
      const alvo = s.form_of?.[0]?.word ?? null;
      if (alvo) { if (!(s.tags ?? []).some((t) => ["obsolete", "archaic", "misspelling"].includes(t))) somaForma(k, baixa(alvo), (s.tags ?? []).filter((t) => t !== "form-of").join(" ")); continue; }
      const alt = s.alt_of?.[0]?.word;
      if (alt) { somaForma(k, baixa(alt), "variante"); continue; }
      if ((s.tags ?? []).some((t) => RUIM.has(t)) || !s.glosses?.length) continue;
      const g = s.glosses.at(-1);
      if (g.length < 160) proprios.push({ en: g, r: (s.tags ?? []).filter((t) => ["colloquial", "slang", "vulgar", "formal", "Spain", "Mexico", "Argentina", "Latin-America", "Switzerland", "Austria", "Canada", "Quebec", "Belgium", "figuratively", "reflexive", "transitive", "intransitive"].includes(t)) });
    }
    if (!proprios.length) continue;
    const sons = (e.sounds ?? []).filter((s) => s.ipa);
    const am = sons.find((s) => (s.tags ?? []).some((t) => /Latin-America/.test(t)) && s.ipa.startsWith("/")) ?? sons.find((s) => s.ipa.startsWith("/") && !(s.tags ?? []).some((t) => /Spain|Austria|Switzerland|Quebec|Canada|Louisiana/.test(t))) ?? sons[0];
    const args = (e.head_templates ?? []).map((h) => h.expansion ?? "").join(" ");
    let genero = null;
    if (classe === "s") {
      if (lingua === "de") { const m = args.match(/\b([mfn])\b(?: or ([mfn])\b)?/); genero = m ? m[1] + (m[2] ?? "") : null; }
      else if (lingua !== "ja") genero = /\bm or f\b|\bm f\b|\bmf\b/.test(args) ? "mf" : /\bf\b/.test(args) ? "f" : /\bm\b/.test(args) ? "m" : null;
    }
    const v = dic.get(k) ?? dic.set(k, { t: w, ipa: null, s: [] }).get(k);
    if (!v.ipa && am) v.ipa = am.ipa;
    v.s.push({ c: classe, ...(genero ? { g: genero } : {}), en: proprios.slice(0, 8), pt: [], ...(w !== v.t ? { t: w } : {}) });
  }
  // 2ª: o português. Três fontes, da mais direta à menos: o Wikcionário em português (verbete da
  // língua e traduções dos verbetes portugueses) e as tabelas de tradução do Wiktionary em inglês.
  const cand = new Map(); // palavra -> classe -> Map(pt -> {n, sentido})
  const CL = { noun: "s", verb: "v", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", det: "det", article: "art", intj: "interj", num: "num", particle: "part", phrase: "loc", name: "np", contraction: "contr" };
  const poe = (w, classe, pt, fonte, sentido) => {
    const k = baixa(w).replace(/^(?:der|die|das|el|la|los|las|le|les|l') ?/, (m) => (vocab.has(baixa(w)) ? m : ""));
    if (!vocab.has(k)) return;
    // "lembrar (alguém de algo)" fica "lembrar"; "cai fora! - (coloquial: ...)" fica "cai fora!"
    const p = nfc(pt).replace(/\s+/g, " ").replace(/\s*-?\s*\([^)]*\)\s*$/, "").replace(/[.;:,]+$/, "").trim();
    if (!p || p.length > 60) return;
    const porClasse = cand.get(k) ?? cand.set(k, new Map()).get(k);
    const m = porClasse.get(classe) ?? porClasse.set(classe, new Map()).get(classe);
    const x = m.get(p) ?? m.set(p, { n: 0, f: new Set(), s: null }).get(p);
    x.n++; x.f.add(fonte); if (sentido && !x.s) x.s = sentido;
  };
  for await (const l of gz(join(fontes, "wiktionary", "pt-todos.jsonl.gz"))) {
    const proprio = l.includes(`"lang_code": "${lingua}", "lang": "`) ;
    if (!proprio && !l.includes('"lang_code": "pt", "lang": "Português"')) continue;
    let e; try { e = JSON.parse(l); } catch { continue; }
    const classe = CL[e.pos];
    if (!classe || !e.word) continue;
    if (e.lang_code === lingua) {
      for (const s of e.senses ?? []) for (const g of s.glosses ?? []) {
        if (/^(?:forma|plural|feminino|masculino|singular|particípio|gerúndio|terceira|primeira|segunda|o mesmo que|vide|ver|abreviatura|sigla)\b/i.test(g)) continue;
        // "casa; moradia" vira duas; uma definição longa fica inteira
        for (const p of g.split(/\s*[;,]\s*/).length <= 4 && g.length < 60 ? g.split(/\s*[;,]\s*/) : [g]) poe(e.word, classe, p, "wp", null);
      }
    } else if (e.lang_code === "pt") {
      for (const t of e.translations ?? []) if (t.lang_code === lingua && t.word) poe(t.word, classe, e.word, "tp", t.sense ?? null);
    }
  }
  for await (const l of linhasDe(createReadStream(join(fontes, "wiktionary", "pivo.jsonl")))) {
    if (!l.includes(`"${lingua}":`)) continue;
    const e = JSON.parse(l), classe = CL[e.pos];
    if (!classe) continue;
    for (const x of e[lingua]) for (const p of e.pt) if (!(p.g ?? []).includes("archaic")) poe(x.w, classe, p.w, "pv", null);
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
  const PESO = { wp: 2, tp: 2, pv: 1 };
  const ordem = (w, m) => {
    let l = [...m].map(([p, x]) => ({ p, u: usoDe(w, p), f: [...x.f].reduce((s, y) => s + PESO[y], 0) + Math.min(x.n, 4) / 4, r: postoPt.get(p.toLowerCase()) ?? 99999 }));
    const total = l.reduce((s, x) => s + x.u, 0);
    // tradução que o uso não confirma e que quase ninguém escreve no Brasil sai, se houver outra
    if (total >= 5) l = l.filter((x) => x.u / total >= 0.02 || (x.f >= 2 && x.r < 20000));
    const boas = l.filter((x) => x.r < 60000 || x.p.includes(" "));
    if (boas.length) l = boas;
    const v = (x) => (total ? (x.u / total) * 12 : 0) + Math.log2(x.u + 1) * 0.6 + x.f - Math.log10(x.r) - Math.max(0, x.p.split(" ").length - 2) * 1.5;
    return l.sort((a, b) => v(b) - v(a));
  };
  const obj = {};
  let comPt = 0;
  for (const [k, v] of dic) {
    const porClasse = cand.get(k);
    for (const s of v.s) {
      const m = porClasse?.get(s.c);
      if (m) { s.pt = ordem(k, m).slice(0, 6).map((x) => x.p); m.usado = true; }
    }
    // sentido só no Wikcionário em português: entra como classe própria
    for (const [c, m] of porClasse ?? []) if (!m.usado) v.s.push({ c, pt: ordem(k, m).slice(0, 6).map((x) => x.p), en: [] });
    if (v.s.some((s) => s.pt.length)) comPt++;
  }
  for (const [k, porClasse] of cand) if (!dic.has(k)) { dic.set(k, { t: k, ipa: null, s: [...porClasse].map(([c, m]) => ({ c, pt: ordem(k, m).slice(0, 6).map((x) => x.p), en: [] })) }); comPt++; }
  for (const k of [...dic.keys()].sort((a, b) => (posto.get(a) ?? 1e9) - (posto.get(b) ?? 1e9))) obj[k] = dic.get(k);
  const fo = {};
  for (const [f, m] of formas) if (vocab.has(f)) { const ls = [...m.keys()].filter((x) => dic.has(x)); if (ls.length) fo[f] = ls.length === 1 ? ls[0] : ls; }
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
