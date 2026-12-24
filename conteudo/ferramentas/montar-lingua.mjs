// Ritfer: monta o pacote de uma língua (ui/public/pacotes/<l>) a partir de conteudo/<l>.
// Formato em docs/pacote-de-lingua.md. Copyright (C) 2026 Alyssom Fernandes
// Licença do script: GNU AGPL-3.0-or-later. O conteúdo leva a licença de cada fonte.
//
// Uso: node conteudo/ferramentas/montar-lingua.mjs LINGUA falas  [--levas PASTA]...
//        escreve conteudo/<l>/audio/lista.jsonl com as falas que ainda não têm áudio (e, com --todas, todas.jsonl)
//      node conteudo/ferramentas/montar-lingua.mjs LINGUA montar [--levas PASTA]... [--parcial] [--saida PASTA]
//        monta o pacote; sem --parcial, para se houver erro no conteúdo ou fala sem áudio
// --levas: pasta com lotes novos (indice.json e audio-NNN.bin de lotes.mjs). O que já está no pacote
// montado antes também serve de fonte: depois de montar, a pasta da leva pode sair.
import { limpaLista } from "./pt.mjs";
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { ler, conferir, contar, completar, palavrasDe, RAIZ, REGUA } from "./conferir.mjs";
import { ANTES, depoisDe } from "../../ui/src/lib/lingua/contexto.ts";
import { leituraDaVoz } from "./leitura-voz.mjs";
import "../../ui/tools/ts-no-node.mjs";
const { paraRomaji } = await import("../../ui/src/lib/lingua/romaji.ts");

const TETO = 2 * 1024 * 1024;
const sha = (b) => createHash("sha256").update(b).digest("hex");
/** a chave de uma fala: muda quando muda a voz, o texto, a velocidade ou a leitura */
export const chave = (f) => sha([f.voz, f.t, f.v ?? 1, f.le ?? ""].join("|")).slice(0, 10);
const VELOCIDADE = { A1: 0.9, A2: 0.95, B1: 1, B2: 1 };
const escolhe = (l, semente) => l[parseInt(sha(semente).slice(0, 8), 16) % l.length];

/** Espaços da tipografia francesa que o escritor digita como espaço comum. */
const tipografia = (lingua, s) => (lingua === "fr" && typeof s === "string" ? s.replace(/ ([?!;])/g, "\u202f$1").replace(/ :/g, "\u00a0:").replace(/« /g, "«\u00a0").replace(/ »/g, "\u00a0»") : s);

