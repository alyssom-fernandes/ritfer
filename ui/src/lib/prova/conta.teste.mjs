// As contas da prova com data: node src/lib/prova/conta.teste.mjs
import assert from "node:assert/strict";
import { diasNoRitmo, ehData, emDias, entre, faixa, juntar, momento, novosPorDia, parteDeHoje, somar } from "./conta.ts";

const m = (dias, havia = dias) => momento({ data: somar("2026-12-23", dias), desde: somar("2026-12-23", dias - havia) }, "2026-12-23");
let n = 0;
const vale = (a, b, que) => { assert.deepEqual(a, b, que); n++; };

vale(entre("2026-12-23", "2027-01-04"), 12, "vira o ano");
vale(somar("2027-02-28", 1), "2027-03-01", "vira o mês");
vale([ehData("2027-02-30"), ehData("2027-1-4"), ehData(""), ehData("2027-02-28")], [false, false, false, true], "data que não existe");

// a reta final é um quarto do tempo, de um a sete dias
vale([1, 3, 4, 12, 28, 90].map((d) => m(d).reta), [1, 1, 1, 3, 7, 7], "tamanho da reta");
vale(m(12), { dias: 12, reta: 3, naReta: 0, fase: "caminho" }, "longe");
vale([3, 2, 1].map((d) => m(d, 12)).map((x) => [x.fase, x.naReta]), [["reta", 1], ["reta", 2], ["reta", 3]], "a reta conta os dias dela");
vale([m(0, 12).fase, m(-1, 12).fase], ["hoje", "passou"], "no dia e depois");
vale(m(1).fase, "reta", "prova amanhã: hoje já é a reta");
vale(m(20, 5).reta, 5, "data adiada para mais longe do que quando foi marcada");

// os novos se dividem pelos dias antes da reta, e nenhum fica de fora
vale(novosPorDia(36, m(12)), 4, "36 em nove dias");
vale(novosPorDia(37, m(12)), 5, "sobra um: arredonda para cima");
vale(novosPorDia(0, m(12)), 0, "nada novo");
vale(novosPorDia(10, m(2, 12)), 5, "dentro da reta, os dias que restam");
vale(novosPorDia(10, m(0, 12)), 0, "no dia não há mais ritmo");
vale([diasNoRitmo(36, 20), diasNoRitmo(36, 0), diasNoRitmo(0, 0)], [2, Infinity, 0], "no ritmo");
for (const d of [1, 2, 5, 12, 40, 200]) for (const novos of [1, 7, 120, 999]) {
  const x = m(d), p = novosPorDia(novos, x), f = faixa({ agenda: [], novos, total: 2 * novos, faltam: novos, hoje: 0 }, x, "2026-12-23", p);
  vale(f.reduce((s, y) => s + y.novos, 0), novos, `todos os ${novos} novos cabem em ${d} dias`);
  vale(f.length, d, "uma coluna por dia, sem a prova");
  vale(f.reduce((s, y) => s + y.final, 0), x.fase === "reta" ? novos : 2 * novos, "a revisão final passa por todos");
  vale(f.some((y) => !y.naReta && y.final), false, "e só na reta");
}

// a parte do dia não cresce depois de feita, nem encolhe enquanto se estuda
vale(parteDeHoje({ faltam: 60, hoje: 0 }, m(3, 12)), { cota: 20, feitos: 0, resta: 20 }, "de manhã");
vale(parteDeHoje({ faltam: 48, hoje: 12 }, m(3, 12)), { cota: 20, feitos: 12, resta: 8 }, "no meio");
vale(parteDeHoje({ faltam: 40, hoje: 20 }, m(3, 12)), { cota: 20, feitos: 20, resta: 0 }, "feita");
vale(parteDeHoje({ faltam: 30, hoje: 30 }, m(3, 12)), { cota: 20, feitos: 20, resta: 0 }, "adiantada");
vale(parteDeHoje({ faltam: 5, hoje: 0 }, m(1, 12)), { cota: 5, feitos: 0, resta: 5 }, "na véspera, tudo o que falta");
vale(parteDeHoje({ faltam: 60, hoje: 0 }, m(12)), { cota: 0, feitos: 0, resta: 0 }, "fora da reta não há parte");
// quem faz a parte todo dia chega na véspera sem nada faltando
for (const total of [1, 5, 60, 61, 733]) { let faltam = total; for (let d = 7; d >= 1; d--) faltam -= parteDeHoje({ faltam, hoje: 0 }, m(d, 40)).resta; vale(faltam, 0, `${total} em sete dias`); }

// a faixa longa junta por semana, e a reta final fica sozinha no fim
const longa = juntar(faixa({ agenda: Array.from({ length: 91 }, () => 2), novos: 90, total: 90, faltam: 0, hoje: 0 }, m(90), "2026-12-23", 2));
vale(longa.length <= 31, true, "cabe");
vale([longa.at(-1).naReta, longa.at(-2).naReta, longa.at(-1).ate], [true, false, somar("2026-12-23", 89)], "a reta no fim");
vale([longa.reduce((s, x) => s + x.revisoes, 0), longa.reduce((s, x) => s + x.novos, 0), longa.at(-1).final], [166, 90, 90], "nada se perde ao juntar");
vale(juntar(faixa({ agenda: [], novos: 0, total: 0, faltam: 0, hoje: 0 }, m(400), "2026-12-23", 0)).length <= 31, true, "mais de um ano também cabe");
// de manhã, no meio e no fim da parte de hoje, os dias seguintes não mudam de tamanho
vale(faixa({ agenda: [], novos: 0, total: 60, faltam: 60, hoje: 0 }, m(3, 12), "2026-12-23", 0).map((x) => x.final), [20, 20, 20], "de manhã");
vale(faixa({ agenda: [], novos: 0, total: 60, faltam: 40, hoje: 20 }, m(3, 12), "2026-12-23", 0).map((x) => x.final), [0, 20, 20], "com a de hoje feita");
vale([emDias(0), emDias(1), emDias(12)], ["hoje", "amanhã", "em 12 dias"], "por extenso");
console.log(`${n} contas da prova certas`);
