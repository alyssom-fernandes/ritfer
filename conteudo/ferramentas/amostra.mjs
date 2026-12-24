// Ritfer: sorteia 100 itens de uma língua, de todos os tipos, para uma banca julgar sem saber de onde vêm.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/amostra.mjs LINGUA [semente] [saida.md]
// A mesma semente dá sempre a mesma amostra. A régua: até 2 erros de língua e nenhum de sentido.
// Sai o texto para a banca e, ao lado, `<saida>.origem.json`, que diz de onde veio cada número.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ler, completar, RAIZ } from "./conferir.mjs";
import { alvoDoJapones, dicionarioDoApp } from "./montar-lingua.mjs";

const [lingua = "es", semente = "1", saida = `amostra-${lingua}-${semente}.md`] = process.argv.slice(2);
const d = ler(lingua);
/** sorteio que depende só da semente e do nome do item */
const sorte = (x) => createHash("sha256").update(semente + "|" + x).digest("hex");
const tira = (lista, n, id) => [...lista].map((x, i) => [sorte(id(x, i)), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, n).map((x) => x[1]);
const NUM = { textos: 22, contrastes: 11, dialogos: 11, situacoes: 7, transformar: 4, corrigir: 4, natural: 4, perguntas: 5, ditado: 9, proprios: 9, dicionario: 14 };
const itens = [];
const poe = (origem, linhas) => itens.push({ origem, texto: linhas.filter(Boolean).join("\n") });
const esc = (o, c) => o.map((x, i) => `${"abcde"[i] ?? i + 1}) ${x}`).join("  ") + `  [resposta: ${"abcde"[c] ?? c + 1}]`;

for (const t of tira(d.textos, NUM.textos, (x) => x.id)) {
  // três frases de um parágrafo ou duas falas seguidas, e uma das perguntas com a frase de onde sai a resposta
  const ps = t.paragrafos, i = parseInt(sorte("p" + t.id).slice(0, 6), 16) % ps.length, de = Math.max(0, Math.min(i, ps.length - 2)), corta = (p, n) => { const j = parseInt(sorte("f" + t.id).slice(0, 6), 16) % Math.max(1, p.f.length - n + 1); return { ...p, f: p.f.slice(j, j + n) }; };
  const trecho = ps[i].q ? ps.slice(de, de + 2).map((p) => corta(p, 2)) : [corta(ps[i], 3)];
  const nome = (p) => (p.q && p.q !== "n" ? `${t.nomes?.[p.q] ?? p.q}: ` : "");
  const q = t.perguntas[parseInt(sorte("q" + t.id).slice(0, 6), 16) % t.perguntas.length];
  poe(`texto ${t.id} parágrafo ${i + 1}`, [`Nível ${t.nivel}. "${t.titulo}" (${t.titulo_pt})`, ...trecho.map((p) => nome(p) + p.f.map((f) => f[0]).join(" ")), "PT: " + trecho.map((p) => nome(p) + p.f.map((f) => f[1]).join(" ")).join(" / "), `Pergunta: ${q.q}  ${esc(q.o, q.c)}`]);
}
for (const [c, x] of tira(d.contrastes.flatMap((c) => c.itens.map((x, i) => [c, x, i])), NUM.contrastes, ([c, , i]) => c.id + i)) poe(`contraste ${c.id}`, [`${x.f}  ${esc(x.o, x.c)}`, `Completa: ${completar(x.f, x.o[x.c])}`, `PT: ${x.pt}`, `Explicação: ${x.e}`]);
for (const g of tira(d.dialogos, NUM.dialogos, (x) => x.id)) { const i = parseInt(sorte("d" + g.id).slice(0, 6), 16) % Math.max(1, g.falas.length - 3), f = g.falas.slice(i, i + 4); poe(`diálogo ${g.id} fala ${i + 1}`, [`Diálogo, nível ${g.nivel}: ${g.titulo}`, ...f.map((x) => `${g.nomes[x.q] ?? x.q}: ${x.t}  (${x.pt})`)]); }
for (const [s, k, n] of tira(d.situacoes.flatMap((s) => Object.entries(s.nos).filter(([, n]) => n.opcoes || n.livre).map(([k, n]) => [s, k, n])), NUM.situacoes, ([s, k]) => s.id + k)) poe(`situação ${s.id} ${k}`, [`Situação, nível ${s.nivel}: ${s.papel}`, `A outra pessoa diz: ${n.t}  (${n.pt})`, ...(n.opcoes ?? []).map((o) => `- ${o.t}${o.pt ? `  (${o.pt})` : ""}${o.quase ? `  → avisa: diga assim: “${o.quase}” ${o.motivo ?? ""}` : "  → resposta boa"}`), n.livre && `Pedido: ${n.livre.pede}  Modelo: ${n.livre.modelo}`]);
for (const x of tira(d.sistema.transformar, NUM.transformar, (x) => x.id)) poe(`transformar ${x.id}`, [`${x.f}`, `Tarefa: ${x.pede}`, `Respostas aceitas: ${x.r.join(" | ")}`]);
for (const x of tira(d.sistema.corrigir, NUM.corrigir, (x) => x.id)) poe(`corrigir ${x.id}`, [`Frase com erro de propósito: ${x.f}`, `Correção: ${x.r.join(" | ")}`, `Explicação: ${x.e}`]);
for (const x of tira(d.sistema.natural, NUM.natural, (x) => x.id)) poe(`natural ${x.id}`, [`Qual é a natural?  a) ${x.a}  b) ${x.b}  [resposta: ${x.c}]`, `Explicação: ${x.e}`]);
for (const x of tira(d.perguntas, NUM.perguntas, (x) => x.id)) poe(`pergunta ${x.id}`, [`Pergunta para falar, nível ${x.nivel}: ${x.t}  (${x.pt})`, `Ajuda: ${x.ajuda}`, `Resposta modelo: ${x.modelo}`]);
for (const x of tira(d.ditado, NUM.ditado, (x) => x.id)) poe(`ditado ${x.id}`, [`Frase, nível ${x.nivel}: ${x.t}`, `PT: ${x.pt}`]);
for (const [p, x] of tira(d.proprios.flatMap((p) => p.itens.map((x) => [p, x])), NUM.proprios, ([p, x]) => p.ex + x.id)) {
  if (p.motor === "pares") poe(`próprio ${p.ex} ${x.id}`, [`Pares que mudam por um som só: ${x.pares.map((y) => y.slice(0, 2).join(" × ")).join(", ")}`, `Dica: ${x.dica}`]);
  else if ((x.motor ?? p.motor) === "escrita") poe(`próprio ${p.ex} ${x.id}`, [`${p.ex === "kana" ? `Letra: ${x.sinal}, som ${x.som}` : `Kanji: ${x.sinal}`}${x.sentido ? `, sentido "${x.sentido}"` : ""}`, x.palavra && `Palavra: ${x.palavra.t}${x.palavra.k ? `（${x.palavra.k}）` : ""} = ${x.palavra.pt ?? x.pt}`, x.leituras && `Leituras erradas de propósito: ${x.leituras.join(", ")}`, x.sentidos && `Sentidos errados de propósito: ${x.sentidos.join(", ")}`, x.f && `Frase: ${x.f}`, x.dica && `Dica: ${x.dica}`, x.e && `Explicação: ${x.e}`]);
  else poe(`próprio ${p.ex} ${x.id}`, [x.f && `Frase: ${x.f}`, x.palavra && `Palavra: ${x.palavra}`, x.situacao && `Situação: ${x.situacao}`, x.pergunta, x.o && esc(x.o, x.c), x.o2 && `Motivo: ${esc(x.o2, x.c2)}`, x.r && `Respostas aceitas: ${x.r.join(" | ")}`, x.partes && `Partes: ${x.partes.join("·")}  certas: ${x.certas.map((c) => x.partes[c] ?? c).join(", ")}`, x.pt && `PT: ${x.pt}`, x.e && `Explicação: ${x.e}`, x.par && `Para dizer "${x.par.pt}": ${x.par.t}. ${x.par.f ?? ""}`]);
}
const NOMES = { noun: "substantivo", verb: "verbo", adj: "adjetivo", adv: "advérbio", prep: "preposição", conj: "conjunção", pron: "pronome", det: "determinante", article: "artigo", intj: "interjeição", num: "numeral", name: "nome próprio", particle: "partícula", phrase: "expressão", contraction: "contração", prefix: "prefixo", suffix: "sufixo" };
const dic = join(RAIZ, "conteudo", lingua, "dados", "dicionario.json");
if (existsSync(dic)) {
  // como o app mostra: com as correções à mão, e só o que quem lê encontra ao tocar na palavra
  const D = dicionarioDoApp(JSON.parse(readFileSync(dic, "utf8")), d.correcoes, d.revisao), F = JSON.parse(readFileSync(join(RAIZ, "conteudo", lingua, "dados", "frequencia.json"), "utf8"));
  const LE = new Map(lingua === "ja" ? alvoDoJapones().map((x) => [x.w, x.le]) : []);
  const comuns = (Array.isArray(F) ? F : Object.keys(F)).slice(0, 5000).filter((w) => !D[w]?.depois && D[w]?.sentidos.some((s) => s.pt.length));
  for (const w of tira(comuns, NUM.dicionario, (x) => x)) poe(`dicionário ${w}`, [`Dicionário: ${D[w].t ?? w}${LE.has(w) && LE.get(w) !== w ? `（${LE.get(w)}）` : ""}`, ...D[w].sentidos.filter((s) => s.pt.length).map((s) => `- ${NOMES[s.classe] ?? s.classe}: ${s.pt.join(", ")}`)]);
}
// ordem misturada, para os tipos não virem em bloco
const ordem = itens.map((x) => [sorte("ordem" + x.origem), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
writeFileSync(saida, ordem.map((x, i) => `${i + 1}. ${x.texto}`).join("\n\n") + "\n");
writeFileSync(saida.replace(/\.md$/, "") + ".origem.json", JSON.stringify(ordem.map((x, i) => [i + 1, x.origem]), null, 0));
console.log(`${ordem.length} itens em ${saida}`);
