// Ritfer: o voltar com um histórico de mentira, em que o popstate demora como no Safari.
// Uso: node src/lib/voltar.teste.mjs [outro voltar.ts]
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { pathToFileURL } from "node:url";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** o histórico do navegador: uma lista de entradas e onde se está; cada go() chega `demora` ms depois */
const pilha = { estados: [null], onde: 0, demora: 5, saiu: false, ouvintes: [], pedidos: 0, surdo: false };
globalThis.window = globalThis;
globalThis.history = {
  get state() { return pilha.estados[pilha.onde]; },
  replaceState(s) { pilha.estados[pilha.onde] = s; },
  pushState(s) { pilha.estados.length = pilha.onde + 1; pilha.estados.push(s); pilha.onde++; },
  go(n) { pilha.pedidos++; if (pilha.surdo) return;
    // o Safari junta num popstate só os voltares pedidos quase ao mesmo tempo
    if (pilha.junta) { pilha.soma = (pilha.soma ?? 0) + n; if (pilha.soma === n) setTimeout(() => { pilha.onde += pilha.soma; pilha.soma = 0; pilha.ouvintes.forEach((f) => f()); }, pilha.demora); return; } setTimeout(() => { if (pilha.onde + n < 0) { pilha.saiu = true; return; } pilha.onde += n; pilha.ouvintes.forEach((f) => f()); }, pilha.demora); },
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

// uma página pesada: o voltar leva 1,8 s para chegar. Pedido duas vezes, sairia do app
pilha.demora = 1800; pilha.pedidos = 0;
const f = abrir("f");
await espera(30);
quer("duas camadas de novo", pilha.onde, 2);
f();
await espera(4200);
quer("um pedido só, por mais que demore", pilha.pedidos, 1);
quer("a de baixo continua aberta", `${pilha.onde} ${fechou.join()}`, "1 e");

// o navegador ignora o pedido: não se insiste para sempre, e a camada seguinte volta a acertar
pilha.surdo = true; pilha.pedidos = 0;
const g = abrir("g");
await espera(30);
g();
await espera(6600);
quer("quem ignora não recebe pedido atrás de pedido", pilha.pedidos, 1);
pilha.surdo = false; pilha.demora = 5;
const h = abrir("h"); await espera(30); h(); await espera(60);
quer("e a próxima acerta a conta", pilha.onde, 1);

// uma folha se fecha e abre o estudo; a pessoa volta antes de o nosso voltar chegar, e o Safari junta os dois
pilha.junta = true; pilha.demora = 40; fechou.length = 0;
const folha = abrir("folha"); await espera(30);
folha(); await espera(10); abrir("estudo"); history.go(-1); await espera(120);
quer("o voltar da pessoa não se perde no nosso", fechou.join(), "estudo");
quer("e a conta do histórico fica certa", pilha.onde, 1);

console.log(`${certas} de ${certas + erradas} certas`);
process.exit(erradas ? 1 : 0);
