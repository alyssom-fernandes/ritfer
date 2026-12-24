// Ritfer: junta os MP3 de uma lista de falas em lotes de até 2 MB, com o índice em bytes.
//   node conteudo/ferramentas/lotes.mjs LISTA.jsonl PASTA_DOS_MP3 SAIDA
// Saída: audio-001.bin, audio-002.bin... e indice.json {chave: [lote, início, tamanho, ms]}, mais
// relatorio.json (o que o reconhecedor ouviu diferente, do pior para o melhor).
// A ordem dos lotes segue a da lista: o que se usa junto (um texto, um diálogo) fica no mesmo lote.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const [lista, pasta, saida, teto = String(2 * 1024 * 1024)] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const falas = readFileSync(lista, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const rel = new Map(readdirSync(pasta).filter((f) => f.startsWith("relatorio-")).flatMap((f) => readFileSync(join(pasta, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))).map((r) => [r.k, r]));
const indice = {}; let lote = [], tam = 0, n = 0, faltam = [];
const fechar = () => { if (!lote.length) return; writeFileSync(join(saida, `audio-${String(++n).padStart(3, "0")}.bin`), Buffer.concat(lote)); lote = []; tam = 0; };
let grupo = null;
for (const f of falas) {
  if (indice[f.k]) continue;
  const arq = join(pasta, `${f.k}.mp3`);
  if (!existsSync(arq)) { faltam.push(f.k); continue; }
  const b = readFileSync(arq);
  // um grupo (texto, diálogo) não se parte entre lotes, a não ser que sozinho passe do teto
  if (tam + b.length > +teto || (f.g !== grupo && tam > +teto * 0.75)) fechar();
  grupo = f.g ?? null;
  indice[f.k] = [n + 1, tam, b.length, rel.get(f.k)?.ms ?? 0];
  lote.push(b); tam += b.length;
}
fechar();
writeFileSync(join(saida, "indice.json"), JSON.stringify(indice));
const ruins = [...rel.values()].filter((r) => r.erro > (r.limite ?? 0.12)).sort((a, b) => b.erro - a.erro);
writeFileSync(join(saida, "relatorio.json"), JSON.stringify({ falas: Object.keys(indice).length, faltam, min: [...rel.values()].reduce((s, r) => s + r.ms, 0) / 60000, ruins }, null, 1));
console.log(`${Object.keys(indice).length} falas em ${n} lotes; ${faltam.length} sem áudio; ${ruins.length} acima do erro aceito`);
for (const r of ruins.slice(0, 40)) console.log(`${r.erro} | ${r.voz} | ${r.t} | ${r.ouviu}`);
