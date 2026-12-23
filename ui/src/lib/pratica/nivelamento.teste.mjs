// O nível da gramática: até onde há perguntas, sem o que o chute daria, e sem cair por um tropeço no fácil.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { nivelDaGramatica, niveisMedidos, POR_NIVEL } from "./nivelamento.ts";

let falhas = 0;
const ok = (nome, tem, quer) => { if (tem !== quer) { falhas++; console.log(`FALHOU ${nome}: ${tem}, esperava ${quer}`); } };
const N = ["A1", "A2", "B1"];
const r = (nivel, certos, errados, opcoes = 2, naoSei = 0) => [
  ...Array(certos).fill({ nivel, certo: true, opcoes }), ...Array(errados).fill({ nivel, certo: false, opcoes }), ...Array(naoSei).fill({ nivel, certo: null, opcoes })];

ok("tudo certo dá o teto, e não mais que ele", nivelDaGramatica(N, [...r("A1", 5, 0), ...r("A2", 5, 0), ...r("B1", 5, 0)]), "B1");
ok("metade no chute entre duas não passa", nivelDaGramatica(N, [...r("A1", 3, 2), ...r("A2", 2, 3), ...r("B1", 3, 2)]), "abaixo de A1");
ok("acerta o fácil e erra o resto", nivelDaGramatica(N, [...r("A1", 5, 0), ...r("A2", 2, 3), ...r("B1", 0, 5)]), "A1");
ok("um tropeço no fácil não derruba", nivelDaGramatica(N, [...r("A1", 3, 2), ...r("A2", 5, 0), ...r("B1", 5, 0)]), "B1");
ok("sorte só no difícil não sobe", nivelDaGramatica(N, [...r("A1", 2, 3), ...r("A2", 2, 3), ...r("B1", 5, 0)]), "abaixo de A1");
ok("não sei não desconta", nivelDaGramatica(N, [...r("A1", 3, 0, 2, 2), ...r("A2", 0, 0, 2, 5), ...r("B1", 0, 0, 2, 5)]), "A1");
ok("com três opções, o erro desconta metade", nivelDaGramatica(N, [...r("A1", 4, 1, 3), ...r("A2", 2, 3, 3), ...r("B1", 0, 5, 3)]), "A1");

// quem chuta tudo: a chance de sair com B1 fica abaixo de 3%
let sorte = 1, b1 = 0;
const dado = () => (sorte = (sorte * 48271) % 2147483647) / 2147483647;
for (let k = 0; k < 20000; k++) if (nivelDaGramatica(N, N.flatMap((nivel) => Array.from({ length: POR_NIVEL }, () => ({ nivel, certo: dado() < 0.5, opcoes: 2 })))) === "B1") b1++;
if (b1 / 20000 > 0.03) { falhas++; console.log(`FALHOU o chute chega a B1 em ${(b1 / 200).toFixed(1)}% das vezes`); }

// toda língua mede pelo menos do A1 ao B1, e nenhuma promete um nível que não tem perguntas
for (const l of ["en", "es", "fr", "de", "ja"]) {
  const c = JSON.parse(readFileSync(new URL(`../../../../conteudo/${l}/pratica/contrastes.json`, import.meta.url), "utf8"));
  const quantos = (n) => c.filter((p) => p.nivel === n).length;
  const medidos = niveisMedidos(["A1", "A2", "B1", "B2"], quantos);
  ok(`${l}: níveis medidos`, medidos.join(" "), "A1 A2 B1");
}
console.log(falhas ? `${falhas} falhas` : "nivelamento: tudo certo");
process.exit(falhas ? 1 : 0);
