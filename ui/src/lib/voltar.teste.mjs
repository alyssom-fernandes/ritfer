// Ritfer: o voltar com um histórico de mentira, em que o popstate demora como no Safari.
// Uso: node src/lib/voltar.teste.mjs [outro voltar.ts]
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { pathToFileURL } from "node:url";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** o histórico do navegador: uma lista de entradas e onde se está; cada go() chega `demora` ms depois */
const pilha = { estados: [null], onde: 0, demora: 5, saiu: false, ouvintes: [] };
globalThis.window = globalThis;
globalThis.history = {
  get state() { return pilha.estados[pilha.onde]; },
  replaceState(s) { pilha.estados[pilha.onde] = s; },
  pushState(s) { pilha.estados.length = pilha.onde + 1; pilha.estados.push(s); pilha.onde++; },
  go(n) { setTimeout(() => { if (pilha.onde + n < 0) { pilha.saiu = true; return; } pilha.onde += n; pilha.ouvintes.forEach((f) => f()); }, pilha.demora); },
  scrollRestoration: "auto",
};
globalThis.addEventListener = (tipo, f) => { if (tipo === "popstate") pilha.ouvintes.push(f); };

const { camada } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "./voltar.ts");
let certas = 0, erradas = 0;
const quer = (oque, tem, esperado) => { if (tem === esperado) certas++; else { erradas++; console.log(`ERRADO ${oque}: ${tem}, esperava ${esperado}`); } };

// abrir e fechar: uma entrada por camada, e nada fecha sozinho
const fechou = [];
const abrir = (nome) => camada(() => fechou.push(nome));
const a = abrir("a"), b = abrir("b"), c = abrir("c");
await espera(30);
quer("três camadas, três entradas", pilha.onde, 3);
c();
await espera(30);
quer("fechar pela tela tira a entrada", pilha.onde, 2);

// perto do fim da espera do voltar anterior, outra folha fecha, e desta vez o navegador demora a responder
await espera(620);
pilha.demora = 160;
b();
await espera(700);
quer("um voltar só, mesmo com o navegador lento", pilha.onde, 1);
quer("a tela de baixo não se fecha sozinha", fechou.join(), "");
a();
await espera(900);
quer("sem nada aberto, na entrada do app", pilha.onde, 0);
quer("não sai do app", pilha.saiu, false);

// o voltar do aparelho fecha a de cima, e só ela
pilha.demora = 5;
abrir("d"); abrir("e");
await espera(30);
history.go(-1);
await espera(30);
quer("o voltar do aparelho fecha a de cima", fechou.join(), "e");
quer("e deixa a de baixo", pilha.onde, 1);

console.log(`${certas} de ${certas + erradas} certas`);
process.exit(erradas ? 1 : 0);
