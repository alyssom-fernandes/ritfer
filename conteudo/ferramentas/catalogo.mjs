// Ritfer: monta o catálogo do acervo de leitura (inglês) e estima o nível de cada texto.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/catalogo.mjs PASTA_DO_ACERVO SAIDA.json
//
// Fontes lidas (só as de licença livre; o resto é ignorado):
//   pb-source/en   StoryWeaver/Pratham Books, CC BY 4.0 ou domínio público
//   asp-source/en  African Storybook, só os CC BY (os CC BY-NC ficam de fora)
//   voa/           VOA Learning English, domínio público com crédito à VOA
//   ../../conteudo/en/textos-ritfer  textos próprios do Ritfer, CC0
//   tatoeba/por.txt  pares de frases (CC BY 2.0 FR): só para a lista de frequência
//
// Nível estimado: a lista de frequência sai das frases em inglês do Tatoeba (contagem
// própria, sem lista de terceiros). A1: até 8 palavras por frase e 85% das palavras entre
// as 1.000 mais frequentes; A2: até 12 por frase e 88% entre as 2.000; B1: até 18 por frase;
// acima, B2+. É uma estimativa para ordenar e filtrar, não um nível CEFR validado.

import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const acervo = process.argv[2];
const saida = process.argv[3];
const proprios = join(dirname(fileURLToPath(import.meta.url)), "..", "en", "textos-ritfer");

