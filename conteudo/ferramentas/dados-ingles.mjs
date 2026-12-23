// Ritfer: o dicionário do inglês (conteudo/en/dados), a partir de fontes livres.
// Copyright (C) 2026 Alyssom Fernandes
// Licença do script: GNU AGPL-3.0-or-later. Os arquivos gerados levam a licença dos dados (CC BY-SA 4.0).
//
// Uso: node conteudo/ferramentas/dados-ingles.mjs      (antes: lingua.mjs en frases)
// Entradas (dados/acervo/linguas; ver ORIGEM.md de lá):
//   wiktionary/en-English.jsonl.gz, pt-todos.jsonl.gz; frequencia/en.json e pt.json; ../cmudict/cmudict.dict
// Saídas em conteudo/en/dados: frequencia.json, dicionario.json, formas.json, frases.tsv
//
// Cada palavra traz, por classe, as definições em inglês e o português na ordem do uso: quantas vezes
// cada tradução aparece junto da palavra nas frases do Tatoeba. "Ball" é "bola" antes de "baile".
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";
import { corrigirFormas, FECHADAS } from "./formas.mjs";
import { formasPt, palavrasPt } from "./portugues.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fontes = join(raiz, "dados", "acervo", "linguas"), saida = join(raiz, "conteudo", "en", "dados");
const linhasDe = (arq) => createInterface({ input: arq.endsWith(".gz") ? createReadStream(arq).pipe(createGunzip()) : createReadStream(arq), crlfDelay: Infinity });
const nfc = (t) => t.normalize("NFC");
const palavrasEn = (t) => t.toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:['-][a-z]+)*/g) ?? [];

const freq = JSON.parse(readFileSync(join(fontes, "frequencia", "en.json"), "utf8")).map(([w]) => w).filter((w) => /^[a-z]+(?:-[a-z]+)*$/.test(w) && (w.length > 1 || w === "a" || w === "i"));
const posto = new Map(freq.map((w, i) => [w, i + 1]));
const postoPt = new Map(JSON.parse(readFileSync(join(fontes, "frequencia", "pt.json"), "utf8")).map(([w], i) => [w, i + 1]));
const todasAsFrases = readFileSync(join(saida, "frases-todas.tsv"), "utf8").split("\n");
const frases = todasAsFrases.slice(1).map((l) => l.split("\t"));
const vocab = new Set(freq.slice(0, 45000));
for (const f of frases) for (const w of palavrasEn(f[0])) vocab.add(w);

const POS = { noun: "noun", name: "name", verb: "verb", adj: "adj", adv: "adv", prep: "prep", postp: "adv", conj: "conj", pron: "pron", det: "det", article: "article", intj: "intj", num: "num", particle: "particle", phrase: "phrase", prep_phrase: "phrase", contraction: "contraction" };
const DO_PT = { noun: "s", verb: "v", adj: "adj", adv: "adv" };
const RUIM = new Set(["obsolete", "archaic", "rare", "dated", "historical", "misspelling", "nonstandard", "alt-of", "alternative", "abbreviation", "initialism", "pronunciation-spelling", "dialectal"]);
const FEIO = new Set(["slang", "vulgar", "derogatory", "offensive", "ethnic", "slur"]);

/** A grafia do Brasil: "género" vira "gênero"; "acção" e "actual" perdem a letra muda quando a forma sem ela é a mais usada
 *  ("ficção" e "pacto" ficam). */
const DO_BRASIL = { registar: "registrar", registo: "registro", controlo: "controle", utilizador: "usuário", ficheiro: "arquivo", aterrar: "aterrissar", dezasseis: "dezesseis", dezassete: "dezessete", dezanove: "dezenove", polícia: "polícia", planear: "planejar", húmido: "úmido", humidade: "umidade", bebé: "bebê", biliões: "trilhões", camião: "caminhão", equipa: "equipe", facto: "fato", autocarro: "ônibus", comboio: "trem", telemóvel: "celular", ecrã: "tela", "pequeno-almoço": "café da manhã", desporto: "esporte", desportivo: "esportivo", reformado: "aposentado", reforma: "reforma", crocodile: "crocodilo", connosco: "conosco", acolá: "ali" };
function brasileira(p) {
  const q = p.split(" ").map((w) => {
    if (DO_BRASIL[w]) return DO_BRASIL[w];
    let x = w.replace(/é(?=[nm][aeiouáâãéêíóôõú])/g, "ê").replace(/ó(?=[nm][aeiouáâãéêíóôõú])/g, "ô");
    if (/cç|pç|ct|pt/.test(x) && !/^pacto|impacto|intacto|lácteo/.test(x)) { const y = x.replace(/[cp]ç/g, "ç").replace(/[cp]t/g, "t"); if ((postoPt.get(y) ?? 1e6) < (postoPt.get(x) ?? 1e6)) x = y; }
    return x;
  });
  return q.join(" ");
}

// ------------------------------------------------------------ 1. o Wiktionary em inglês
const dic = new Map(), formasCruas = {}, cand = new Map();
const poe = (w, classe, pt, fonte, sentido, marcas = [], ordem = 99) => {
  let p = brasileira(nfc(pt)).replace(/\s+/g, " ").replace(/\s*-?\s*\([^)]*\)\s*$/, "").replace(/[.;:,!]+$/, "").trim();
  if (!p || p.length > 45 || p.split(" ").length > 5 || /[[\]{}/=]/.test(p)) return;
  // em português, só nome de lugar e de pessoa leva maiúscula: "Turquia" não é tradução do peru, e a definição que começa com maiúscula vira minúscula
  if (classe !== "name" && p !== p.toLowerCase()) { if (fonte !== "wp") return; p = p[0].toLowerCase() + p.slice(1); if (p !== p.toLowerCase()) return; }
  const porClasse = cand.get(w) ?? cand.set(w, new Map()).get(w), m = porClasse.get(classe) ?? porClasse.set(classe, new Map()).get(classe);
  const x = m.get(p) ?? m.set(p, { n: 0, f: new Set(), ordem: 99, sentido: null, feio: 0, la: 0 }).get(p);
  x.n++; x.f.add(fonte); if (ordem < x.ordem) { x.ordem = ordem; x.sentido = sentido ?? x.sentido; }
  if (marcas.some((t) => FEIO.has(t)) || /\b(?:testicle|penis|vagina|buttocks|breast|prostitut|slang|vulgar|sexual intercourse)\b/i.test(sentido ?? "")) x.feio++;
  // a palavra de Portugal que já virou a daqui ("pequeno-almoço", "café da manhã") conta como daqui
  if (marcas.includes("Portugal") && !marcas.includes("Brazil") && p === nfc(pt).trim()) x.la++;
};
let lidas = 0;
const cabeca = /"word": "((?:[^"\\]|\\.)*)", "lang": "English"/;
for await (const l of linhasDe(join(fontes, "wiktionary", "en-English.jsonl.gz"))) {
  lidas++;
  const mw = l.match(cabeca);
  if (!mw) continue;
  let w; try { w = JSON.parse(`"${mw[1]}"`).replace(/’/g, "'"); } catch { continue; }
  const k = w.toLowerCase();
  if (!vocab.has(k)) continue;
  let e; try { e = JSON.parse(l); } catch { continue; }
  const classe = POS[e.pos];
  if (!classe) continue;
  const sentidos = e.senses ?? [];
  // a tabela de traduções vem no verbete ou dentro do sentido, conforme a página
  const pts = [...(e.translations ?? []), ...sentidos.flatMap((s) => (s.translations ?? []).map((t) => ({ ...t, sense: t.sense ?? s.glosses?.at(-1) })))].filter((t) => (t.lang_code ?? t.code) === "pt" && t.word);
  const deForma = sentidos.map((s) => s.form_of?.[0]?.word).find(Boolean);
  if (deForma && !pts.length && sentidos.every((s) => s.form_of || (s.tags ?? []).includes("form-of"))) {
    if (deForma.toLowerCase() !== k && w === k) formasCruas[k] ??= deForma.toLowerCase();
    continue;
  }
  // sigla e nome em maiúscula não respondem pela palavra comum ("WHO", "US", "Polish")
  if (w !== k && w === w.toUpperCase() && w.length > 1) continue;
  const bons = sentidos.filter((s) => s.glosses?.length && !(s.tags ?? []).some((t) => RUIM.has(t)));
  const defs = bons.map((s) => ({ t: s.glosses.at(-1), feio: (s.tags ?? []).some((t) => FEIO.has(t)) })).filter((g) => g.t.length < 160);
  // nome de gente não se traduz
  const deGente = classe === "name" && sentidos.some((s) => /\b(?:given name|surname|nickname|diminutive)\b/i.test(s.glosses?.join(" ") ?? ""));
  const ipas = (e.sounds ?? []).filter((s) => s.ipa?.startsWith("/")), us = ipas.find((s) => (s.tags ?? []).some((t) => /US|General-American/.test(t))) ?? ipas[0];
  if (defs.length || pts.length) {
    const v = dic.get(k) ?? dic.set(k, { ipa: null, s: [] }).get(k);
    if (!v.ipa && us) v.ipa = us.ipa;
    const s = v.s.find((x) => x.c === classe) ?? v.s[v.s.push({ c: classe, m: w !== k, defs: [] }) - 1];
    if (w === k) s.m = false;
    for (const g of defs) if (!s.defs.some((x) => x.t === g.t)) s.defs.push(g);
  }
  const ordem = new Map();
  if (!deGente) for (const t of pts) {
    const q = (t.sense ?? "").replace(/^\([^)]*\)\s*/, ""), o = ordem.get(q) ?? ordem.set(q, ordem.size).get(q);
    if (!(t.tags ?? []).some((x) => ["obsolete", "archaic", "dated", "rare"].includes(x))) poe(k, classe, t.word, "pv", q.slice(0, 140) || null, t.tags ?? [], o);
  }
  if (w === k) for (const f of e.forms ?? []) {
    const fw = f.form?.toLowerCase();
    if (fw && fw !== k && /^[a-z'-]+$/.test(fw) && !(f.tags ?? []).some((t) => ["alternative", "obsolete", "archaic", "dialectal", "rare", "nonstandard"].includes(t))) formasCruas[fw] ??= k;
  }
}

// ------------------------------------------------------------ 2. o Wikcionário em português
const CL = { noun: "noun", verb: "verb", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", det: "det", article: "article", intj: "intj", num: "num", particle: "particle", phrase: "phrase", name: "name", contraction: "contraction" };
for await (const l of linhasDe(join(fontes, "wiktionary", "pt-todos.jsonl.gz"))) {
  const ingles = l.includes('"lang_code": "en", "lang": "');
  if (!ingles && !l.includes('"lang_code": "pt", "lang": "Português"')) continue;
  let e; try { e = JSON.parse(l); } catch { continue; }
  const classe = CL[e.pos];
  if (!classe || !e.word) continue;
  if (e.lang_code === "en") {
    const k = e.word.toLowerCase();
    if (vocab.has(k)) (e.senses ?? []).forEach((s, i) => { for (const g of s.glosses ?? []) {
      if (/^(?:flex[ãa]o|forma|plural|feminino|masculino|singular|particípio|gerúndio|terceira|primeira|segunda|o mesmo que|vide|ver|abreviatura|sigla|passado|pretérito)\b/i.test(g)) continue;
      const ps = g.split(/\s*[;,]\s*/);
      for (const p of ps.length <= 5 && g.length < 70 ? ps : [g]) poe(k, classe, p, "wp", null, s.tags ?? [], i);
    } });
  } else if (e.lang_code === "pt") for (const t of e.translations ?? []) if (t.lang_code === "en" && t.word && vocab.has(t.word.toLowerCase())) poe(t.word.toLowerCase(), classe, e.word, "tp", null);
}

// ------------------------------------------------------------ 3. as formas
const temVerbete = Object.fromEntries([...dic].map(([k, v]) => [k, v]));
const { formas } = corrigirFormas(formasCruas, temVerbete, freq);

// ------------------------------------------------------------ 4. o uso, nas frases
const juntos = new Map(), nPt = new Map(), nEn = new Map(), alvo = new Map();
for (const pc of cand.values()) for (const [c, m] of pc) for (const p of m.keys()) for (const x of formasPt(p, DO_PT[c] ?? c)) (alvo.get(x) ?? alvo.set(x, new Set()).get(x)).add(p);
for (const f of frases) {
  const ps = [...new Set(palavrasEn(f[0]).flatMap((w) => (formas[w] ? [w, formas[w]] : [w])))].filter((w) => cand.has(w));
  const q = palavrasPt(f[1]), achadas = new Set();
  for (let a = 0; a < q.length; a++) for (let n = 1; n <= 3 && a + n <= q.length; n++) for (const p of alvo.get(q.slice(a, a + n).join(" ")) ?? []) achadas.add(p);
  for (const p of achadas) nPt.set(p, (nPt.get(p) ?? 0) + 1);
  for (const w of ps) {
    nEn.set(w, (nEn.get(w) ?? 0) + 1);
    const minhas = new Set([...cand.get(w).values()].flatMap((m) => [...m.keys()]));
    for (const p of achadas) if (minhas.has(p)) juntos.set(w + "|" + p, (juntos.get(w + "|" + p) ?? 0) + 1);
  }
}
const usoDe = (w, p) => { const n = juntos.get(w + "|" + p) ?? 0, acaso = ((nEn.get(w) ?? 0) * (nPt.get(p) ?? 0)) / frases.length; return n > acaso * 3 ? n : 0; };

// ------------------------------------------------------------ 5. a ordem
const DE_LA = /^(?:pelos vistos|autocarro|comboio|telem[óo]vel|rapariga|rapaz|cave|sertã|deitar fora|em linha|ecrã|talho|peúga|frigorífico|casa de banho|pequeno-almoço|chávena|sanita|travão|camião|camionista|registo|utente|montra|guarda-redes|betão|biberão|agrafo|rebuçado|ementa|portagem|boleia|berma|relva|miúdo|puto|equipa|facto|desporto|gelado|sandes|fato|sumo|bilhete de identidade|carta de condução|passadeira|golo|claque|adepto|gravata-borboleta|hospedeira|apelido|propina|cêntimo|quinta|penso|constipação|pica|bicha|gajo|fixe|giro|malta)$/i;
const semAcento = (x) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ct/g, "t").replace(/c[cç]/g, "c").replace(/pt/g, "t").replace(/-/g, "");
const PESO = { wp: 1.5, tp: 2, pv: 2 };
function ordenar(w, m, classe) {
  let l = [...m].map(([p, x]) => ({ p, u: usoDe(w, p), f: [...x.f].reduce((s, y) => s + PESO[y], 0) + Math.min(x.n, 4) / 4, x, r: postoPt.get(p.toLowerCase()) ?? 99999 }));
  // de Portugal, palavrão e gíria só ficam quando não há outra
  for (const fora of [(y) => DE_LA.test(y.p) || y.x.la, (y) => y.x.feio && !y.u, (y) => /ct|cç|pç|[óé][nm]/.test(y.p) && l.some((z) => z !== y && semAcento(z.p) === semAcento(y.p))]) { const b = l.filter((y) => !fora(y)); if (b.length) l = b; }
  const total = l.reduce((s, y) => s + y.u, 0);
  if (total >= 5) { const b = l.filter((y) => y.u / total >= 0.02 || (y.x.f.size >= 2 && y.r < 20000)); if (b.length) l = b; }
  const comuns = l.filter((y) => y.r < 60000 || /[ -]/.test(y.p)); if (comuns.length) l = comuns;
  const v = (y) => (total ? (y.u / total) * 12 : 0) + Math.log2(y.u + 1) * 0.6 + y.f - Math.log10(y.r) - Math.max(0, y.p.split(" ").length - 2) * 1.5 - Math.min(y.x.ordem, 8) * 0.35 - (y.x.feio ? 3 : 0);
  l.sort((a, b) => v(b) - v(a));
  // "bola" e "bolas", "médico" e "médica": uma só; verbo só no infinitivo quando há infinitivo
  if (classe === "verb") { const b = l.filter((y) => /(?:[aeiô]r|r-se)(?: |$)/.test(y.p)); if (b.length) l = b; }
  const vistas = new Set();
  l = l.filter((y) => { const k = semAcento(y.p).replace(/-?se$/, "").replace(/(?:os|as|es|a|o|s)$/, ""); if (vistas.has(k)) return false; vistas.add(k); return true; });
  return { l: l.filter((y, i) => i === 0 || y.u >= 2 || (i < 4 && (y.x.f.size >= 2 || y.x.n >= 2 || y.x.ordem <= 1) && y.r < 30000)).slice(0, 5), total };
}

// quantas vezes a palavra vem com maiúscula no meio da frase: "may" quase nunca é o mês, "turkey" às vezes é o país
const caixa = new Map();
for (const f of frases) for (const m of f[0].matchAll(/(?<=[\p{L}\p{N},;] )[A-Za-z]+/gu)) { const k = m[0].toLowerCase(), a = caixa.get(k) ?? caixa.set(k, [0, 0]).get(k); a[m[0] === k ? 0 : 1]++; }
const eNome = (k) => { const [a, b] = caixa.get(k) ?? [0, 0]; return a + b >= 3 ? b / (a + b) : 0.5; };

// ------------------------------------------------------------ 6. pronúncia que falta, pelo CMUdict (BSD)
const V = { AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", ER: "ɝ", EY: "eɪ", IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u" };
const C = { B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ", K: "k", L: "l", M: "m", N: "n", NG: "ŋ", P: "p", R: "ɹ", S: "s", SH: "ʃ", T: "t", TH: "θ", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ" };
function ipaDe(fones) {
  let out = "", pend = "";
  for (const f of fones) {
    const m = f.match(/^([A-Z]+)([012])?$/);
    if (!m) return null;
    if (V[m[1]]) {
      const v = m[1] === "AH" && m[2] === "0" ? "ə" : m[1] === "ER" && m[2] === "0" ? "ɚ" : V[m[1]], acento = m[2] === "1" ? "ˈ" : m[2] === "2" ? "ˌ" : "", abre = pend.length && acento ? pend.slice(-1) : "";
      out += (acento ? pend.slice(0, pend.length - abre.length) + acento + abre : pend) + v; pend = "";
    } else if (C[m[1]]) pend += C[m[1]];
    else return null;
  }
  return `/${out + pend}/`;
}
const cmu = new Map(), arqCmu = join(raiz, "dados", "acervo", "cmudict", "cmudict.dict");
if (existsSync(arqCmu)) for (const l of readFileSync(arqCmu, "utf8").split("\n")) { const [w, ...f] = l.replace(/#.*$/, "").trim().split(/\s+/); if (w && !w.includes("(") && !cmu.has(w)) cmu.set(w, f); }

// ------------------------------------------------------------ 7. junta e grava
const obj = {};
let deCmu = 0;
for (const k of [...new Set([...dic.keys(), ...cand.keys()])].sort((a, b) => (posto.get(a) ?? 1e9) - (posto.get(b) ?? 1e9))) {
  const v = dic.get(k) ?? { ipa: null, s: [] }, porClasse = cand.get(k) ?? new Map();
  for (const c of porClasse.keys()) if (!v.s.some((s) => s.c === c)) v.s.push({ c, defs: [], so: 1 });
  let s = v.s.map((x) => {
    const m = porClasse.get(x.c), o = m ? ordenar(k, m, x.c) : { l: [], total: 0 }, defs = [...x.defs.filter((d) => !d.feio), ...x.defs.filter((d) => d.feio)].slice(0, 6).map((d) => d.t);
    const trad = o.l.filter((y) => y.x.sentido).map((y) => [y.p, y.x.sentido]);
    return { c: x.c, m: x.m, so: x.so, u: o.total, feio: x.defs.length > 0 && x.defs.every((d) => d.feio), pt: o.l.map((y) => y.p), defs, ...(trad.length ? { trad } : {}) };
  });
  // o nome do lugar não é tradução do substantivo ("turkey: peru")
  const lugares = new Set((s.find((x) => x.c === "name")?.pt ?? []).map((p) => p.toLowerCase()));
  for (const x of s) if (x.c !== "name") { x.pt = x.pt.filter((p) => !lugares.has(p) || p.length < 4 || /^(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/.test(p)); }
  // "café da manhã" é locução em português, mas "breakfast" é substantivo: não vira uma classe a mais
  s = s.filter((x) => !x.so || !s.some((y) => y !== x && !y.so && x.pt.every((p) => y.pt.includes(p))));
  // classe que só um dicionário traz e o uso não confirma não entra quando há outra; nem nome próprio de palavra comum
  if (s.some((x) => !x.so)) s = s.filter((x) => !x.so || x.u >= 3);
  const n = eNome(k);
  if (s.some((x) => x.c !== "name" && (x.pt.length || x.defs.length))) s = s.filter((x) => x.c !== "name" || (n >= 0.3 && x.pt.length));
  if (s.some((x) => x.c !== "name") && n < 0.7) s = [...s.filter((x) => x.c !== "name"), ...s.filter((x) => x.c === "name")]; else s = [...s.filter((x) => x.c === "name"), ...s.filter((x) => x.c !== "name")];
  // quem as frases mais usam vem primeiro ("land": terra antes de pousar), sem trocar por pouca diferença
  s = s.map((x, i) => [x, i]).sort((a, b) => Number(a[0].feio) - Number(b[0].feio) || (a[0].c === "name" || b[0].c === "name" ? a[1] - b[1] : (b[0].u > a[0].u * 1.5 + 2 ? 1 : a[0].u > b[0].u * 1.5 + 2 ? -1 : Number(!a[0].pt.length) - Number(!b[0].pt.length) || a[1] - b[1]))).map(([x]) => x);
  s = s.filter((x) => x.pt.length || x.defs.length).slice(0, 5);
  // com português numa classe, a que não tem é sentido raro ("crocodile", verbo): some
  if (s.some((x) => x.pt.length)) s = s.filter((x) => x.pt.length);
  if (!s.length) continue;
  let ipa = v.ipa;
  if (!ipa && cmu.has(k)) { ipa = ipaDe(cmu.get(k)); if (ipa) deCmu++; }
  obj[k] = { t: k, ipa, s: s.map((x) => ({ c: x.c, pt: x.pt, en: x.defs, ...(x.trad ? { trad: x.trad } : {}) })) };
}
// "debated", adjetivo sem português: quem explica é "debate"
for (const [f, l] of Object.entries(formas)) if (obj[f] && obj[l] && f !== l && !obj[f].s.some((x) => x.pt.length) && obj[l].s.some((x) => x.pt.length)) delete obj[f];
// a forma que também tem verbete ("left", "saw") só fica com o dela quando o uso confirma; palavra gramatical é sempre ela mesma
const fo = {};
for (const [f, l] of Object.entries(formas)) if (vocab.has(f) && obj[l] && f !== l) fo[f] = l;
writeFileSync(join(saida, "frequencia.json"), JSON.stringify(freq.slice(0, 40000)));
writeFileSync(join(saida, "dicionario.json"), JSON.stringify(obj));
writeFileSync(join(saida, "formas.json"), JSON.stringify(fo));
// no pacote vão as frases de quem é nativo e, para a palavra que tem poucas, as dos outros: a lista inteira pesaria
// uma vez e meia a de hoje na memória do celular
const POUCAS = 20, tem = new Map(), vai = new Set();
const conta = (f, i) => { vai.add(i); for (const w of new Set(palavrasEn(f[0]).map((x) => fo[x] ?? x))) tem.set(w, (tem.get(w) ?? 0) + 1); };
frases.forEach((f, i) => { if (f[6] === "1") conta(f, i); });
frases.forEach((f, i) => { if (!vai.has(i) && palavrasEn(f[0]).some((x) => obj[fo[x] ?? x] && (tem.get(fo[x] ?? x) ?? 0) < POUCAS)) conta(f, i); });
writeFileSync(join(saida, "frases.tsv"), [todasAsFrases[0], ...todasAsFrases.slice(1).filter((_, i) => vai.has(i))].join("\n"));
const acha = (w) => [w, fo[w]].map((x) => obj[x]).filter(Boolean);
for (const n of [1000, 5000, 15000, 25000]) {
  const top = freq.slice(0, n), no = top.filter((w) => acha(w).length), pt = no.filter((w) => acha(w).some((v) => v.s.some((s) => s.pt.length)));
  console.log(`das ${n} mais comuns, ${no.length} no dicionário, ${pt.length} com português`);
  if (n <= 5000) console.log("  sem português:", top.filter((w) => !pt.includes(w)).slice(0, 50).join(" "));
}
console.log(`${lidas} verbetes lidos; ${Object.keys(obj).length} palavras, ${Object.values(obj).filter((v) => v.s.some((s) => s.pt.length)).length} com português; ${Object.keys(fo).length} formas; ${deCmu} pronúncias do CMUdict; ${FECHADAS.size} gramaticais; ${vai.size} de ${frases.length} frases`);
