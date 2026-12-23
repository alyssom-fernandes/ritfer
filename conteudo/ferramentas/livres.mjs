// Ritfer: refaz os textos de fonte livre do inglês (African Storybook e StoryWeaver) a partir da fonte e limpa os da VOA.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/livres.mjs [--ver ID]     (sem --ver, grava conteudo/en/livres/*.json)
//
// Lê dados/acervo/{asp-source,pb-source}/en/*.md (fora do git) e conteudo/en/livres-revisao.json, que diz
// o que ficou de fora e por quê, e o que se corrigiu em cada texto. Os textos que já estão no JSON são os
// que se refazem: a ferramenta não acrescenta nenhum. O nível, os créditos e o id não mudam.
// Os da VOA são limpos no próprio JSON: saem os botões da página, o teste e o chamado para escrever à redação.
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
const ADVERBIO = /\b([Ee])veryday\b(?!\s+(?:life|lives|things?|objects?|use|speech|requests?|discussions?|situations?|events?|habits?|meals?|clothes|items?|words?|activit|chores?|tasks?|problems?|language|routine|world|job|stuff|people|food|work|[Gg]rammar|English|part))/g;
/** Digitação que se acerta sem olhar: marca de itálico, espaço antes da pontuação e falta dele depois, "i" sozinho,
 *  reticências de dois ou cinco pontos, "could'nt". O que depende de sentido vai em livres-revisao.json. */
