// Ritfer: teste de pares-fora.mjs. Uso: node conteudo/ferramentas/pares-fora.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { julgar, separa } from "./pares-fora.mjs";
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
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} casos certos`);
process.exitCode = ruins ? 1 : 0;
