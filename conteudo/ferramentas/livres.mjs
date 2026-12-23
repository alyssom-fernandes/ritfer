// Ritfer: refaz os textos de fonte livre do inglês (African Storybook e StoryWeaver) a partir da fonte.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/livres.mjs [--ver ID]     (sem --ver, grava conteudo/en/livres/*.json)
//
// Lê dados/acervo/{asp-source,pb-source}/en/*.md (fora do git) e conteudo/en/livres-revisao.json, que diz
// o que ficou de fora e por quê, e o que se corrigiu em cada texto. Os textos que já estão no JSON são os
// que se refazem: a ferramenta não acrescenta nenhum. O nível, os créditos e o id não mudam.
//
// A fonte quebra a linha onde o desenho do livro pedia ("take care of / his daughter"). Aqui a linha só
// abre parágrafo quando a anterior terminou a frase e ainda cabia mais uma palavra, ou quando é verso.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cortar } from "./frases.mjs";

const RAIZ = join(fileURLToPath(import.meta.url), "..", "..", ".."), LIVRES = join(RAIZ, "conteudo", "en", "livres");
const FONTES = { "african-storybook": ["asp-source", "asp"], storyweaver: ["pb-source", "pb"] };
const FIM = /[.!?…:]["”'’)\]]*$|["”]$/;
export const curvas = (s) => s.replace(/(^|[\s(—])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s(“])'(?=\w)/g, "$1‘").replace(/'/g, "’").replace(/‘(em|til|cause)\b/g, "’$1");

/** "everyday" só é uma palavra antes de um nome ("everyday life"); no resto, é "every day" */
const ADVERBIO = /\b([Ee])veryday\b(?!\s+(?:life|lives|things?|objects?|use|clothes|items?|words?|activit|chores?|tasks?|problems?|language|routine|world|job|stuff|people|food|work|English|part))/g;
/** Digitação que se acerta sem olhar: marca de itálico, espaço antes da pontuação e falta dele depois, "i" sozinho,
 *  reticências de dois ou cinco pontos, "could'nt". O que depende de sentido vai em livres-revisao.json. */
