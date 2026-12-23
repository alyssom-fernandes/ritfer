// Ritfer: tira do KanjiVG só os traços dos sinais que os exercícios de escrita usam e os põe em cada item.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later (o programa). Os traços gravados seguem a licença deles, que vai no topo do arquivo.
//
//   node conteudo/ferramentas/tracos.mjs [ja]
//
// Lê conteudo/<l>/proprios/*.json (itens com motor escrita), grava conteudo/<l>/tracos.json e preenche `tracos`
// em cada item. Fica fora de proprios/ porque ali todo JSON é um exercício. Cada traço sai como "Mx,yCx1,y1,x2,y2,x,y…",
// em posições absolutas de um quadro de 109 × 109; a segunda letra de きゃ fica à direita da primeira.
// Com o KANJIDIC2 e o JMdict na pasta, confere também o número de traços e as leituras das palavras.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { CONTEUDO, RAIZ } from "./conferir.mjs";

const lingua = process.argv[2] ?? "ja", ACERVO = join(RAIZ, "dados", "acervo", "linguas", "japones"), PASTA = join(CONTEUDO, lingua, "proprios");
const abrir = (f) => gunzipSync(readFileSync(join(ACERVO, f))).toString("utf8");
/** a letra pequena entra um pouco debaixo da grande, como se escreve */
export const PASSO = 88;

/** Um caminho do KanjiVG (M, C e S, absolutos ou relativos) só com curvas C absolutas. */
export function absoluto(d, dx = 0) {
  const pedacos = d.match(/[a-z]|-?(?:\d+\.\d*|\.\d+|\d+)/gi);
  let i = 0, op = "", x = 0, y = 0, cx = 0, cy = 0, sai = "";
  const n = () => Number(pedacos[i++]), r = (v) => String(Math.round(v * 10) / 10);
  while (i < pedacos.length) {
    if (/[a-z]/i.test(pedacos[i])) op = pedacos[i++];
    const rel = op === op.toLowerCase(), bx = rel ? x : 0, by = rel ? y : 0;
    if (op === "M" || op === "m") { x = bx + n(); y = by + n(); cx = x; cy = y; sai += `M${r(x + dx)},${r(y)}`; op = rel ? "l" : "L"; continue; }
    let a, b;
    if (op === "C" || op === "c") { a = bx + n(); b = by + n(); cx = bx + n(); cy = by + n(); }
    else if (op === "S" || op === "s") { a = 2 * x - cx; b = 2 * y - cy; cx = bx + n(); cy = by + n(); }
    else throw new Error(`comando ${op} em ${d}`);
    x = bx + n(); y = by + n();
    sai += `C${[a + dx, b, cx + dx, cy, x + dx, y].map(r).join()}`;
  }
  return sai;
}