export const digitacao = (s) => s.replace(/(^|[\s("“])[_*]+(?=\S)/g, "$1").replace(/(\S)[_*]+(?=[\s.,;:!?)"”]|$)/g, "$1")
  .replace(/\.{2,}|…\.+/g, "…").replace(/\s+([,.;:!?…]+)(?=[\s"”'’)]|$)/g, "$1").replace(/([!?])\.(?=[\s"”]|$)/g, "$1").replace(/(?<=[\p{L}\d"”’')])([,;!?])(?=\p{L})/gu, "$1 ").replace(/(\p{Ll}{2})\.(?=\p{Lu}\p{Ll})/gu, "$1. ").replace(/…(?=\p{L})/gu, "… ")
  .replace(/(^|[\s“"(])i(?=['’](?:m|ll|ve|d)\b|\s+\p{L})/gu, "$1I").replace(/\b(could|did|does|is|was|would|should|has|have|had|do|were|are)['’]nt\b/gi, "$1n't").replace(/,{2,}/g, ",").replace(/([!?])\1{2,}/g, "$1")
  .replace(/´/g, "'").replace(/([!?]["”]),(?=\s)/g, "$1").replace(/\b([oO]['’]) clock\b/g, "$1clock").replace(ADVERBIO, (_, e) => `${e}very day`)
  .replace(/([.,!?])”(?=\p{L})/gu, (_, p, i, t) => { const a = t.slice(0, i); return a.split("“").length > a.split("”").length ? `${p}” ` : `${p} “`; }).replace(/([.,!?]")(?=\p{Ll})/gu, "$1 ").replace(/([.!?,])“(?=\S)/g, "$1 “").replace(/“\s+/g, "“").replace(/\s+,\s*(?=\p{L})/gu, ", ")
  .replace(/\b(to|the|a|at|was|is|of|and|before|he|she)\s+\1\b/g, "$1").replace(/(\p{Ll}{2})\.(\p{Ll})(?=\p{Ll}+\s)/gu, (t, a, b, i, tudo) => (/^(?:com|org|net|co|gov|edu)\b/.test(tudo.slice(i + a.length + 1)) ? t : `${a}. ${b.toUpperCase()}`)).trim();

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

/** VOA: o que era da página (botões, teste, endereço, traço) e não do texto. */
export const DA_PAGINA = /^(?:quiz\b.*|share|see comments|follow us|print|embed|this item is part of|\*?(?:additional information comes from )?https?:\S+|[\W_]*)$/i;
/** Chamado para escrever à redação, que fechou em 2025: sai a frase do chamado e as que só existem por causa dele. */
const CHAMADO = /@voanews|comments? section|in the comments|facebook page/i;
const DO_CHAMADO = /@voanews|comments? section|in the comments|facebook page|we (?:want|would like) to hear|we[’']d like to hear|please (?:let us know|include) |^let us know|questions? about (?:american )?english|question about particular words|perhaps you would like to know how|or maybe you just need|you can ask about|you would like us to explain|a similar expression in your language/i;
/** Quem escreveu não foi só a VOA: agência, jornal ou participante de concurso. O domínio público só vale para o que é dela. */
export const DE_OUTRO = /\bAssociated? Press\b|\bReuters?\b|Agence[- ]France|\bAFP\b|\(AP\)|for The Conversation|Hechinger Report|writing contest|^My name is [^,.]+, and I have been/;
/** aspa simples de abrir que a página trouxe virada: ’Break the Mold’ → ‘Break the Mold’ */
const aspa = (s) => s.replace(/&#xA0;|\u00a0/g, " ").replace(/\s+$/, "").replace(/(^|[\s(“])’(?!(?:em|til|cause|n|s)\b)(?=[\p{L}\d](?:[^’]|’(?=\p{Ll}))*’(?:[\s.,;:!?)”]|$))/gu, "$1‘").replace(/(\p{L})“(?=[\s.,]|$)/gu, "$1”").replace(/([“(]) (?=\p{L})/gu, "$1").replace(/ (?=[,.)](?:\s|$))/g, "");
export function limparVoa(t) {
  const paragrafos = [];
  for (const p of t.paragrafos) {
    const tudo = p.f.map((f) => f[0]).join(" ").trim();
    if (DA_PAGINA.test(tudo)) continue;
    const f = p.f.filter((x) => !CHAMADO.test(tudo) || !DO_CHAMADO.test(x[0])).map(([s, ...r]) => [aspa(s), ...r]);
    if (f.length) paragrafos.push({ ...p, f });
  }
  return { ...t, titulo: aspa(t.titulo), paragrafos };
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
      let ps = paragrafos(paginas(md)).map(digitacao).filter((p) => /\p{Script=Latin}/u.test(p)).map((p) => cortar(p).filter((f) => /\p{Script=Latin}/u.test(f)).map(curvas));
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
  const arq = join(LIVRES, "voa.json"), antes = JSON.parse(readFileSync(arq, "utf8")), depois = [];
  for (const t of antes) {
    if (rev.fora[t.id]) continue;
    const de = t.paragrafos.flatMap((p) => p.f).find((f) => DE_OUTRO.test(f[0]));
    if (de) console.log(`!! ${t.id}: não é só da VOA: ${de[0].slice(0, 140)}`);
    // nas trocas, ¦ separa frases e ¶ separa parágrafos: a página às vezes parte a frase no meio
    const { corrigido, paragrafos: ps, titulo } = limparVoa(t); let texto = [titulo, ...ps.map((p) => p.f.map((f) => f[0]).join("¦"))].join("¶"), mudou = corrigido ?? false;
    for (const [a, b] of rev.trocas[t.id] ?? []) { if (texto.includes(a)) { texto = texto.split(a).join(b); mudou = true; } else if (!texto.includes(b)) console.log(`!! ${t.id}: não achei "${a}"`); }
    const [novo, ...linhas] = texto.split("¶"), { paragrafos: _, corrigido: __, ...cab } = t;
    depois.push({ ...cab, titulo: novo, ...(mudou ? { corrigido: true } : {}), paragrafos: linhas.map((l) => ({ f: l.split("¦").filter(Boolean).map((s) => [s]) })) });
    if (ver === t.id) console.log(linhas.join("\n"));
  }
  if (!ver) writeFileSync(arq, "[\n" + depois.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n");
  console.log("voa", depois.length, "textos,", depois.reduce((s, t) => s + t.paragrafos.reduce((a, p) => a + p.f.length, 0), 0), "frases;", antes.length - depois.length, "de fora agora");
}