/** Aspas de cada língua: o escritor digita “ ”, o leitor vê as de lá. Só no que está escrito na língua (t e f). */
const ASPAS = { fr: ["«\u00a0", "\u00a0»"], de: ["„", "“"], ja: ["「", "」"] };
// em alemão a aspa que fecha (“) é a que abre em português: quem diz qual é qual é o lugar dela, não o sinal
const aspas = (lingua, s) => (!ASPAS[lingua] || typeof s !== "string" ? s : lingua === "de" ? s.replace(/”/g, "“").replace(/(^|[\s(])“(?=\S)/g, "$1„") : s.replace(/[“”]/g, (c) => ASPAS[lingua][c === "“" ? 0 : 1]));

/** O texto como a voz o recebe: espaço comum e uma aspa só por língua. A lista de falas sai antes da troca das aspas e o pacote
 *  sai depois; sem desfazer a troca, a mesma frase teria duas chaves e a citação iria muda. */
export const textoDaVoz = (lingua, s) => {
  const t = s.replace(/[\u00a0\u202f]/g, " ");
  return lingua === "fr" ? t.replace(/« ?/g, "“").replace(/ ?»/g, "”") : lingua === "de" || lingua === "ja" ? aspas(lingua, t) : t;
};

/** Põe a chave do áudio em cada item e devolve a lista de falas, na ordem do uso.
 *  `caixa` junta em lotes o que se baixa junto: mudar um texto só refaz o lote da caixa dele. */
export function falar(d) {
  if (d.lingua !== "ja") return porFalas(d);
  // em japonês a voz lê a nossa leitura, já conferida: corrigir uma leitura muda a chave, e só aquela fala se regrava
  const pedidos = new Map(), nome = (t, corte, mao) => [t, corte ?? "", mao ?? ""].join("\n");
  porFalas(d, (t, corte, mao) => { pedidos.set(nome(t, corte, mao), [t, corte ?? null, mao ?? null]); return "-"; });
  const lidas = analisador([...pedidos.values()], "--voz"), onde = new Map([...pedidos.keys()].map((k, i) => [k, lidas[i]]));
  return porFalas(d, (t, corte, mao) => onde.get(nome(t, corte, mao)));
}
/** pares-fora.json: { palavra: [vozes] } em que a palavra soa como a outra do par (medido pelo sotaque.py). */
export const comPares = (lingua, d) => { const a = join(RAIZ, "conteudo", lingua, "pares-fora.json"); return existsSync(a) ? { ...d, paresFora: JSON.parse(readFileSync(a, "utf8")) } : d; };
const KANA = (t) => t.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** `lida(texto, corte, à mão)`: a leitura para a voz, no japonês */
function porFalas(d, lida) {
  const { lingua, ficha } = d, vozes = ficha.vozes, todas = Object.keys(vozes);
  /** o item da vez: é dele o corte feito à mão */
  let item = null;
  const doGenero = (g) => { const l = todas.filter((v) => vozes[v].genero === g); return l.length ? l : todas; };
  const falas = new Map();
  const poe = (caixa, grupo, voz, t, v, le) => {
    // o reconhecedor e a voz leem o texto com espaço comum; data, hora e palavra de fora a voz lê por extenso
    const comum = textoDaVoz(lingua, t);
    // a letra sozinha ("は") se lê como letra, não como partícula
    le = lida ? (le?.letra ? KANA(comum) : lida(comum, item?.cortes?.[comum] ?? (item?.palavra?.t === comum ? item.palavra.corte : null), le)) : (le ?? leituraDaVoz(lingua, comum, voz.startsWith("pocket:")));
    const f = { voz, t: comum, ...(v && v !== 1 ? { v } : {}), ...(le ? { le } : {}) };
    const k = chave(f);
    const ja = falas.get(k);
    if (ja && ja.t !== f.t) throw new Error(`chave repetida: "${ja.t}" e "${f.t}"`);
    if (!ja) falas.set(k, { k, ...f, g: grupo, caixa });
    return k;
  };
  // `so`: as vozes que servem a este item ("go two blocks" não combina com sotaque britânico)
  const papeis = (x) => {
    const usadas = new Set(), out = {}, todas = x.so ?? Object.keys(vozes), doGenero = (g) => { const l = todas.filter((v) => vozes[v].genero === g); return l.length ? l : todas; };
    for (const [n, g] of Object.entries(x.vozes ?? {})) {
      const c = doGenero(g), livres = c.filter((v) => !usadas.has(v));
      usadas.add((out[n] = escolhe(livres.length ? livres : c, x.id + n)));
    }
    const livres = todas.filter((v) => !usadas.has(v));
    out[""] = escolhe(livres.length ? livres : todas, x.id);
    return out;
  };
  for (const x of d.textos) {
    const p = papeis(x), v = VELOCIDADE[x.nivel];
    for (const par of x.paragrafos) par.f = par.f.map(([t, pt], j) => [t, pt, poe(`textos ${x.nivel} ${x.capacidade}`, "t:" + x.id, p[par.q ?? ""], t, v, par.le?.[j])]);
  }
  for (const x of d.dialogos) { const p = papeis(x), v = VELOCIDADE[x.nivel]; for (const f of x.falas) f.a = poe(`dialogos ${x.nivel}`, "d:" + x.id, p[f.q], f.t, v, f.le); }
  for (const x of d.situacoes) {
    const deles = escolhe(doGenero(x.voz), x.id), minha = escolhe(todas.filter((v) => v !== deles).length ? todas.filter((v) => v !== deles) : todas, x.id + "eu"), v = VELOCIDADE[x.nivel];
    for (const no of Object.values(x.nos)) {
      no.a = poe("situacoes", "s:" + x.id, deles, no.t, v, no.le);
      for (const o of no.opcoes ?? []) if (!o.quase) o.a = poe("situacoes", "s:" + x.id, minha, o.t, v, o.le);
      if (no.livre) no.livre.a = poe("situacoes", "s:" + x.id, minha, no.livre.modelo, v, no.livre.le);
    }
  }
  for (const x of d.contrastes) x.itens.forEach((i, j) => { i.a = poe(`contrastes ${x.nivel}`, "c:" + x.id, escolhe(todas, x.id + j), completar(i.f, i.o[i.c]), VELOCIDADE[x.nivel], i.le); });
  for (const k of ["transformar", "corrigir", "natural"]) for (const x of d.sistema[k]) x[k === "natural" ? "som" : "a"] = poe("sistema", null, escolhe(todas, x.id), k === "natural" ? x[x.c] : x.r[0], VELOCIDADE[x.nivel], x.le);
  for (const x of d.perguntas) { const q = escolhe(todas, x.id), r = todas.filter((v) => v !== q); x.a = poe("perguntas", "p:" + x.id, q, x.t, VELOCIDADE[x.nivel], x.le); x.am = poe("perguntas", "p:" + x.id, escolhe(r.length ? r : todas, x.id + "m"), x.modelo, VELOCIDADE[x.nivel], x.le_modelo); }
  for (const x of d.ditado) x.a = poe(`ditado ${x.nivel}`, null, escolhe(todas, x.id), x.t, VELOCIDADE[x.nivel], x.le);
  for (const p of d.proprios) {
    if (p.motor === "pares") p.vozes = (p.vozes ?? todas).filter((v) => vozes[v]);
    for (const x of p.itens) {
      item = x;
      const v = escolhe(todas, p.ex + x.id), rap = VELOCIDADE[x.nivel];
      if (p.motor === "pares") { x.sons = {}; for (const w of x.pares.flatMap((y) => y.slice(0, 2))) x.sons[w] = (x.vozes ?? p.vozes).filter((z) => vozes[z]).map((z) => (d.paresFora?.[w]?.includes(z) ? null : poe("sons " + p.ex, "o:" + x.id, z, w, 0.9))); continue; }
      const motor = x.motor ?? p.motor;
      const f = motor === "lacunas" ? x.f.replace(/[[\]]/g, "") : motor === "montar" ? x.r[0] : motor === "escrita" ? (x.palavra?.t ?? x.som_t ?? x.sinal) : /___/.test(x.f ?? "") ? completar(x.f, x.o[x.c]) : (x.f ?? x.palavra ?? x.o[x.c]);
      x.a = poe("proprios " + p.ex, null, v, f, rap, x.le);
      // o kana sozinho sai sempre na mesma voz; o kanji traz a frase inteira
      if (motor === "escrita" && x.f) x.af = poe("proprios " + p.ex, null, v, x.f, rap);
      else if (motor === "escrita") x.as = x.mostra ? poe("proprios " + p.ex, null, todas[0], x.mostra, 0.9) : poe("proprios " + p.ex, null, todas[0], x.sinal, 0.9, { letra: true });
      // montar aceita mais de uma ordem: cada resposta tem a sua gravação
      if (motor === "montar" && x.r.length > 1) x.ar = x.r.map((r, i) => (i ? poe("proprios " + p.ex, null, v, r, rap) : x.a));
      if (x.par?.f) x.par.a = poe("proprios " + p.ex, null, v, x.par.f, rap);
      if (motor === "tocar" && x.f && x.palavra && x.palavra !== x.f) x.ap = poe("proprios " + p.ex, null, v, x.palavra, 0.9);
    }
  }
  return [...falas.values()];
}

/** De onde sai o MP3 de cada chave: das levas novas e do pacote que já existe. */
export function fontesDeAudio(levas, pacote) {
  const mapa = new Map(), abertos = new Map();
  const ler = (arq) => abertos.get(arq) ?? abertos.set(arq, readFileSync(arq)).get(arq);
  for (const p of levas) {
    const i = JSON.parse(readFileSync(join(p, "indice.json"), "utf8"));
    // ignorar.json: falas em que a segunda gravação saiu pior que a primeira
    const fora = new Set(existsSync(join(p, "ignorar.json")) ? JSON.parse(readFileSync(join(p, "ignorar.json"), "utf8")) : []);
    for (const [k, [n, ini, tam, ms]] of Object.entries(i)) if (!fora.has(k)) mapa.set(k, { arq: join(p, `audio-${String(n).padStart(3, "0")}.bin`), ini, tam, ms });
  }
  const man = join(pacote, "manifesto.json");
  if (existsSync(man)) {
    const nome = JSON.parse(readFileSync(man, "utf8")).arquivos?.falas;
    if (nome && existsSync(join(pacote, nome))) {
      const i = JSON.parse(gunzipSync(readFileSync(join(pacote, nome))));
      for (const [k, [n, ini, tam, ms]] of Object.entries(i.f)) if (!mapa.has(k)) mapa.set(k, { arq: join(pacote, i.lotes[n]), ini, tam, ms });
    }
  }
  return { tem: (k) => mapa.has(k), ms: (k) => mapa.get(k).ms, mp3: (k) => { const x = mapa.get(k); return ler(x.arq).subarray(x.ini, x.ini + x.tam); } };
}

const CLASSE = { s: "noun", np: "name", v: "verb", interj: "intj", part: "particle", loc: "phrase", contr: "contraction", art: "article", pref: "prefix", suf: "suffix" };
/** O dicionário no formato do app: por cima das fontes, a revisão linha por linha (revisao.txt); por cima de tudo, as correções à mão. */
export function dicionarioDoApp(bruto, correcoes, revisao = {}, ingles = false) {
  const out = {};
  for (const [w, v] of Object.entries(bruto)) {
    const defs = (s) => (s.en ?? []).map((x) => x.en ?? x);
    const sentidos = v.s.map((s) => ({ classe: CLASSE[s.c] ?? s.c, ...(s.g ? { genero: s.g } : {}), pt: s.pt, ...(ingles ? { defs: defs(s), ...(s.trad ? { trad: s.trad } : {}) } : s.pt.length ? {} : { defs: defs(s).slice(0, 2) }) })).filter((s) => s.pt.length || s.defs?.length);
    if (sentidos.length) out[w] = { ...(v.t && v.t !== w ? { t: v.t } : {}), ...(v.d ? { depois: 1 } : {}), ...(v.l ? { leitura: v.l } : {}), ipa: v.ipa ?? null, sentidos };
  }
  for (const [w, linhas] of Object.entries(revisao)) {
    const antes = out[w]?.sentidos ?? (bruto[w]?.s ?? []).map((s) => ({ classe: CLASSE[s.c] ?? s.c, ...(s.g ? { genero: s.g } : {}) }));
    if (!linhas) { delete out[w]; continue; }
    const generos = (c) => [...new Set(antes.filter((s) => s.classe === c && s.genero).map((s) => s.genero))];
    out[w] = { ...(bruto[w]?.t && bruto[w].t !== w ? { t: bruto[w].t } : {}), ...(bruto[w]?.l ? { leitura: bruto[w].l } : {}), ipa: bruto[w]?.ipa ?? null,
      sentidos: linhas.map(([c, pt]) => { const classe = CLASSE[c] ?? c, g = generos(classe), a = ingles && antes.find((s) => s.classe === classe); return { ...(a ? { defs: a.defs, trad: a.trad } : {}), classe, ...(g.length ? { genero: g.length > 1 ? "mf" : g[0] } : {}), pt, certo: 1 }; }) };
  }
  for (const [w, c] of Object.entries(correcoes)) {
    // "so": só estas classes ficam ("te" é o pronome; "nome da letra T" não ajuda quem lê)
    const { so, ...porClasse } = Array.isArray(c) || typeof c === "string" ? { "": [].concat(c) } : c;
    const v = (out[w] ??= { ipa: null, sentidos: [] });
    delete v.depois;
    if (so) v.sentidos = v.sentidos.filter((s) => porClasse[s.classe]);
    for (const [classe, pt] of Object.entries(porClasse).reverse()) {
      const l = [].concat(pt), i = classe ? v.sentidos.findIndex((s) => s.classe === classe) : v.sentidos.findIndex((s) => s.pt.length);
      const s = i >= 0 ? v.sentidos.splice(i, 1)[0] : { classe: classe || "phrase", pt: [] };
      // a correção substitui: a tradução errada não fica como segunda opção
      v.sentidos.unshift({ ...s, pt: l, ...(ingles ? {} : { defs: undefined }), certo: 1 });
    }
  }
  // português de hoje e do Brasil, sem sobra de verbete; o sentido que fica vazio sai
  for (const [w, v] of Object.entries(out)) {
    v.sentidos = v.sentidos.map((s) => ({ ...s, pt: limpaLista(s.pt) })).filter((s) => s.pt.length || s.defs?.length || s.trad);
    if (!v.sentidos.length) delete out[w];
  }
  return out;
}

/** Japonês: a leitura de cada verbete, do JMdict (jmdict.py), e as palavras do nosso conteúdo que não são verbete de
 *  ninguém. 買える e お城 levam a 買う e 城 pelas formas; o nome de gente ou de lugar vira um verbete com as letras latinas. */
/** As palavras do JMdict com a leitura; o kanji solto fica com a leitura do sentido que o dicionário ensina (優 é ゆう, não やさ). */
export function alvoDoJapones() {
  const ler = (...p) => JSON.parse(readFileSync(join(RAIZ, "conteudo", "ja", ...p), "utf8")), mao = ler("leitura-verbete.json");
  return ler("dados", "alvo.json").map((x) => (mao[x.w] ? { ...x, le: mao[x.w] } : x));
}
export function completarJapones(dic, formas, alvo, nossas) {
  const kanji = /[一-鿿々]/, vale = (w) => dic[w]?.sentidos.some((s) => s.pt.length);
  for (const x of alvo) if (dic[x.w] && kanji.test(x.w)) dic[x.w].leitura = x.le;
  // Ōno e Yūta se escrevem Ono e Yuta por aqui; em Inoue o "ou" é de duas palavras (い の う え)
  const nome = (le) => { const r = paraRomaji(le).replace(/ou(?!e)/g, "o").replace(/uu/g, "u").replace(/oo/g, "o").replace(/'/g, ""); return r[0].toUpperCase() + r.slice(1); };
  for (const [w, [le]] of Object.entries(nossas.nomes)) {
    if (vale(w)) continue;
    const nu = w.replace(/(さんさん|さん|ちゃん|くん|君|様|氏)$/, ""), dele = dic[nu]?.sentidos.find((s) => s.classe === "name" && s.pt.length);
    if (!dele && !kanji.test(nu) && !/^[ぁ-ゖー]+$/.test(nu)) continue;
    dic[w] = { ...(kanji.test(w) ? { leitura: le + w.slice(nu.length).replace("君", "くん").replace("様", "さま").replace("氏", "し") } : {}), ipa: null, sentidos: [{ classe: "name", pt: dele ? dele.pt : [nome(le)] }] };
  }
  for (const [w, b] of Object.entries(nossas.formas)) if (!vale(w) && vale(b)) { delete dic[w]; formas[w] = b; }
}

/** Cortes e leituras do japonês (leituras.py): furigana para a tela e, com "--voz", a leitura para a voz. */
function analisador(textos, ...modo) {
  const py = join(RAIZ, ".ferramentas", "kokoro", "Scripts", "python.exe");
  const r = spawnSync(existsSync(py) ? py : "python3", ["-I", join(RAIZ, "conteudo", "ferramentas", "leituras.py"), ...modo], { input: JSON.stringify(textos), encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  if (r.status !== 0) throw new Error("leituras.py: " + (r.stderr || r.error?.message));
  return JSON.parse(r.stdout);
}

const FUNCAO = new Set(["det", "article", "prep", "conj", "pron", "num", "intj"]);
const raizPt = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(" ")[0].replace(/(?<=..)(?:[aeo]?s|[aeo])$/, "");
const INFINITIVO = { es: /[aeií]r(se)?$/, fr: /(er|ir|re)$/, de: /n$/, en: /./ };
/** De forma para verbete, como o app usa. Plural, feminino e tempo de verbo voltam à palavra de origem, mesmo com
 *  verbete próprio. Palavra de função e a que tem outro sentido valem por si. A que é nome e também forma de verbo
 *  ("talla", "building") guarda as duas leituras, a mais comum nas frases primeiro (ui/src/lib/lingua/contexto.ts). */
export function formasDoApp(lingua, formas, dic, tsv, posto = new Map()) {
  const classes = (v) => new Set((v?.sentidos ?? []).filter((x) => x.pt.length).map((x) => x.classe)), out = {}, duvida = new Map();
  // forma de dicionário ("votaba" vem de "votar") não volta a outra palavra; estas do inglês são mais o passado do que o verbo raro
  const ehBase = new Set(Object.entries(formas).flatMap(([w, b]) => [b].flat().filter((x) => x !== w)));
  for (const w of ["found", "saw", "felt", "fell", "lay", "bore", "wound", "ground"]) if (lingua === "en") ehBase.delete(w);
  const raizes = (v) => v.sentidos.flatMap((x) => x.pt.map(raizPt));
  for (const [w, b] of Object.entries(formas)) {
    const bases = [b].flat().filter((x) => x !== w).sort((x, y) => (posto.get(x) ?? 1e9) - (posto.get(y) ?? 1e9)), boas = bases.filter((x) => classes(dic[x]).size), eu = dic[w], minhas = classes(eu);
    const guarda = (r) => { if (r.length) out[w] = r.length > 1 ? [...new Set(r)] : r[0]; };
    if (!minhas.size || eu.depois) { guarda(boas.length ? boas : bases); continue; }
    const minhaRaiz = new Set(raizes(eu)), verbos = boas.filter((x) => classes(dic[x]).has("verb"));
    const iguais = boas.filter((x) => raizes(dic[x]).some((r) => minhaRaiz.has(r)) && [...minhas].some((c) => c !== "verb" && classes(dic[x]).has(c)));
    const funcao = [...minhas].some((c) => FUNCAO.has(c)), nome = ["noun", "adj", "adv", "name"].some((c) => minhas.has(c));
    if (iguais.length && (!funcao || (posto.get(iguais[0]) ?? 1e9) < (posto.get(w) ?? 1e9))) guarda(iguais);
    else if (funcao || !verbos.length || (minhas.has("verb") && ehBase.has(w))) continue;
    else if (!nome) guarda([...verbos, w]);
    else { out[w] = [w, ...verbos]; duvida.set(w, [0, 0]); }
  }
  if (ANTES[lingua]) {
    for (const linha of tsv.split("\n")) {
      const ws = linha.slice(0, linha.indexOf("\t")).toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{M}]+(?:'[\p{L}]+)*'?/gu) ?? [];
      for (let k = 1; k < ws.length; k++) { const c = duvida.get(ws[k]), q = c && depoisDe(lingua, ws[k], ws[k - 1]); if (q) c[q === "nome" ? 0 : 1]++; }
    }
    for (const [w, [n, v]] of duvida) if (v > n) out[w] = [...out[w].slice(1), w];
  }
  // a forma de dois verbos ("creo": crear ou creer) fica com o que as traduções das frases mostram, quando a folga é clara
  const chao = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(), inicios = new Map();
  const inicio = (b) => inicios.get(b) ?? inicios.set(b, [...new Set(dic[b].sentidos.flatMap((x) => x.pt.map((p) => { const w = chao(p).split(" ")[0]; return w.length > 5 ? w.slice(0, Math.min(5, w.length - 2)) : w.replace(/[aeio]r$/, "").slice(0, 4); })))].filter((r) => r.length > 1)).get(b);
  const varias = new Map(Object.entries(out).filter(([, b]) => Array.isArray(b)).map(([w, b]) => [w, b.filter((x) => x !== w && classes(dic[x]).size)]).filter(([, b]) => b.length > 1 && inicio(b[0]).length).map(([w, bases]) => [w, { bases, n: bases.map(() => 0) }]));
  for (const linha of varias.size ? tsv.split("\n") : []) {
    const [t, pt] = linha.split("\t"), doido = pt && [...new Set(t.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [])].filter((w) => varias.has(w));
    if (!doido?.length) continue;
    const ps = chao(pt).match(/\p{L}+/gu) ?? [];
    for (const w of doido) { const x = varias.get(w), bate = x.bases.map((b) => inicio(b).some((r) => ps.some((p) => p.startsWith(r)))); if (bate.filter(Boolean).length === 1) x.n[bate.indexOf(true)]++; }
  }
  for (const [w, { bases, n }] of varias) {
    const m = n.indexOf(Math.max(...n));
    if (m && n[m] >= 5 && n[m] >= 5 * n[0] && classes(dic[bases[m]]).has("verb") && INFINITIVO[lingua]?.test(bases[m])) { const eu = out[w][0] === w; out[w] = [...(eu ? [w] : []), bases[m], ...out[w].filter((x) => x !== bases[m] && !(eu && x === w))]; }
  }
  return out;
}

/** Título, saudação e assinatura não têm ponto no fim: cada um fica na sua linha, sem grudar na frase seguinte. */
const semPonto = (t) => !/[.!?…:;。！？‽」』]$/u.test(t.replace(/[\s"'”’“‘»«)\]）]+$/u, ""));
const emLinhas = (ps) => ps.flatMap(({ le: _, ...p }) => (p.q ? [p] : p.f.reduce((l, f, i) => { if (!i || semPonto(p.f[i - 1][0])) l.push([]); l.at(-1).push(f); return l; }, []).map((f) => ({ ...p, f }))));

/** Os textos e a prática como vão no pacote: com a aspa da língua, a contagem de palavras e sem as anotações do escritor. */
export function conteudoDoPacote(lingua, d) {
  // tipografia antes das chaves: o texto da tela é o do pacote
  const passa = (v, k) => (Array.isArray(v) ? v.map((x) => passa(x, k)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([c, x]) => [c, c.startsWith("_") || c === "pt" ? x : passa(x, c)])) : tipografia(lingua, k === "t" || k === "f" ? aspas(lingua, v) : v));
  if (ASPAS[lingua]) for (const k of ["textos", "dialogos", "situacoes", "contrastes", "sistema", "perguntas", "ditado", "proprios"]) d[k] = passa(d[k]);
  // as falas põem a chave do áudio em cada item: antes da cópia, senão o item vai mudo para o pacote
  const PARTES = ["textos", "livres", "dialogos", "situacoes", "contrastes", "sistema", "perguntas", "ditado", "capacidades", "proprios"], escrito = structuredClone(Object.fromEntries(PARTES.map((k) => [k, d[k]])));
  const falas = falar(d);
  // nada do que se escreveu pode sair trocado: a chave da voz já apagou a frase "a" de "Qual soa mais natural?"
  const confere = (antes, depois, onde) => {
    if (typeof antes === "string") { if (antes !== depois) throw new Error(`${lingua} ${onde}: "${antes}" virou "${depois}"`); }
    else if (antes && typeof antes === "object") for (const [k, v] of Object.entries(antes)) if (k !== "vozes") confere(v, depois?.[k], `${onde}.${v?.id ?? k}`);
  };
  confere(escrito, d, "");
  const limpo = (x) => Object.fromEntries(Object.entries(x).filter(([k, v]) => !k.startsWith("_") && !["nomes_", "le", "lugar"].includes(k) && v !== undefined));
  const quantas = (x) => palavrasDe(lingua, x.paragrafos.flatMap((p) => p.f.map((f) => f[0])).join(lingua === "ja" ? "" : " ")).length;
  return {
    falas,
    textos: d.textos.map((x) => { const t = limpo(x); delete t.nomes; delete t.vozes; t.paragrafos = emLinhas(t.paragrafos); return { ...t, tema: t.tema.replaceAll("-", " "), n: quantas(x) }; }),
    livres: (d.livres ?? []).map((x) => { const t = limpo(x); delete t.nomes; t.paragrafos = emLinhas(t.paragrafos); return { palavras: [], perguntas: [], ...t, n: quantas(x) }; }),
    pratica: {
      contrastes: d.contrastes.map(limpo), dialogos: d.dialogos.map(limpo), situacoes: d.situacoes.map(limpo),
      sistema: Object.fromEntries(Object.entries(d.sistema).map(([k, l]) => [k, l.map(limpo)])),
      perguntas: d.perguntas.map(limpo), ditado: d.ditado.map(limpo), capacidades: d.capacidades.map(limpo), proprios: d.proprios.map(limpo),
    },
  };
}

export function montar(lingua, { levas = [], parcial = false, saida } = {}) {
  const d = comPares(lingua, ler(lingua));
  const pacote = saida ?? join(RAIZ, "ui", "public", "pacotes", lingua);
  const { erros } = conferir(d);
  if (erros.length && !parcial) throw new Error(`${erros.length} erros no conteúdo; rode conferir.mjs ${lingua}`);
  if (!d.ficha) throw new Error(`falta conteudo/${lingua}/lingua.json`);
  const pronto = conteudoDoPacote(lingua, d), { falas } = pronto;
  const fonte = fontesDeAudio(levas, pacote);
  const semAudio = falas.filter((f) => !fonte.tem(f.k));
  if (semAudio.length && !parcial) throw new Error(`${semAudio.length} falas sem áudio (ex.: "${semAudio[0].t}"); rode "falas", gere e monte com --levas`);

  mkdirSync(pacote, { recursive: true });
  const antes = new Set(readdirSync(pacote));
  const feitos = [], arquivos = {}, partes = { base: [], frases: [], audio: [] };
  const grava = (parte, nome, bruto, comprime = true) => {
    const b = comprime ? gzipSync(bruto, { level: 9 }) : bruto;
    const h = sha(b).slice(0, 12), arq = `${nome}-${h}.bin`;
    writeFileSync(join(pacote, arq), b); feitos.push(arq);
    partes[parte].push([arq, b.length, bruto.length, h]);
    if (comprime) arquivos[nome] = arq;
    return arq;
  };
  const json = (v) => Buffer.from(JSON.stringify(v));

  // ------------------------------------------------------------ lotes de áudio, por caixa
  const caixas = new Map();
  for (const f of falas) if (fonte.tem(f.k)) (caixas.get(f.caixa) ?? caixas.set(f.caixa, []).get(f.caixa)).push(f);
  const indice = { lotes: [], f: {} };
  let ms = 0;
  for (const [, l] of caixas) {
    let lote = [], tam = 0;
    const fecha = () => {
      if (!lote.length) return;
      const n = indice.lotes.push(grava("audio", "audio", Buffer.concat(lote.map((x) => x.b)), false)) - 1;
      for (const x of lote) indice.f[x.k][0] = n;
      lote = []; tam = 0;
    };
    // um texto ou diálogo não se parte entre dois lotes
    const grupos = [];
    for (const f of l) (f.g && grupos.at(-1)?.g === f.g ? grupos.at(-1) : grupos[grupos.push({ g: f.g, l: [] }) - 1]).l.push(f);
    for (const g of grupos) {
      const bs = g.l.map((f) => ({ k: f.k, b: fonte.mp3(f.k) })), soma = bs.reduce((s, x) => s + x.b.length, 0);
      if (tam && tam + soma > TETO) fecha();
      for (const x of bs) { const dur = fonte.ms(x.k); indice.f[x.k] = [0, tam, x.b.length, dur]; ms += dur; lote.push(x); tam += x.b.length; }
    }
    fecha();
  }

  // ------------------------------------------------------------ conteúdo
  const total = contar(d);
  const { livres } = pronto;
  grava("base", "textos", json(pronto.textos));
  if (livres.length) grava("base", "livres", json(livres));
  grava("base", "pratica", json(pronto.pratica));
  const dados = join(d.base, "dados");
  let palavrasDic = 0, nFrases = 0;
  if (existsSync(join(dados, "dicionario.json"))) {
    const dic = dicionarioDoApp(JSON.parse(readFileSync(join(dados, "dicionario.json"), "utf8")), d.correcoes, d.revisao, lingua === "en");
    const formas = formasDoApp(lingua, JSON.parse(readFileSync(join(dados, "formas.json"), "utf8")), dic, readFileSync(join(dados, "frases.tsv"), "utf8"), new Map(JSON.parse(readFileSync(join(dados, "frequencia.json"), "utf8")).map((w, i) => [w, i])));
    if (lingua === "ja") completarJapones(dic, formas, alvoDoJapones(), JSON.parse(readFileSync(join(dados, "nossas.json"), "utf8")));
    palavrasDic = Object.values(dic).filter((v) => v.sentidos.some((s) => s.pt.length)).length;
    grava("base", "dicionario", json(dic));
    grava("base", "frequencia", json(JSON.parse(readFileSync(join(dados, "frequencia.json"), "utf8")).slice(0, 25000)));
    const tsv = readFileSync(join(dados, "frases.tsv"));
    grava("base", "formas", json(formas));
    nFrases = tsv.toString("utf8").split("\n").length - 1;
    grava("frases", "frases", tsv);
  } else if (!parcial) throw new Error(`faltam os dados: rode lingua.mjs ${lingua} frases dicionario`);
  if (lingua === "ja") {
    const ts = new Set();
    const cata = (v, k) => { if (typeof v === "string") { if (!["pt", "titulo_pt", "e", "regra", "papel", "pede", "dica", "como", "consigo", "id", "corte", "k", "le", "som", "leituras", "confunde", "tracos", "tempos", "grupo", "sinal", "mostra", "a", "as", "af"].includes(k) && /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(v)) ts.add(v.replace(/[[\]]/g, "")); } else if (v && typeof v === "object") for (const [q, x] of Object.entries(v)) if (!q.startsWith("_")) cata(x, Array.isArray(v) ? k : q); };
    // o verso do cartão mostra a frase completa, que não está escrita em lugar nenhum
    const completa = (v) => { if (v && typeof v === "object") { if (typeof v.f === "string" && v.f.includes("___") && v.o?.[v.c] !== undefined) ts.add(completar(v.f, v.o[v.c])); for (const x of Object.values(v)) completa(x); } };
    for (const k of ["textos", "dialogos", "situacoes", "contrastes", "sistema", "perguntas", "ditado", "proprios"]) { cata(d[k], k); completa(d[k]); }
    // e as frases de exemplo, que chegam sem corte nenhum
    for (const l of readFileSync(join(dados, "frases.tsv"), "utf8").split("\n")) if (l) ts.add(l.split("\t")[0]);
    const cortes = analisador([...ts]);
    // um par de sons é uma palavra só, em kana: o analisador partia さっか em さっ|か
    for (const p of d.proprios.filter((x) => x.motor === "pares")) for (const w of p.itens.flatMap((x) => x.pares.flatMap((y) => y.slice(0, 2)))) if (/^[ぁ-ゖァ-ヶー]+$/.test(w)) cortes[w] = w;
    grava("base", "leituras", json(cortes));
  }
  if (falas.length) grava("base", "falas", json(indice));

  const manifesto = {
    formato: 1, lingua, nome: d.ficha.nome, propria: d.ficha.propria, regiao: d.ficha.regiao, escrita: d.ficha.escrita ?? "latina", vozSistema: d.ficha.vozSistema,
    versao: sha(feitos.join("\n")).slice(0, 12), niveis: ["A1", "A2", "B1", "B2"],
    contagens: { ...total, livres: livres.length, palavras: palavrasDic, frases: nFrases, minutosDeAudio: Math.round(ms / 60000) },
    exercicios: d.proprios.map((p) => ({ ex: p.ex, titulo: p.titulo, motor: p.motor, frente: p.frente, como: p.como, ...(p.exemplo ? { exemplo: p.exemplo } : {}) })),
    vozes: d.ficha.vozes, arquivos, partes, fontes: d.ficha.fontes, ...(parcial ? { parcial: 1 } : {}),
  };
  writeFileSync(join(pacote, "manifesto.json"), JSON.stringify(manifesto));
  writeFileSync(join(pacote, "LEIA-ME.md"), `# Pacote de ${d.ficha.nome.toLowerCase()} (Ritfer)\n\nGerado por \`conteudo/ferramentas/montar-lingua.mjs\`. Não editar à mão.\n\n| Fonte | O que vem dela | Licença |\n|---|---|---|\n${(d.ficha.fontes ?? []).map((f) => `| [${f.nome}](${f.url})${f.versao ? `, ${f.versao}` : ""} | ${f.usa} | ${f.licenca} |`).join("\n")}\n`);
  for (const f of antes) if (/-[0-9a-f]{12}\.bin$/.test(f) && !feitos.includes(f)) rmSync(join(pacote, f));
  if (!parcial && !saida) listar();
  return { manifesto, falas: falas.length, semAudio: semAudio.length, erros: erros.length, pacote };
}

/** pacotes/linguas.json: as línguas que o app oferece. Só entra a que tem pacote montado sem --parcial. */
export function listar(pasta = join(RAIZ, "ui", "public", "pacotes")) {
  const linguas = ["en", "es", "fr", "de", "ja"].flatMap((l) => {
    const arq = join(pasta, l, "manifesto.json");
    if (!existsSync(arq)) return [];
    const m = JSON.parse(readFileSync(arq, "utf8"));
    if (m.parcial) return [];
    const bytes = Object.fromEntries(Object.entries(m.partes).map(([p, x]) => [p, x.reduce((s, y) => s + y[1], 0)]));
    return [{ lingua: l, nome: m.nome, propria: m.propria, regiao: m.regiao, versao: m.versao, bytes, contagens: m.contagens }];
  });
  writeFileSync(join(pasta, "linguas.json"), JSON.stringify(linguas));
  return linguas;
}

const [lingua, que, ...resto] = process.argv.slice(2);
if (process.argv[1]?.replace(/\\/g, "/").endsWith("montar-lingua.mjs")) {
  const op = (n) => resto.flatMap((x, i) => (x === n ? [resto[i + 1]] : []));
  const levas = op("--levas").map((p) => resolve(p));
  const mb = (n) => (n / 1048576).toFixed(2).replace(".", ",") + " MB";
  if (que === "falas") {
    const d = comPares(lingua, ler(lingua)), falas = falar(d), fonte = fontesDeAudio(levas, join(RAIZ, "ui", "public", "pacotes", lingua));
    const novas = falas.filter((f) => !fonte.tem(f.k));
    mkdirSync(join(d.base, "audio"), { recursive: true });
    writeFileSync(join(d.base, "audio", "lista.jsonl"), novas.map(({ caixa, ...f }) => JSON.stringify(f)).join("\n") + "\n");
    if (resto.includes("--todas")) writeFileSync(join(d.base, "audio", "todas.jsonl"), falas.map(({ caixa, ...f }) => JSON.stringify(f)).join("\n") + "\n");
    const porVoz = {}; for (const f of novas) porVoz[f.voz] = (porVoz[f.voz] ?? 0) + 1;
    console.log(`${falas.length} falas; ${novas.length} sem áudio na lista conteudo/${lingua}/audio/lista.jsonl`, JSON.stringify(porVoz));
  } else if (que === "montar") {
    const r = montar(lingua, { levas, parcial: resto.includes("--parcial"), saida: op("--saida")[0] && resolve(op("--saida")[0]) });
    for (const [p, l] of Object.entries(r.manifesto.partes)) console.log(`${p}: ${l.length} arquivos, ${mb(l.reduce((s, x) => s + x[1], 0))} a baixar${p === "audio" ? "" : " (" + l.map((x) => `${x[0].replace(/-[0-9a-f]{12}\.bin$/, "")} ${mb(x[1])}`).join(", ") + ")"}`);
    console.log("versão", r.manifesto.versao, JSON.stringify(r.manifesto.contagens), `${r.falas} falas, ${r.semAudio} sem áudio, ${r.erros} erros;`, `régua cheia: ${Object.entries(REGUA).every(([k, n]) => r.manifesto.contagens[k] >= n) ? "sim" : "não"}`);
  } else { console.error("uso: node conteudo/ferramentas/montar-lingua.mjs es|fr|de|ja falas|montar [--levas PASTA] [--parcial] [--saida PASTA]"); process.exitCode = 2; }
}