const palavrasDe = (t) => (t.toLowerCase().replace(/[’']/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? []);
const base = (w) => w.replace(/'(s|t|re|ve|ll|d|m)$/, "");

// lista de frequência a partir do Tatoeba (só a coluna em inglês, sem repetir frase)
const freq = new Map();
const vistas = new Set();
for (const linha of readFileSync(join(acervo, "tatoeba", "por.txt"), "utf8").split("\n")) {
  const en = linha.split("\t")[0];
  if (!en || vistas.has(en)) continue;
  vistas.add(en);
  for (const w of palavrasDe(en)) freq.set(base(w), (freq.get(base(w)) ?? 0) + 1);
}
const posto = new Map([...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w], i) => [w, i + 1]));

// redução simples ao lema: tenta a forma, depois sem -s/-es/-ies, -ed/-d, -ing, -er/-est
function postoDe(w) {
  const cands = [w];
  if (w.endsWith("ies")) cands.push(w.slice(0, -3) + "y");
  if (w.endsWith("es")) cands.push(w.slice(0, -2));
  if (w.endsWith("s")) cands.push(w.slice(0, -1));
  if (w.endsWith("ied")) cands.push(w.slice(0, -3) + "y");
  if (w.endsWith("ed")) cands.push(w.slice(0, -2), w.slice(0, -1), w.slice(0, -3));
  if (w.endsWith("ing")) cands.push(w.slice(0, -3), w.slice(0, -3) + "e", w.slice(0, -4));
  if (w.endsWith("er")) cands.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith("est")) cands.push(w.slice(0, -3), w.slice(0, -2));
  if (w.endsWith("ly")) cands.push(w.slice(0, -2));
  return Math.min(...cands.map((c) => posto.get(c) ?? Infinity));
}

/** Nomes próprios: palavras com maiúscula fora do começo da frase (contam como conhecidas). */
function nomesDe(texto) {
  const nomes = new Set();
  for (const m of texto.matchAll(/(?<![.!?"“]\s)(?<!^)\b([A-Z][a-z]+)\b/gm)) nomes.add(m[1].toLowerCase());
  return nomes;
}

function nivel(texto) {
  texto = texto.replace(/\r/g, "");
  const nomes = nomesDe(texto);
  const ws = palavrasDe(texto).map(base).filter((w) => !nomes.has(w) || (posto.get(w) ?? Infinity) <= 3500);
  if (!ws.length) return { nivel: "?", cobertura: {} };
  const dentro = (n) => ws.filter((w) => postoDe(w) <= n || w.length <= 2).length / ws.length;
  const frases = texto.split(/[.!?]+\s/).filter((f) => f.trim()).length || 1;
  const porFrase = ws.length / frases;
  const c = { 1000: dentro(1000), 2000: dentro(2000), 3500: dentro(3500) };
  // regra calibrada nos 300 textos próprios de nível declarado (15/12/2026): 75% de acerto
  // exato e 95% com no máximo um nível de diferença; o tamanho da frase pesa mais que o vocabulário
  const n = porFrase <= 8 && c[1000] >= 0.85 ? "A1" : porFrase <= 12 && c[2000] >= 0.88 ? "A2" : porFrase <= 18 ? "B1" : "B2+";
  const raras = [...new Set(ws.filter((w) => postoDe(w) > 3500 && w.length > 2))].slice(0, 15);
  return { nivel: n, cobertura: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v * 1000) / 10])),
           palavras_por_frase: Math.round(porFrase * 10) / 10, fora_das_3500: raras };
}

function historias(pasta, fonte, prefixo, url) {
  if (!existsSync(pasta)) return [];
  const itens = [];
  for (const arq of readdirSync(pasta).filter((f) => f.endsWith(".md"))) {
    const md = readFileSync(join(pasta, arq), "utf8");
    const lic = (md.match(/^\* License: (.*)$/m) ?? [, ""])[1];
    const licenca = /CC-BY\]$|\[CC-BY\]/.test(lic) && !/NC/.test(lic) ? "CC BY 4.0" : /Public Domain/i.test(lic) ? "Domínio público" : null;
    if (!licenca) continue;
    const titulo = (md.match(/^# (.*)$/m) ?? [, arq])[1].trim();
    const creditos = [...md.matchAll(/^\* (Text|Illustration|Translation|Adaptation): (.*)$/gm)].map((m) => `${m[1]}: ${m[2].trim()}`);
    const texto = md.replace(/\r/g, "").replace(/^# .*$/m, "").split(/^\* License:/m)[0].replace(/^##\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
    itens.push({ id: `${prefixo}-${arq.replace(/\.md$/, "")}`, fonte, licenca, creditos, url, titulo, texto_en: texto,
                 num_palavras: palavrasDe(texto).length, ...nivel(texto) });
  }
  return itens;
}

const itens = [
  ...historias(join(acervo, "pb-source", "en"), "StoryWeaver (Pratham Books)", "pb", "https://storyweaver.org.in"),
  ...historias(join(acervo, "asp-source", "en"), "African Storybook", "asp", "https://www.africanstorybook.org"),
];
if (existsSync(join(acervo, "voa"))) {
  for (const arq of readdirSync(join(acervo, "voa"))) {
    const j = JSON.parse(readFileSync(join(acervo, "voa", arq), "utf8"));
    itens.push({ id: j.id, fonte: j.fonte, licenca: j.licenca, creditos: ["Voice of America"], url: j.url, titulo: j.titulo,
                 secao: j.secao, audio_mp3: j.audio_mp3 ?? "", menciona_agencia: j.menciona_agencia, texto_en: j.texto_en, num_palavras: j.num_palavras, ...nivel(j.texto_en) });
  }
}
if (existsSync(proprios)) {
  for (const arq of readdirSync(proprios).filter((f) => f.endsWith(".json"))) {
    for (const t of JSON.parse(readFileSync(join(proprios, arq), "utf8"))) {
      const est = nivel(t.texto_en);
      itens.push({ ...t, fonte: "Ritfer", licenca: "CC0 1.0", creditos: ["Ritfer"], nivel_declarado: t.nivel,
                   nivel: est.nivel, cobertura: est.cobertura, palavras_por_frase: est.palavras_por_frase, fora_das_3500: est.fora_das_3500 });
    }
  }
}

writeFileSync(saida, JSON.stringify({ gerado: new Date().toISOString(), lista_de_frequencia: `Tatoeba, ${posto.size} palavras`, itens }, null, 1));
const conta = {};
for (const i of itens) {
  conta[i.fonte] ??= {};
  conta[i.fonte][i.nivel] = (conta[i.fonte][i.nivel] ?? 0) + 1;
}
console.log(JSON.stringify(conta, null, 1));
console.log("total:", itens.length);
