// Ritfer: escolhe as frases do ditado no Tatoeba, por nível (a palavra mais rara da frase).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Lê ui/public/pacotes/en/frases.tsv (Tatoeba, CC BY 2.0 FR) e frequencia.json e grava
// ui/public/pacotes/en/pratica/ditado.json: 60 frases por nível, com o id e o autor de cada
// frase (a atribuição que a licença pede) e a voz que vai ler cada uma.
// Uso: node conteudo/ferramentas/ditado.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pacote = join(raiz, "ui", "public", "pacotes", "en");
const freq = new Map(JSON.parse(readFileSync(join(pacote, "frequencia.json"), "utf8")).map((w, i) => [w, i + 1]));
const linhas = readFileSync(join(pacote, "frases.tsv"), "utf8").split("\n").slice(1).filter(Boolean);
const VOZES = ["af_heart", "am_michael", "bf_emma", "am_adam", "af_sarah", "bm_george"];
const NIVEIS = [
  { nivel: 1, teto: 300, min: 4, max: 7 },
  { nivel: 2, teto: 800, min: 5, max: 9 },
  { nivel: 3, teto: 2000, min: 6, max: 11 },
  { nivel: 4, teto: 5000, min: 7, max: 13 },
];
// nomes próprios frequentes no Tatoeba: deixam a frase repetitiva e não ensinam nada
const NOMES = new Set(["tom", "mary", "john", "boston", "australia", "ken", "jim", "jack", "alice", "bob", "taro", "jane", "london", "paris", "tokyo"]);

let semente = 7;
const aleatorio = () => ((semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648);

const vistas = new Set();
const saida = [];
let v = 0;
for (const n of NIVEIS) {
  const cand = [];
  for (const l of linhas) {
    const [en, pt, enId, enAutor, ptId, ptAutor] = l.split("\t");
    if (!/^[A-Z][^"]*[.?!]$/.test(en) || vistas.has(en.toLowerCase())) continue;
    const ws = en.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    if (ws.length < n.min || ws.length > n.max) continue;
    if (ws.some((w) => NOMES.has(w))) continue;
    // a palavra mais rara da frase decide o nível (contrações pelo radical)
    const postos = ws.map((w) => freq.get(w) ?? freq.get(w.split("'")[0]) ?? 99999);
    const pior = Math.max(...postos);
    const piso = n.nivel === 1 ? 0 : NIVEIS[n.nivel - 2].teto;
    if (pior > n.teto || pior <= piso) continue;
    cand.push({ en, pt, enId, enAutor, ptId, ptAutor });
  }
  // embaralha com semente fixa (o resultado é sempre o mesmo) e pega 60 frases diferentes
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(aleatorio() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  let pegas = 0;
  for (const c of cand) {
    if (pegas >= 60) break;
    vistas.add(c.en.toLowerCase());
    saida.push({ id: `d${n.nivel}-${String(pegas + 1).padStart(2, "0")}`, nivel: n.nivel, ...c, voz: VOZES[v++ % VOZES.length] });
    pegas++;
  }
  console.log(`nível ${n.nivel}: ${cand.length} candidatas, ${pegas} escolhidas`);
}
writeFileSync(join(pacote, "pratica", "ditado.json"), JSON.stringify({
  licenca: "Frases do Tatoeba (CC BY 2.0 FR), com o id e o autor de cada uma; áudio gerado com Kokoro-82M (Apache-2.0)",
  niveis: { 1: "300 palavras mais comuns", 2: "até 800", 3: "até 2.000", 4: "até 5.000" },
  frases: saida,
}, null, 1));
console.log(`${saida.length} frases em pratica/ditado.json`);
