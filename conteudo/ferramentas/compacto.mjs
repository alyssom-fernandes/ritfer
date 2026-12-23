// Ritfer: monta os JSON da prática de uma língua a partir de listas curtas, que gastam menos para escrever.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/compacto.mjs es PASTA
//
// PASTA tem contrastes.mjs, dialogos.mjs, situacoes.mjs, sistema.mjs, perguntas.mjs e proprios.mjs (os que
// houver), nas formas abaixo; sai em conteudo/<língua>/pratica e proprios. Se houver leituras.mjs (o que a voz lê no
// japonês) ou completar.mjs (campos fora destas formas), eles rodam no fim. Serve só para a primeira escrita:
// depois de revisados, a fonte são os JSON. Em toda lista de opções a certa vem primeiro, e a posição na
// tela é sorteada aqui, com semente fixa, sem deixar padrão.
//
//   contrastes  [id, nível, título, regra, errado, certo, [[frase com ___, tradução, [certa, erradas...], explicação] x 8]]
//   dialogos    [id, nível, capacidade, título, papel de quem estuda, {A: [nome, "f"], B: [nome, "m"]},
//                 [[quem, fala, tradução]...], [[tipo, pergunta, [certa, erradas...], nº da fala que prova] x 2]]
//   situacoes   [id, nível, capacidade, título, voz, papel, {a: [fala, tradução, resto]...}]
//                 resto: "fim", ou [[texto, tradução, vai, forma melhor?, motivo?]...], ou {pede, aceita, recusa, modelo, vai}
//   sistema     export const transformar = [[padrão, nível, frase, o que fazer, [respostas]]...]
//               export const corrigir = [[padrão, nível, frase errada, [respostas], explicação]...]
//               export const natural = [[nível, a certa, a errada, explicação]...]
//   perguntas   [nível, capacidade, pergunta, tradução, ajuda, modelo]
//   proprios    { ex: { titulo, motor, frente, como, itens } }; cada item conforme o motor:
//     escolha   [nível, palavra ou "?pergunta em português" ou "", frase ou "", tradução, [certa, erradas...], explicação, par?]
//     duplo     [nível, frase com ___, tradução, [certa, outra], [motivo certo, outros...], explicação]
//     pares     [id, título, dica, [[a, b]..., [a, b, "controle"]]]
//     tocar     [nível, palavra, "par|*te|s" (as de * são as certas), tradução, explicação, frase?]
//     montar    [nível, tradução, "peça|peça|peça", [respostas], explicação, frase de partida?]
//   Um item pode usar outro motor: {motor: "escolha", item: [...]}.
//
// Nas respostas, {um|dois} aceita as duas formas, e {um|} também a falta dela. No inglês, {'m} vira 'm e am.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { CONTEUDO } from "./conferir.mjs";

const [lingua, pasta] = process.argv.slice(2);
if (!lingua || !pasta) { console.error("uso: compacto.mjs LÍNGUA PASTA"); process.exit(2); }
const ler = async (n) => { const f = resolve(pasta, n + ".mjs"); return existsSync(f) ? import(pathToFileURL(f).href) : null; };

