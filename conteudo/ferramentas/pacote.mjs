// Ritfer: monta o pacote de dados do inglês que o app carrega (ui/public/pacotes/en).
// Copyright (C) 2026 Alyssom Fernandes
// Licença do script: GNU AGPL-3.0-or-later. Cada arquivo gerado leva a licença dos dados.
//
// Uso: node conteudo/ferramentas/pacote.mjs PASTA_DO_ACERVO [etapa...]
//   etapas: frequencia frases textos dicionario (sem etapa: todas menos dicionario)
//
// Entradas (dados/acervo, baixado à parte): tatoeba/por.txt, catalogo.json e, para o
// dicionário, o Kaikki em inglês lido em fluxo (534 MB comprimidos, nada fica no disco)
// e filtrado às palavras da lista de frequência.
//
// Saídas em ui/public/pacotes/en:
//   frequencia.json  palavras em ordem de frequência (contagem própria: Tatoeba + acervo)
//   frases.tsv       pares inglês–português do Tatoeba (CC BY 2.0 FR), com autor e id
//   textos.json      biblioteca de leitura (CC0 próprio, CC BY, domínio público)
//   dicionario.json  pronúncia americana, sentidos e traduções do Wiktionary (CC BY-SA 4.0)
//   formas.json      forma flexionada -> lema (do Wiktionary)
//   LEIA-ME.md       licenças e créditos de cada arquivo

import { readFileSync, writeFileSync, mkdirSync, existsSync, createWriteStream } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { corrigirFormas } from "./formas.mjs";

const acervo = process.argv[2];
const etapas = new Set(process.argv.slice(3).length ? process.argv.slice(3) : ["frequencia", "frases", "textos"]);
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const saida = join(raiz, "ui", "public", "pacotes", "en");
mkdirSync(saida, { recursive: true });

