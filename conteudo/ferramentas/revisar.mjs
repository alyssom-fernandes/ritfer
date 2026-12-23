// Ritfer: ler e corrigir os textos de uma língua sem abrir o JSON.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/revisar.mjs es ver w1-a1          mostra os textos do arquivo, frase a frase
//   node conteudo/ferramentas/revisar.mjs es ver pedir-comida-a1-06    ou um texto só
//   node conteudo/ferramentas/revisar.mjs es trocar CORRECOES.tsv      aplica as trocas
//
// Cada linha de CORRECOES.tsv é  id <TAB> campo <TAB> valor. Campos (os números são os que "ver" mostra):
//   t3  a frase 3 na língua            p3  a tradução dela
//   k2  a palavra-chave 2: "palavra = tradução"   +k  mais uma   -k2  tira a 2
//   q1  a pergunta 1     o1.2  a opção 2 da pergunta 1    c1  a certa (número da opção)    n1  a frase que prova
//   titulo, titulo_pt, lugar, nivel    voz.Camila  f ou m
//   +t3  frase nova depois da 3, no mesmo parágrafo: "frase = tradução"      -t3  tira a frase 3
// As frases novas e as tiradas entram depois das outras trocas do mesmo texto, e as provas (n) acompanham.
// Linha vazia ou que começa com # não conta. Nada é gravado se uma linha estiver errada.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONTEUDO } from "./conferir.mjs";

const [lingua, acao, alvo] = process.argv.slice(2);
if (!lingua || !["ver", "trocar"].includes(acao) || !alvo) { console.error("uso: revisar.mjs LÍNGUA ver ARQUIVO|ID  ou  revisar.mjs LÍNGUA trocar CORRECOES.tsv"); process.exit(2); }
const pasta = join(CONTEUDO, lingua, "textos");
const arquivos = readdirSync(pasta).filter((f) => f.endsWith(".json")).map((f) => ({ f, l: JSON.parse(readFileSync(join(pasta, f), "utf8")) }));

if (acao === "ver") {
  const nome = alvo.replace(/\.json$/, "");
  const l = arquivos.flatMap((a) => (a.f === nome + ".json" ? a.l : a.l.filter((x) => x.id === nome)));
  if (!l.length) { console.error("não achei", alvo); process.exit(1); }
  for (const x of l) {
    console.log(`\n=== ${x.id} | ${x.genero} | ${x.lugar || "sem lugar"} | ${x.titulo} = ${x.titulo_pt}${Object.keys(x.vozes ?? {}).length ? " | " + Object.entries(x.vozes).map((v) => v.join(":")).join(" ") : ""}`);
    let n = 0;
    for (const p of x.paragrafos) { p.f.forEach(([t, pt], i) => console.log(`${n++}${i ? "" : p.q ? ` ${p.q}:` : " ¶"} ${t} = ${pt}`)); }
    console.log("k " + x.palavras.map((w, i) => `${i + 1} ${w.t} = ${w.pt}`).join("; "));
    x.perguntas.forEach((q, i) => console.log(`q${i + 1} ${q.q} ${q.o.map((o, k) => `${k === q.c ? "*" : ""}${k + 1} ${o}`).join(" / ")} [n${q.onde}]`));
  }
} else {
  const porId = new Map(arquivos.flatMap((a) => a.l.map((x) => [x.id, { x, a }])));
  const erros = [], mexidos = new Set(), depois = [];
  let feitas = 0;
  const linhas = readFileSync(alvo, "utf8").replace(/^\ufeff/, "").split(/\r?\n/);
  const par = (v) => { const i = v.indexOf(" = "); return i < 1 ? null : [v.slice(0, i).trim(), v.slice(i + 3).trim()]; };
  const frase = (x, n) => { let k = 0; for (const p of x.paragrafos) for (let i = 0; i < p.f.length; i++) if (k++ === n) return { p, i }; return null; };
  linhas.forEach((linha, i) => {
    if (!linha.trim() || linha.startsWith("#")) return;
    const [id, campo, ...r] = linha.split("\t"), v = r.join("\t").trim(), e = (m) => erros.push(`linha ${i + 1} (${id} ${campo}): ${m}`);
    const alvoX = porId.get(id); if (!alvoX) return e("texto não existe");
    const { x, a } = alvoX, m = /^([+-]?)([a-z_]+)\.?(\w[\p{L}\w ]*)?(?:\.(\d))?$/u.exec(campo ?? "");
    const num = /^([+-]?)([tpkqocn])(\d*)(?:\.(\d))?$/.exec(campo ?? "");
    feitas++; mexidos.add(a);
    if (["titulo", "titulo_pt", "lugar", "nivel"].includes(campo)) { if (!v) return e("vazio"); x[campo] = v; return; }
    if (campo?.startsWith("voz.")) { if (!/^[fm]$/.test(v)) return e("f ou m"); x.vozes[campo.slice(4)] = v; return; }
    if (!num || !m) return e("campo desconhecido");
    const [, sinal, letra, n, sub] = num, k = Number(n);
    if (letra === "t" && sinal) { if (!frase(x, k)) return e("frase não existe"); const novo = sinal === "+" ? par(v) : true; if (!novo) return e('falta " = "'); depois.push({ x, k, sinal, novo }); return; }
    if (letra === "k" && sinal === "+") { const w = par(v); if (!w) return e('falta " = "'); x.palavras.push({ t: w[0], pt: w[1] }); return; }
    if (letra === "k") { if (!x.palavras[k - 1]) return e("palavra não existe"); if (sinal === "-") { x.palavras[k - 1] = null; return; } const w = par(v); if (!w) return e('falta " = "'); x.palavras[k - 1] = { t: w[0], pt: w[1] }; return; }
    if (!v) return e("vazio");
    if (letra === "t" || letra === "p") { const f = frase(x, k); if (!f) return e("frase não existe"); f.p.f[f.i][letra === "t" ? 0 : 1] = v; return; }
    const q = x.perguntas[k - 1]; if (!q) return e("pergunta não existe");
    if (letra === "q") q.q = v;
    else if (letra === "o") { if (!q.o[sub - 1]) return e("opção não existe"); q.o[sub - 1] = v; }
    else if (letra === "c") { if (!q.o[v - 1]) return e("opção não existe"); q.c = v - 1; }
    else if (letra === "n") { if (!frase(x, Number(v))) return e("frase não existe"); q.onde = Number(v); }
  });
  // de trás para a frente: os números continuam valendo
  for (const { x, k, sinal, novo } of depois.sort((a, b) => b.k - a.k)) {
    const { p, i } = frase(x, k);
    if (sinal === "+") p.f.splice(i + 1, 0, novo); else p.f.splice(i, 1);
    for (const q of x.perguntas) {
      if (sinal === "-" && q.onde === k) erros.push(`${x.id}: a frase ${k} saiu e era a prova de uma pergunta; troque o n dela na mesma lista`);
      if (q.onde > k) q.onde += sinal === "+" ? 1 : -1;
    }
    x.paragrafos = x.paragrafos.filter((y) => y.f.length);
  }
  if (erros.length) { console.error(erros.join("\n") + "\nnada foi gravado"); process.exit(1); }
  for (const a of mexidos) { for (const x of a.l) x.palavras = x.palavras.filter(Boolean); writeFileSync(join(pasta, a.f), JSON.stringify(a.l, null, 1) + "\n"); }
  console.log(`${feitas} trocas em ${[...mexidos].map((a) => a.f).join(", ")}`);
}
