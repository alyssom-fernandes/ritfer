// Ritfer: teste de pares-fora.mjs. Uso: node conteudo/ferramentas/pares-fora.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { julgar, separa } from "./pares-fora.mjs";
import { aRegravar, juntar } from "./pares-regravar.mjs";
let n = 0, ruins = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ruins++; console.log(`FALHOU ${nome}: ${JSON.stringify(a)}`); } };
const x = (voz, t, contra, margem, palavra) => ({ item: "sons/x", voz, t, contra, margem, palavra });
// Whisper escreve sempre "carro": o puxão soma num lado e tira do outro, e a média mostra que a voz separa
let [p] = julgar([x("a", "caro", "carro", 1.5, -3), x("a", "carro", "caro", 1.5, 7), x("b", "caro", "carro", 0.1, -5), x("b", "carro", "caro", 0.3, 5)]);
igual("o puxão se cancela", [p.boas.map((y) => y.v), p.fora.map((y) => y.v)], [["a"], ["b"]]);
[p] = julgar([x("a", "caro", "carro", 3, 3)]);
igual("sem os dois lados não se julga", p.fora.map((y) => y.v), ["a"]);
igual("as duas ouvem", separa(0.7, 0.7), true);
igual("uma ouve muito e a outra não nega", [separa(2, 0), separa(0.4, 3)], [true, true]);
igual("uma nega", [separa(1.6, -1.3), separa(-0.2, 4)], [false, false]);
// "cent" serve a dois pares: regravada por causa de um, ela precisa continuar separando o outro
const y = (k, voz, t, contra, m) => ({ k, l: "fr", voz, t, contra, item: "sons/x", margem: m, palavra: m });
const medida = [y("1", "a", "cent", "saint", 0), y("2", "a", "saint", "cent", 0), y("1", "a", "cent", "son", 3), y("3", "a", "son", "cent", 3)];
igual("regrava os dois lados do par ruim, com todas as vizinhas", aRegravar(medida).map((z) => [z.k, z.contras.map((c) => c.contra)]), [["1", ["saint", "son"]], ["2", ["cent"]]]);
igual("a medida nova vale por cima", juntar(medida, [y("1", "a", "cent", "saint", 2)]).map((z) => z.margem), [2, 0, 3, 3]);
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} casos certos`);
process.exitCode = ruins ? 1 : 0;