const arquivos = readdirSync(PASTA).filter((f) => f.endsWith(".json")).map((f) => ({ f, p: JSON.parse(readFileSync(join(PASTA, f), "utf8")) }));
const deEscrita = (p) => (p.itens ?? []).filter((x) => (x.motor ?? p.motor) === "escrita");
const letras = [...new Set(arquivos.flatMap(({ p }) => deEscrita(p).flatMap((x) => [...x.sinal])))].sort();
const vg = abrir("kanjivg.xml.gz"), gerado = /generated on (\S+)/.exec(vg)?.[1], base = {}, faltam = [];
for (const c of letras) {
  const cod = c.codePointAt(0).toString(16).padStart(5, "0"), i = vg.indexOf(`<kanji id="kvg:kanji_${cod}">`);
  if (i < 0) { faltam.push(c); continue; }
  base[c] = [...vg.slice(i, vg.indexOf("</kanji>", i)).matchAll(/<path [^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
}
if (faltam.length) { console.error("sem traços no KanjiVG: " + faltam.join(" ")); process.exit(1); }

const licenca = { fonte: "KanjiVG", autor: "Ulrich Apel", url: "https://kanjivg.tagaini.net", versao: `r20260714, gerado em ${gerado}`, licenca: "CC BY-SA 3.0", licencaUrl: "https://creativecommons.org/licenses/by-sa/3.0/", mudancas: "só os sinais usados; curvas em posições absolutas, com uma casa decimal; a segunda letra dos sons combinados deslocada para a direita" };
writeFileSync(join(CONTEUDO, lingua, "tracos.json"), JSON.stringify({ ...licenca, quadro: 109, sinais: Object.fromEntries(letras.map((c) => [c, base[c].map((d) => absoluto(d))])) }, null, 1) + "\n");
for (const { f, p } of arquivos) {
  const l = deEscrita(p);
  if (!l.length) continue;
  p.dados = [licenca];
  for (const x of l) x.tracos = [...x.sinal].flatMap((c, k) => base[c].map((d) => absoluto(d, k * PASSO)));
  writeFileSync(join(PASTA, f), JSON.stringify(p, null, 1) + "\n");
}
console.log(`tracos: ${letras.length} sinais, ${Object.values(base).flat().length} traços`);

// ---------------------------------------------------------------- conferência com o KANJIDIC2 e o JMdict (não vão para o arquivo)
let ruins = 0;
const E = (m) => { ruins++; console.log("ERRO " + m); };
if (existsSync(join(ACERVO, "kanjidic2.xml.gz"))) {
  const kd = abrir("kanjidic2.xml.gz");
  for (const c of letras.filter((x) => /\p{Script=Han}/u.test(x))) {
    const i = kd.indexOf(`<literal>${c}</literal>`), n = Number(/<stroke_count>(\d+)/.exec(kd.slice(i, i + 3000))?.[1]);
    if (n !== base[c].length) E(`${c}: ${base[c].length} traços no KanjiVG e ${n} no KANJIDIC2`);
  }
}
if (existsSync(join(ACERVO, "JMdict_e.gz"))) {
  const itens = arquivos.flatMap(({ p }) => deEscrita(p).filter((x) => x.palavra?.k)), quer = new Map(), juntas = new Map();
  for (const x of itens) for (const w of [x.palavra.t, x.outra?.t]) if (w) quer.set(w, new Set());
  for (const e of abrir("JMdict_e.gz").split("<entry>")) {
    const ks = [...e.matchAll(/<keb>([^<]+)/g)].map((m) => m[1]).filter((k) => quer.has(k));
    if (!ks.length) continue;
    const doVerbete = new Set();
    for (const m of e.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)) { const so = [...m[1].matchAll(/<re_restr>([^<]+)/g)].map((y) => y[1]), r = /<reb>([^<]+)/.exec(m[1])[1]; for (const k of ks) if (!so.length || so.includes(k)) quer.get(k).add(r); doVerbete.add(r); }
    for (const k of ks) (juntas.get(k) ?? juntas.set(k, []).get(k)).push(doVerbete);
  }
  const lido = (c) => c.replace(/\p{Script=Han}+\[([^\]]+)\]/gu, "$1");
  let sem = [];
  for (const x of itens) {
    const r = quer.get(x.palavra.t);
    if (!r.size) sem.push(x.palavra.t); else if (!r.has(x.palavra.k)) E(`${x.palavra.t}: ${x.palavra.k} não está no JMdict (${[...r].join(", ")})`);
    // 水 também se lê すい, em outro verbete (quarta-feira, abreviada): com o sentido à vista, é erro. No mesmo verbete, não
    for (const w of x.leituras) if ((juntas.get(x.palavra.t) ?? []).some((v) => v.has(w) && v.has(x.palavra.k))) E(`${x.palavra.t}: ${w} também é leitura certa`);
    if (x.outra) { const q = quer.get(x.outra.t), k = lido(x.outra.corte); if (!q.size) sem.push(x.outra.t); else if (!q.has(k)) E(`${x.outra.t}: ${k} não está no JMdict (${[...q].join(", ")})`); }
  }
  console.log(`leituras conferidas no JMdict: ${itens.length} palavras${sem.length ? `; sem verbete: ${sem.join(" ")}` : ""}`);
}
process.exitCode = ruins ? 1 : 0;