const palavrasDe = (t) => t.toLowerCase().replace(/[’']/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
const pares = readFileSync(join(acervo, "tatoeba", "por.txt"), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const catalogo = existsSync(join(acervo, "catalogo.json")) ? JSON.parse(readFileSync(join(acervo, "catalogo.json"), "utf8")) : { itens: [] };

// ---------------------------------------------------------------- frequência
if (etapas.has("frequencia")) {
  const conta = new Map();
  const somar = (t) => { for (const w of palavrasDe(t)) if (!w.includes("'")) conta.set(w, (conta.get(w) ?? 0) + 1); };
  const vistas = new Set();
  for (const [en] of pares) if (!vistas.has(en)) { vistas.add(en); somar(en); }
  for (const i of catalogo.itens) somar(i.texto_en);
  const lista = [...conta.entries()].filter(([w]) => w.length > 1 || ["a", "i"].includes(w)).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  writeFileSync(join(saida, "frequencia.json"), JSON.stringify(lista.slice(0, 40000)));
  console.log("frequência:", Math.min(lista.length, 40000), "palavras");
}

// ---------------------------------------------------------------- frases
if (etapas.has("frases")) {
  // uma tradução por frase em inglês (a primeira), frases de 2 a 20 palavras, sem repetir
  const out = ["en\tpt\ten_id\ten_autor\tpt_id\tpt_autor"];
  const vistas = new Set();
  for (const [en, pt, cred] of pares) {
    if (!cred || vistas.has(en)) continue;
    const n = palavrasDe(en).length;
    if (n < 2 || n > 20) continue;
    const m = cred.match(/#(\d+) \(([^)]*)\) & #(\d+) \(([^)]*)\)/);
    if (!m) continue;
    vistas.add(en);
    out.push([en, pt, m[1], m[2], m[3], m[4]].map((c) => c.replace(/\t/g, " ")).join("\t"));
  }
  writeFileSync(join(saida, "frases.tsv"), out.join("\n"));
  console.log("frases:", out.length - 1);
}

// ---------------------------------------------------------------- textos
if (etapas.has("textos")) {
  // a VOA entra só sem citação de agência (AP, Reuters, AFP) até a conferência dessas
  const itens = catalogo.itens.filter((i) => !i.menciona_agencia && i.nivel !== "?" && i.num_palavras >= 40).map((i) => ({
    id: i.id, fonte: i.fonte, licenca: i.licenca, creditos: i.creditos, url: i.url ?? null, titulo: i.titulo,
    nivel: i.nivel_declarado ?? i.nivel, nivel_estimado: i.nivel, tema: i.tema ?? i.secao ?? null, situacao: i.situacao ?? null,
    texto_en: i.texto_en, texto_pt: i.texto_pt ?? null, palavras_chave: i.palavras_chave ?? [], audio_mp3: i.audio_mp3 ?? null,
    num_palavras: i.num_palavras,
  }));
  writeFileSync(join(saida, "textos.json"), JSON.stringify(itens));
  const conta = {};
  for (const i of itens) conta[i.fonte] = (conta[i.fonte] ?? 0) + 1;
  console.log("textos:", itens.length, conta);
}

// ---------------------------------------------------------------- dicionário
if (etapas.has("dicionario")) {
  const freq = JSON.parse(readFileSync(join(saida, "frequencia.json"), "utf8"));
  const alvo = new Set(freq.slice(0, 40000));
  const POS = new Set(["noun", "verb", "adj", "adv", "prep", "conj", "pron", "det", "intj", "phrase", "num", "particle"]);
  const dic = {};
  const formas = {};
  const url = "https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl";
  const r = await fetch(url, { headers: { "Accept-Encoding": "gzip", "User-Agent": "Mozilla/5.0 (compatible; estudo-pessoal)" } });
  if (!r.ok) throw new Error(`Kaikki: ${r.status}`);
  // o fetch do Node já descomprime quando o servidor manda gzip
  const linhas = createInterface({ input: Readable.fromWeb(r.body), crlfDelay: Infinity });
  let lidas = 0;
  for await (const linha of linhas) {
    if (++lidas % 200000 === 0) console.log("entradas lidas:", lidas, "palavras:", Object.keys(dic).length);
    const pal = (linha.match(/^\{"pos": "([^"]+)"/) ?? [])[1];
    const w = (linha.match(/"word": "([^"]+)", "lang/) ?? linha.match(/"word": "([^"]+)"/) ?? [])[1];
    if (!w || !alvo.has(w.toLowerCase()) || (pal && !POS.has(pal))) continue;
    let e;
    try { e = JSON.parse(linha); } catch { continue; }
    if (e.lang_code !== "en") continue;
    const palavra = e.word.toLowerCase();
    const sentidos = (e.senses ?? []);
    // forma flexionada: "built" -> build (guardada em formas.json)
    const deForma = sentidos.map((s) => s.form_of?.[0]?.word).find(Boolean);
    if (deForma && sentidos.every((s) => s.form_of || (s.tags ?? []).includes("form-of"))) {
      if (deForma.toLowerCase() !== palavra) formas[palavra] ??= deForma.toLowerCase();
      continue;
    }
    const defs = sentidos.filter((s) => s.glosses?.length && !(s.tags ?? []).some((t) => ["obsolete", "archaic", "rare", "dated"].includes(t)))
      .map((s) => s.glosses.at(-1)).filter((g) => g.length < 160).slice(0, 6);
    if (!defs.length) continue;
    const ipas = (e.sounds ?? []).filter((s) => s.ipa);
    const ipaUS = ipas.find((s) => (s.tags ?? []).some((t) => /US|General-American/.test(t))) ?? ipas[0];
    const tradsPt = (e.translations ?? []).filter((t) => (t.lang_code === "pt" || t.lang === "Portuguese") && t.word);
    const pt = [...new Set(tradsPt.map((t) => t.word))].slice(0, 6);
    // cada tradução diz a que sentido inglês pertence ("trem" -> "line of connected cars"):
    // a fábrica usa isso para escolher a definição do sentido que a frase traduzida mostra
    const trad = tradsPt.filter((t) => t.sense).slice(0, 12).map((t) => [t.word, t.sense.replace(/^\([^)]*\)\s*/, "").slice(0, 140)]);
    const ent = dic[palavra] ??= { ipa: ipaUS?.ipa ?? null, sentidos: [] };
    if (!ent.ipa && ipaUS) ent.ipa = ipaUS.ipa;
    ent.sentidos.push({ classe: e.pos, defs, pt, ...(trad.length ? { trad } : {}) });
    for (const f of e.forms ?? []) {
      const fw = f.form?.toLowerCase();
      if (fw && fw !== palavra && /^[a-z'-]+$/.test(fw) && !(f.tags ?? []).some((t) => ["alternative", "obsolete", "archaic"].includes(t))) formas[fw] ??= palavra;
    }
  }
  writeFileSync(join(saida, "dicionario.json"), JSON.stringify(dic));
  // o primeiro "form of" do Kaikki nem sempre é o certo ("is" -> a letra "i"): ver formas.mjs
  const corrigidas = corrigirFormas(formas, dic, freq).formas;
  writeFileSync(join(saida, "formas.json"), JSON.stringify(corrigidas));
  console.log("dicionário:", Object.keys(dic).length, "palavras;", Object.keys(corrigidas).length, "formas");
}

// ---------------------------------------------------------------- complemento
// Significados em português do Wiktionary em português (palavras inglesas com a definição
// escrita em português; dados/acervo/wiktionary-pt-ingles.jsonl, extraído do pt-extract
// do Kaikki) e a pronúncia americana do CMUdict (BSD) onde o Wiktionary não tinha IPA.
if (etapas.has("complemento")) {
  const arqDic = join(saida, "dicionario.json");
  const dic = JSON.parse(readFileSync(arqDic, "utf8"));
  const CLASSE = { noun: "noun", verb: "verb", adj: "adj", adv: "adv", prep: "prep", conj: "conj", pron: "pron", intj: "intj", phrase: "phrase" };
  let comPt = 0;
  for (const linha of readFileSync(join(acervo, "wiktionary-pt-ingles.jsonl"), "utf8").split("\n")) {
    if (!linha) continue;
    let e;
    try { e = JSON.parse(linha); } catch { continue; }
    const ent = dic[e.word.toLowerCase()];
    if (!ent) continue;
    const glosas = (e.senses ?? []).flatMap((s) => s.glosses ?? []).map((g) => g.replace(/\.$/, "").trim())
      .filter((g) => g && g.length <= 70 && g.toLowerCase() !== e.word.toLowerCase()).slice(0, 5);
    if (!glosas.length) continue;
    const sentido = ent.sentidos.find((s) => s.classe === CLASSE[e.pos]) ?? ent.sentidos[0];
    sentido.pt = [...new Set([...glosas, ...sentido.pt])].slice(0, 6);
    comPt++;
  }
  // ARPAbet -> IPA (inglês americano), com o acento tônico antes da sílaba
  const V = { AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", ER: "ɝ", EY: "eɪ", IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u" };
  const C = { B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ", K: "k", L: "l", M: "m", N: "n", NG: "ŋ", P: "p", R: "ɹ", S: "s", SH: "ʃ", T: "t", TH: "θ", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ" };
  const ipaDe = (fones) => {
    let out = "", pend = "";
    for (const f of fones) {
      const m = f.match(/^([A-Z]+)([012])?$/);
      if (!m) return null;
      if (V[m[1]]) {
        const v = m[1] === "AH" && m[2] === "0" ? "ə" : m[1] === "ER" && m[2] === "0" ? "ɚ" : V[m[1]];
        // a consoante que abre a sílaba vai depois da marca de acento
        const acento = m[2] === "1" ? "ˈ" : m[2] === "2" ? "ˌ" : "";
        const abre = pend.length && acento ? pend.slice(-1) : "";
        out += (acento ? pend.slice(0, pend.length - abre.length) + acento + abre : pend) + v;
        pend = "";
      } else if (C[m[1]]) pend += C[m[1]];
      else return null;
    }
    return `/${out + pend}/`;
  };
  const cmu = new Map();
  for (const l of readFileSync(join(acervo, "cmudict", "cmudict.dict"), "utf8").split("\n")) {
    const [w, ...f] = l.replace(/#.*$/, "").trim().split(/\s+/);
    if (w && !w.includes("(") && !cmu.has(w)) cmu.set(w, f);
  }
  let comIpa = 0;
  for (const [w, ent] of Object.entries(dic)) {
    if (ent.ipa || !cmu.has(w)) continue;
    const ipa = ipaDe(cmu.get(w));
    if (ipa) { ent.ipa = ipa; ent.ipa_fonte = "CMUdict"; comIpa++; }
  }
  writeFileSync(arqDic, JSON.stringify(dic));
  const vals = Object.values(dic);
  console.log("complemento: português em", comPt, "entradas; IPA do CMUdict em", comIpa,
    "| sem IPA:", vals.filter((e) => !e.ipa).length, "| sem português:", vals.filter((e) => e.sentidos.every((s) => !s.pt.length)).length, "de", vals.length);
}

writeFileSync(join(saida, "LEIA-ME.md"), `# Pacote de dados do inglês (Ritfer)

Gerado por \`conteudo/ferramentas/pacote.mjs\`. Cada arquivo tem a licença dos dados de onde veio.

| Arquivo | Origem | Licença |
|---|---|---|
| frequencia.json | contagem própria nas frases do Tatoeba e nos textos do acervo | dados factuais (contagem) |
| frases.tsv | [Tatoeba](https://tatoeba.org), pares por [ManyThings](https://www.manythings.org/anki/) | [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/); cada linha traz o id e o autor da frase em inglês e da tradução |
| textos.json | textos próprios do Ritfer (CC0 1.0), StoryWeaver e African Storybook (CC BY 4.0, com créditos por história), VOA Learning English (domínio público, crédito à Voice of America) | a de cada item, no próprio item |
| dicionario.json, formas.json | [Wiktionary em inglês](https://en.wiktionary.org) e [em português](https://pt.wiktionary.org) via [Kaikki/wiktextract](https://kaikki.org); pronúncia que faltava pelo [CMUdict](https://github.com/cmusphinx/cmudict) (BSD, marcada com ipa_fonte) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) e GFDL; obra derivada, distribuída sob a mesma licença |
`);
