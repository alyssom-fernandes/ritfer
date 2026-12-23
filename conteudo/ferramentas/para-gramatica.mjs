// Ritfer: junta tudo o que o app mostra numa língua, uma frase por linha, para o corretor gramatical.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/para-gramatica.mjs SAIDA.jsonl [en es fr de pt ja]
// Cada linha: {"l": língua, "id": "de onde vem", "t": "frase"}. O corretor (LanguageTool) roda no GitHub:
// .github/workflows/gramatica.yml. Aqui só se escolhe o que ele lê: frase inteira, sem lacuna aberta.
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { completar } from "./conferir.mjs";

const RAIZ = join(fileURLToPath(import.meta.url), "..", "..", ".."), BASE = join(RAIZ, "conteudo");
const saida = process.argv[2], so = process.argv.slice(3), linhas = [], vistas = new Set();
const quer = (l) => !so.length || so.includes(l);
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const limpa = (t) => String(t).replace(/<[^>]+>/g, "").replace(/\*\*?|__?(?!_)/g, "").replace(/\s+/g, " ").trim();
/** só o que é frase: duas palavras ou mais, sem lacuna aberta */
function poe(l, id, t) {
  const x = limpa(t ?? "");
  if (!quer(l) || !x || x.includes("___") || !/\p{L}.*[\s、。].*\p{L}|\p{L}{6,}/u.test(x)) return;
  const k = `${l}|${x}`; if (vistas.has(k)) return;
  vistas.add(k); linhas.push({ l, id, t: x });
}
const arquivos = (p) => (existsSync(p) ? readdirSync(p).filter((f) => f.endsWith(".json") && f !== "revisao.json") : []);

for (const l of ["en", "es", "fr", "de", "ja"]) {
  const base = join(BASE, l);
  for (const pasta of ["textos", "livres"]) for (const f of arquivos(join(base, pasta))) for (const t of json(join(base, pasta, f))) {
    poe(l, `${t.id}:titulo`, t.titulo); poe("pt", `${t.id}:titulo`, t.titulo_pt); poe("pt", `${t.id}:situacao`, t.situacao);
    // o parágrafo inteiro: o corretor precisa da frase de antes para concordância e aspas
    t.paragrafos.forEach((p, i) => { poe(l, `${t.id}:${i}`, p.f.map((x) => x[0]).join(l === "ja" ? "" : " ")); poe("pt", `${t.id}:${i}`, p.f.map((x) => x[1] ?? "").join(" ")); });
  }
  for (const pasta of ["pratica", "proprios"]) for (const f of arquivos(join(base, pasta))) {
    // cada exercício tem os seus campos; o que é da língua e o que é do português se separa pelo nome do campo
    const anda = (v, id, dono) => {
      if (Array.isArray(v)) return v.forEach((x, i) => anda(x, `${id}.${(x && (x.id ?? x.k)) || i}`, v));
      if (!v || typeof v !== "object") return;
      for (const [k, x] of Object.entries(v)) {
        if (typeof x !== "string") { anda(x, `${id}.${k}`, v); continue; }
        if (/^(pt|titulo|dica|regra|explica|por|porque|contexto|situacao|papel|nota|exp|e|d)$/.test(k)) poe("pt", `${l}/${f}${id}.${k}`, x);
        else if (/^(f|t|frase|a|q|modelo|texto)$/.test(k)) poe(l, `${l}/${f}${id}.${k}`, x.includes("___") ? (Array.isArray(v.o) ? completar(x, v.o[v.c ?? v.r ?? 0]) : "") : x);
      }
    };
    anda(json(join(base, pasta, f)), "");
  }
}
const materias = join(BASE, "materias");
for (const m of existsSync(materias) ? readdirSync(materias) : []) {
  const arq = join(materias, m, "baralho.json"); if (!existsSync(arq)) continue;
  const anda = (v, id) => { if (typeof v === "string") { if (/\s/.test(v)) poe("pt", id, v); } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!/^(fonte|url|img|midia|licenca|autor|arquivo)$/.test(k)) anda(x, `${id}.${(x && x.k) || k}`); };
  anda(json(arq), m);
}
writeFileSync(saida, linhas.map((x) => JSON.stringify(x)).join("\n") + "\n");
const conta = {}; for (const x of linhas) { (conta[x.l] ??= [0, 0]); conta[x.l][0]++; conta[x.l][1] += x.t.length; }
console.log(Object.entries(conta).map(([l, [n, c]]) => `${l}: ${n} trechos, ${Math.round(c / 1000)} mil letras`).join("\n"));
