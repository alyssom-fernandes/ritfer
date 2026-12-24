// node src/lib/diaDoAnki.teste.mjs: o nome do dia segue a virada do Anki, e nenhuma tela faz essa conta pelo relógio
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { anotarVirada, dataDoDia } from "./diaDoAnki.ts";

let certos = 0;
const falhas = [];
const ve = (nome, deu, quer) => (deu === quer ? certos++ : falhas.push(`${nome}: deu ${deu}, devia ser ${quer}`));
const as = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), dia = (i, agora) => dataDoDia(i, agora).getDate();
// sem resumo ainda: vira às 4h
ve("0h30, sem resumo", dia(0, as(24, 0, 30)), 23);
ve("4h10, sem resumo", dia(0, as(24, 4, 10)), 24);
// vira às 4h
anotarVirada(as(24, 4));
ve("23h, hoje", dia(0, as(23, 23)), 23);
ve("0h05, hoje ainda é ontem", dia(0, as(24, 0, 5)), 23);
ve("0h05, amanhã", dia(1, as(24, 0, 5)), 24);
ve("0h05, daqui a 10 dias passa o ano", dia(10, as(24, 0, 5)), 2);
ve("4h01, com o resumo velho", dia(0, as(24, 4, 1)), 24);
ve("três dias depois, com o resumo velho", dia(0, as(27, 2)), 26);
// vira à meia-noite, ao meio-dia e às 23h
anotarVirada(as(25, 0));
ve("vira à 0h: 0h05", dia(0, as(24, 0, 5)), 24);
anotarVirada(as(24, 23));
ve("vira às 23h: de dia é a data do calendário", dia(0, as(24, 10)), 24);
ve("vira às 23h: 23h30 já é amanhã", dia(0, as(24, 23, 30)), 25);

// a classe: "new Date()" seguido de setDate(getDate() ± n) só pode existir aqui
const src = join(fileURLToPath(import.meta.url), "..", ".."), PODE = new Set(["diaDoAnki.ts"]);
const olha = (p) => readdirSync(p).forEach((n) => {
  const f = join(p, n);
  if (statSync(f).isDirectory()) return olha(f);
  if (!/\.(svelte|ts)$/.test(n) || PODE.has(n)) return;
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/(?:const|let) (\w+) = new Date\(\);?/g)) {
    if (new RegExp(`setDate\\(${m[1]}\\.getDate\\(\\)|\\b${m[1]}\\.setDate\\(`).test(t.slice(m.index))) falhas.push(`${n}: conta de dias pelo relógio, linha ${t.slice(0, m.index).split("\n").length}; usar dataDoDia`);
  }
});
olha(src);
if (!falhas.length) certos++;
console.log(falhas.join("\n") || `dia do Anki: ${certos} casos certos`);
process.exit(falhas.length ? 1 : 0);