export const digitacao = (s) => s.replace(/(^|[\s("“])[_*]+(?=\S)/g, "$1").replace(/(\S)[_*]+(?=[\s.,;:!?)"”]|$)/g, "$1")
  .replace(/\.{2,}|…\.+/g, "…").replace(/\s+([,.;:!?…]+)(?=[\s"”'’)]|$)/g, "$1").replace(/([!?])\.(?=[\s"”]|$)/g, "$1").replace(/(?<=[\p{L}\d"”’')])([,;!?])(?=\p{L})/gu, "$1 ").replace(/(\p{Ll}{2})\.(?=\p{Lu}\p{Ll})/gu, "$1. ").replace(/…(?=\p{L})/gu, "… ")
  .replace(/(^|[\s“"(])i(?=['’](?:m|ll|ve|d)\b|\s+\p{L})/gu, "$1I").replace(/\b(could|did|does|is|was|would|should|has|have|had|do|were|are)['’]nt\b/gi, "$1n't").replace(/,{2,}/g, ",").replace(/([!?])\1{2,}/g, "$1")
  .replace(/´/g, "'").replace(/([!?]["”]),(?=\s)/g, "$1").replace(/\b([oO]['’]) clock\b/g, "$1clock").replace(ADVERBIO, (_, e) => `${e}very day`)
  .replace(/([.,!?])”(?=\p{L})/gu, (_, p, i, t) => { const a = t.slice(0, i); return a.split("“").length > a.split("”").length ? `${p}” ` : `${p} “`; }).replace(/([.,!?]")(?=\p{Ll})/gu, "$1 ").replace(/([.!?,])“(?=\S)/g, "$1 “").replace(/“\s+/g, "“").replace(/\s+,\s*(?=\p{L})/gu, ", ")
  .replace(/\b(to|the|a|at|was|is|of|and|before|he|she)\s+\1\b/g, "$1").replace(/(\p{Ll}{2})\.(\p{Ll})(?=\p{Ll}+\s)/gu, (t, a, b) => (/^(?:com|org|net|co)/.test(b) ? t : `${a}. ${b.toUpperCase()}`)).trim();

/** As páginas do livro, cada uma com as suas linhas ("" marca a linha em branco dentro da página). */
export function paginas(md) {
  return md.replace(/\r/g, "").replace(/^# .*$/m, "").split(/^\* License:/m)[0].split(/^##\s*$/m)
    .map((p) => p.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n").replace(/^\n+|\n+$/g, "").split("\n")).filter((p) => p.some(Boolean));
}
/** Emenda as linhas partidas e devolve os parágrafos. */
export function paragrafos(pags) {
  const emendas = pags.flatMap((p) => p.map((l, i) => [p[i - 1], l]).filter(([a, b]) => a && b && !FIM.test(a)));
  const verso = emendas.length > 4 && emendas.filter(([, b]) => /^["“‘']?[A-Z]/.test(b)).length / emendas.length > 0.5;
  const out = [];
  for (const p of pags) {
    const largo = Math.max(...p.map((l) => l.length));
    let novo = true; // página nova
    for (const [i, l] of p.entries()) {
      if (!l) { novo = true; continue; }
      const ant = out.at(-1), minuscula = /^["“‘']?[a-z]/.test(l);
      const mesma = ant !== undefined && !FIM.test(ant) && (minuscula || (!novo && !verso && !/^["“]/.test(l)));
      const segue = !novo && ant !== undefined && FIM.test(ant) && p[i - 1].length + 1 + l.split(" ")[0].length > largo && largo < 90;
      if (mesma || segue) out[out.length - 1] = /[a-z]-$/.test(ant) && minuscula ? ant.slice(0, -1) + l : `${ant} ${l}`;
      else out.push(l);
      novo = false;
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ver = process.argv.includes("--ver") ? process.argv[process.argv.indexOf("--ver") + 1] : null;
  const rev = existsSync(join(LIVRES, "..", "livres-revisao.json")) ? JSON.parse(readFileSync(join(LIVRES, "..", "livres-revisao.json"), "utf8")) : { fora: {}, trocas: {} };
  for (const [nome, [pasta, pre]] of Object.entries(FONTES)) {
    const arq = join(LIVRES, `${nome}.json`), antes = JSON.parse(readFileSync(arq, "utf8")), depois = [];
    let frases = 0, sem = 0;
    for (const t of antes) {
      if (rev.fora[t.id]) { sem++; continue; }
      const md = readFileSync(join(RAIZ, "dados", "acervo", pasta, "en", `${t.id.slice(pre.length + 1)}.md`), "utf8");
      let ps = paragrafos(paginas(md)).map(digitacao).filter((p) => /\p{L}/u.test(p)).map((p) => cortar(p).filter((f) => /\p{L}/u.test(f)).map(curvas));
      let titulo = t.titulo; const trocas = rev.trocas[t.id] ?? [];
      for (const [de, para] of trocas) {
        let n = 0; const troca = (s) => { const k = s.split(de).length - 1; n += k; return k ? s.split(de).join(para) : s; };
        titulo = troca(titulo); ps = ps.map((p) => p.map(troca).filter(Boolean)).filter((p) => p.length);
        if (!n) console.log(`!! ${t.id}: não achei "${de}"`);
      }
      frases += ps.reduce((s, p) => s + p.length, 0);
      const { paragrafos: _, corrigido: __, ...resto } = t;
      depois.push({ ...resto, titulo, ...(trocas.length ? { corrigido: true } : {}), paragrafos: ps.map((p) => ({ f: p.map((s) => [s]) })) });
      if (ver === t.id) console.log(ps.map((p) => p.join(" | ")).join("\n"));
    }
    if (!ver) writeFileSync(arq, "[\n" + depois.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n");
    console.log(nome, depois.length, "textos,", frases, "frases;", sem, "de fora");
  }
}
