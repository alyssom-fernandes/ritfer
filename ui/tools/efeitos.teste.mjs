// Ritfer: nenhum $effect pode ler o estado que ele mesmo escreve.
// O que ele escreve o acorda de novo: na melhor hipótese refaz o trabalho; na pior, desfaz o que a pessoa
// acabou de tocar e trava a tela ("effect_update_depth_exceeded"). Foi o que aconteceu com a pergunta de
// pôr as frases na ordem (22/12/2026). Conserto: calcular numa variável local e só então atribuir.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node ui/tools/efeitos.teste.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname, "..", "src");
/** param sozinhos: a própria escrita desliga a condição que levou a ela */
const PARAM = {
  "lib/NovoCartao.svelte:erro": "limpa o aviso, e limpo não entra mais",
  "telas/Estudo.svelte:fimSessao": "só escreve enquanto está vazio",
  "telas/Relatorios.svelte:picoQuantos": "só escreve enquanto está vazio",
};
/** rodam depois do efeito: o que leem não o acorda */
const DEPOIS = ["untrack(", "setTimeout(", "setInterval(", "requestAnimationFrame(", ".then(", "addEventListener(", "camada(", "IntersectionObserver(", "ResizeObserver(", "MutationObserver("];

/** onde fecha o parêntese, colchete ou chave aberto em `i` */
export function fecha(s, i) {
  let n = 0, q = null;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (q) { if (c === "\\") k++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && s[k + 1] === "/") { k = s.indexOf("\n", k); if (k < 0) return s.length; continue; }
    if (c === "/" && s[k + 1] === "*") { k = s.indexOf("*/", k) + 1; continue; }
    if ("({[".includes(c)) n++;
    if (")}]".includes(c) && !--n) return k;
  }
  return s.length;
}

/** estados que um efeito lê e escreve: [linha, nome] */
export function presos(s) {
  const estados = new Set([...s.matchAll(/\blet\s+([\w$]+)(?:\s*:[^=;]+)?\s*=\s*\$(?:state|bindable)\b/g)].map((m) => m[1])), achados = [];
  for (const m of s.matchAll(/\$effect(?:\.pre)?\(/g)) {
    const ini = m.index + m[0].length - 1;
    let b = s.slice(ini + 1, fecha(s, ini));
    for (const t of DEPOIS) for (let k; (k = b.indexOf(t)) >= 0;) b = b.slice(0, k) + " " + b.slice(fecha(b, k + t.length - 1) + 1);
    b = b.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    // o nome dentro de aspas ("../lib/pratica/nivel") não é leitura
    b = b.replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
    for (const v of estados) {
      const n = v.replace(/\$/g, "\\$");
      if (!new RegExp(`(?<![\\w$.])${n}\\s*(?:=(?!=)|[+\\-*/|&?]{1,2}=|\\+\\+|--)|(?:\\+\\+|--)${n}\\b`).test(b)) continue;
      const resto = b.replace(new RegExp(`(?<![\\w$.])${n}\\s*=(?!=)`, "g"), " ");
      if (new RegExp(`(?<![\\w$.'"-])${n}(?![\\w$]|\\s*:)`).test(resto)) achados.push([s.slice(0, m.index).split("\n").length, v]);
    }
  }
  return achados;
}

/** Botões que fecham a folha e só depois leem o que ela mostrava: `{@const b = aberto}` já vale nulo ali, e o botão
 *  não faz nada (foi o "Novo baralho" dentro de outro, em 23/12/2026). Devolve [linha, nome]. */
export function leDepoisDeFechar(s) {
  const nomes = new Map(); // o que cai junto quando a origem vira nula
  for (const m of s.matchAll(/\{@const\s+([\w$]+)\s*=\s*([\w$]+)\s*\}/g)) nomes.set(m[2], [...(nomes.get(m[2]) ?? [m[2]]), m[1]]);
  const achados = [];
  for (const m of s.matchAll(/=\{(?:async\s*)?\([^)]*\)\s*=>\s*\{/g)) {
    const ini = m.index + m[0].length - 1, corpo = s.slice(ini, fecha(s, ini));
    for (const z of corpo.matchAll(/(?<![\w$.])([\w$]+)\s*=\s*(?:null|undefined)\s*;/g)) for (const v of nomes.get(z[1]) ?? []) {
      if (new RegExp(`(?<![\\w$.])${v.replace(/\$/g, "\\$")}\\.`).test(corpo.slice(z.index + z[0].length))) achados.push([s.slice(0, m.index).split("\n").length, v]);
    }
  }
  return achados;
}

let ruim = 0, efeitos = 0;
const confere = (nome, ok, d = "") => { if (!ok) { ruim++; console.log("RUIM " + nome + (d ? ": " + d : "")); } };
// o detector enxerga o defeito que o fez nascer, e não reclama do conserto
const antes = `let pilha = $state([]); $effect(() => { do { pilha = mexe(x); } while (pilha.every((k) => k)); });`;
const depois = `let pilha = $state([]); $effect(() => { let nova; do { nova = mexe(x); } while (nova.every((k) => k)); pilha = nova; });`;
confere("vê o laço", presos(antes).length === 1); confere("aceita o conserto", presos(depois).length === 0);
confere("o que roda depois não conta", presos(`let s = $state(0); $effect(() => { s = 0; const t = setInterval(() => s++, 1000); });`).length === 0);

confere("vê o botão que fecha antes de ler", leDepoisDeFechar(`{@const b = aberto}<button onclick={() => { aberto = null; onde = caminho(b.id); }}>`).length === 1);
confere("aceita ler antes de fechar", leDepoisDeFechar(`{@const b = aberto}<button onclick={() => { onde = caminho(b.id); aberto = null; }}>`).length === 0);

const usados = new Set();
const anda = (d, rel = "") => {
  for (const f of readdirSync(d, { withFileTypes: true })) {
    if (f.isDirectory()) { anda(join(d, f.name), rel + f.name + "/"); continue; }
    if (!/\.svelte(\.ts)?$/.test(f.name)) continue;
    const s = readFileSync(join(d, f.name), "utf8"); efeitos += (s.match(/\$effect(?:\.pre)?\(/g) ?? []).length;
    for (const [linha, v] of leDepoisDeFechar(s)) confere(`${rel}${f.name}:${linha}`, false, `o botão fecha a folha e depois lê "${v}", que já é nulo`);
    for (const [linha, v] of presos(s)) {
      const k = rel + f.name + ":" + v;
      if (PARAM[k]) usados.add(k); else confere(`${rel}${f.name}:${linha}`, false, `o efeito lê e escreve "${v}"`);
    }
  }
};
anda(raiz);
for (const k of Object.keys(PARAM)) confere("exceção sem uso", usados.has(k), k);
console.log(ruim ? `${ruim} problemas` : `ok: ${efeitos} efeitos, nenhum lê o que escreve`);
process.exit(ruim ? 1 : 0);