let s = 20261222;
const acaso = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mistura = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(acaso() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const vez = {};
const sorteia = (o) => { const n = o.length; if (!vez[n]?.length) vez[n] = mistura([...Array(n).keys(), ...Array(n).keys()]); const c = vez[n].pop(), r = mistura(o.slice(1)); r.splice(c, 0, o[0]); return { o: r, c }; };
const INGLES = { "'m": "'m| am", "'s": "'s| is", "'re": "'re| are", "'ve": "'ve| have", "'ll": "'ll| will", "'d": "'d| would" };
const formas = (r) => { const m = /\{([^{}]*)\}/.exec(r); return m ? (INGLES[m[1]] ?? m[1]).split("|").flatMap((x) => formas(r.replace(m[0], () => x))) : [r.replace(/ {2,}/g, " ").replace(lingua === "fr" ? / ([.,])/g : / ([.,?!])/g, "$1").replace(/([¿¡]) +/g, "$1").trim().replace(/^([¿¡]*)(\p{Ll})/u, (_, x, y) => x + y.toUpperCase())]; };
const respostas = (l) => [...new Set(l.flatMap(formas))];
const grava = (onde, n, v) => {
  const p = join(CONTEUDO, lingua, onde); mkdirSync(p, { recursive: true });
  writeFileSync(join(p, n + ".json"), JSON.stringify(v, null, 1) + "\n");
  console.log(`${onde}/${n}:`, Array.isArray(v) ? v.length : v.itens ? v.itens.length : Object.values(v).map((x) => x.length).join(" + "));
};
const numera = {}; const num = (k) => String((numera[k] = (numera[k] ?? 0) + 1)).padStart(2, "0");

let m = await ler("contrastes");
if (m) grava("pratica", "contrastes", m.default.map(([id, nivel, titulo, regra, a, b, itens]) => ({ id, nivel, titulo, regra, contraste: [a, b], itens: itens.map(([f, pt, o, e]) => ({ f, pt, ...sorteia(o), e })) })));
m = await ler("dialogos");
if (m) grava("pratica", "dialogos", m.default.map(([id, nivel, capacidade, titulo, eu, p, falas, qs]) => ({
  id, nivel, capacidade, titulo, vozes: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v[1]])), nomes: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v[0]])), eu,
  falas: falas.map(([q, t, pt]) => ({ q, t, pt })), perguntas: qs.map(([tipo, q, o, onde]) => ({ tipo, q, ...sorteia(o), onde })),
})));
m = await ler("situacoes");
if (m) grava("pratica", "situacoes", m.default.map(([id, nivel, capacidade, titulo, voz, papel, nos]) => ({
  id, nivel, capacidade, titulo, voz, papel, inicio: Object.keys(nos)[0],
  nos: Object.fromEntries(Object.entries(nos).map(([k, [t, pt, r]]) => [k, { t, pt, ...(r === "fim" ? { fim: true } : Array.isArray(r) ? { opcoes: mistura(r).map(([ot, opt, vai, quase, motivo]) => ({ t: ot, pt: opt, vai, ...(quase ? { quase, motivo } : {}) })) } : { livre: r }) }])),
})));
m = await ler("sistema");
if (m) grava("pratica", "sistema", {
  transformar: m.transformar.map(([padrao, nivel, f, pede, r]) => ({ id: `t-${padrao}-${+num("t" + padrao)}`, nivel, f, pede, r: respostas(r), padrao })),
  corrigir: m.corrigir.map(([padrao, nivel, f, r, e]) => ({ id: `c-${padrao}-${+num("c" + padrao)}`, nivel, f, r: respostas(r), padrao, e })),
  natural: m.natural.map(([nivel, certa, errada, e], i) => { const c = i % 2 ? "b" : "a"; return { id: `n-${num("n")}`, nivel, a: c === "a" ? certa : errada, b: c === "a" ? errada : certa, c, e }; }),
});
m = await ler("perguntas");
if (m) grava("pratica", "perguntas", m.default.map(([nivel, capacidade, t, pt, ajuda, modelo]) => ({ id: "f" + num("f"), nivel, capacidade, t, pt, ajuda, modelo })));
m = await ler("proprios");
if (m) for (const [ex, p] of Object.entries(m.default)) {
  const { itens, ...ficha } = p, sigla = ex.split("-").map((w) => w[0]).join("").slice(0, 3) + ex.length;
  const item = (x, motor) => {
    const id = `${sigla}-${num(ex)}`;
    if (motor === "escolha") { const [nivel, alvo, f, pt, o, e, par] = x; return { id, nivel, ...(alvo.startsWith("?") ? { pergunta: alvo.slice(1) } : alvo ? { palavra: alvo } : {}), ...(f ? { f } : {}), pt, ...sorteia(o), e, ...(par ? { par } : {}) }; }
    if (motor === "duplo") { const [nivel, f, pt, o, o2, e] = x, a = sorteia(o), b = sorteia(o2); return { id, nivel, f, pt, ...a, o2: b.o, c2: b.c, e }; }
    if (motor === "pares") { const [nome, titulo, dica, pares] = x; return { id: nome, titulo, dica, pares }; }
    if (motor === "tocar") { const [nivel, palavra, partes, pt, e, f] = x, l = partes.split("|"); return { id, nivel, ...(palavra ? { palavra } : {}), ...(f ? { f } : {}), partes: l.map((y) => y.replace("*", "")), certas: l.flatMap((y, i) => (y.includes("*") ? [i] : [])), pt, e }; }
    if (motor === "montar") { const [nivel, pt, pecas, r, e, f] = x; return { id, nivel, pt, ...(f ? { f } : {}), pecas: mistura(pecas.split("|").map((y) => y.trim())), r: respostas(r), e }; }
    throw new Error(`motor ${motor} não tem forma compacta`);
  };
  grava("proprios", ex, { ex, ...ficha, itens: itens.map((x) => (Array.isArray(x) ? item(x, p.motor) : { ...item(x.item, x.motor), motor: x.motor })) });
}
for (const depois of ["leituras.mjs", "completar.mjs"]) { const f = resolve(pasta, depois); if (existsSync(f)) spawnSync(process.execPath, [f], { stdio: "inherit" }); }
