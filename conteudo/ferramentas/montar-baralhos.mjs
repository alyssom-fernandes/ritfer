// Ritfer: monta os baralhos prontos (conteudo/materias) para o app: um índice pequeno e um arquivo por baralho,
// com as imagens dentro, baixado só quando a pessoa pede. O formato está em docs/baralhos-prontos.md.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/montar-baralhos.mjs [--saida PASTA]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { conferir, rende, semLacuna, semMarcas } from "./conferir-baralhos.mjs";

const RAIZ = join(import.meta.dirname, "..", "materias"), k = process.argv.indexOf("--saida");
const SAIDA = k > 0 ? process.argv[k + 1] : join(import.meta.dirname, "..", "..", "ui", "public", "baralhos");
/** a vitrine mistura desenho e texto, para nenhuma linha ficar só de letras; o que não está aqui vai para o fim */
const ORDEM = ["corpo-humano", "constituicao", "bandeiras", "codigo-de-transito", "capitais", "celula", "formulas", "placas-de-transito", "quadros-famosos", "elementos", "notas-musicais", "estados-do-brasil"];
/** o que se digita na busca e não está no nome nem nos assuntos */
const BUSCA = {
  constituicao: "direito constitucional lei cf concurso oab enem", "codigo-de-transito": "ctb cnh detran habilitação carteira direção lei",
  "corpo-humano": "anatomia medicina enfermagem fisiologia órgãos ossos enem", capitais: "países cidades mundo enem", bandeiras: "países mundo",
  formulas: "matemática física geometria trigonometria enem vestibular", elementos: "química tabela periódica enem", "estados-do-brasil": "siglas uf capitais mapa",
  "placas-de-transito": "cnh detran habilitação sinalização carteira", celula: "citologia dna genética mitose meiose enem", "quadros-famosos": "pintura história da arte museu pintores",
  "notas-musicais": "música partitura teoria musical piano clave solfejo",
};
/** A prévia, que se vê antes de baixar: o cartão da vitrine, um com partes escondidas e um de cada assunto. */
function previa(b) {
  const l = [b.cartoes.find((c) => c.k === b.amostra) ?? b.cartoes[0]];
  const por = (c) => { if (c && l.length < 6 && !l.includes(c)) l.push(c); };
  por(b.cartoes.find((c) => c.tipo === "imagem"));
  const assuntos = [...new Set(b.cartoes.map((c) => c.a))].filter((a) => !l.some((c) => c.a === a));
  for (const a of assuntos) por(b.cartoes.find((c) => c.a === a));
  for (let i = 1; l.length < Math.min(6, b.cartoes.length); i++) por(b.cartoes[Math.floor((i * b.cartoes.length) / 7)] ?? b.cartoes[i]);
  return l;
}
const lugar = (id) => { const n = ORDEM.indexOf(id); return n < 0 ? ORDEM.length : n; };
const COMMONS = /commons\.wikimedia\.org/;
const TIPO_DE = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

const indice = [];
for (const id of readdirSync(RAIZ, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const r = conferir(id);
  if (r.erros.length) { console.log(`FALHOU ${id}: ${r.erros.length} erros (node conteudo/ferramentas/conferir-baralhos.mjs ${id})`); process.exitCode = 1; continue; }
  const pasta = join(RAIZ, id), b = JSON.parse(readFileSync(join(pasta, "baralho.json"), "utf8"));
  const registro = existsSync(join(pasta, "midia.json")) ? JSON.parse(readFileSync(join(pasta, "midia.json"), "utf8")) : [];
  // CC BY e CC BY-SA pedem o crédito junto da obra: ele vai dentro do cartão, e sai com ele num .apkg
  const midia = Object.fromEntries(registro.map((m) => [m.arquivo, { d: readFileSync(join(pasta, "midia", m.arquivo)).toString("base64"), ...(/^CC BY/.test(m.licenca) ? { c: `${m.autor}, ${m.licenca}` } : {}) }]));
  const creditos = registro.map((m) => ({ titulo: m.titulo, autor: m.autor, licenca: m.licenca, licenca_url: m.licenca_url, origem: m.origem, mudou: m.mudou }));
  // das imagens do Commons, uma linha por licença, contada no registro de cada uma
  const doCommons = Object.entries(Object.groupBy(registro.filter((m) => COMMONS.test(m.origem)), (m) => m.licenca)).sort((x, y) => y[1].length - x[1].length);
  const fontes = [...b.fontes.filter((f) => !COMMONS.test(f.url)), ...doCommons.map(([licenca, l]) => ({ nome: `Wikimedia Commons, ${l.length} ${l.length === 1 ? "imagem" : "imagens"}`, url: l.length === 1 ? l[0].origem : "https://commons.wikimedia.org/", licenca, em: l[0].em }))];
  const texto = JSON.stringify({ id, nome: b.nome, fontes, creditos, cartoes: b.cartoes, midia });
  const nomeDe = (t, fim) => `${id}-${createHash("sha256").update(t).digest("hex").slice(0, 12)}${fim}.json`, arquivo = nomeDe(texto, "");
  const poucos = previa(b), textoPrevia = JSON.stringify({ cartoes: poucos, midia: Object.fromEntries(poucos.filter((c) => c.imagem).map((c) => [c.imagem, midia[c.imagem]])) });
  const a = b.cartoes.find((c) => c.k === b.amostra) ?? b.cartoes[0], capa = b.capa ? join(pasta, b.capa) : null;
  indice.push({
    id, nome: b.nome, resumo: b.resumo, area: b.area, busca: BUSCA[id] ?? "", notas: b.cartoes.length, cartoes: r.cartoes, bytes: Buffer.byteLength(texto), arquivo, previa: nomeDe(textoPrevia, ".previa"),
    ...(creditos.length ? { creditos: nomeDe(JSON.stringify(creditos), ".creditos") } : {}),
    assuntos: Object.entries(Object.groupBy(b.cartoes.filter((c) => c.a), (c) => c.a)).map(([nome, l]) => ({ nome, cartoes: l.reduce((s, c) => s + rende(c), 0) })),
    amostra: { frente: semMarcas(a.tipo === "lacuna" ? a.texto.replace(/\{\{c1::[\s\S]*?\}\}/g, "___") : a.frente ?? a.cabecalho ?? ""), verso: semMarcas(a.tipo === "lacuna" ? semLacuna(/\{\{c1::([\s\S]*?)(?:::[\s\S]*?)?\}\}/.exec(a.texto)?.[1] ?? "") : a.verso ?? "") },
    ...(capa ? { capa: `data:${TIPO_DE[b.capa.split(".").pop()]};base64,${readFileSync(capa).toString("base64")}` } : {}),
    fontes,
    texto, textoPrevia, textoCreditos: JSON.stringify(creditos),
  });
}
if (process.exitCode) process.exit(1);
indice.sort((a, b) => lugar(a.id) - lugar(b.id) || a.nome.localeCompare(b.nome, "pt-BR"));
rmSync(SAIDA, { recursive: true, force: true }); mkdirSync(SAIDA, { recursive: true });
for (const x of indice) { writeFileSync(join(SAIDA, x.arquivo), x.texto); writeFileSync(join(SAIDA, x.previa), x.textoPrevia); if (x.creditos) writeFileSync(join(SAIDA, x.creditos), x.textoCreditos); }
const pequeno = JSON.stringify({ formato: 1, baralhos: indice.map(({ texto, textoPrevia, textoCreditos, ...x }) => x) });
writeFileSync(join(SAIDA, "indice.json"), pequeno);
console.log(`${indice.length} baralhos, ${indice.reduce((s, x) => s + x.cartoes, 0)} cartões, ${(indice.reduce((s, x) => s + x.bytes, 0) / 1048576).toFixed(1)} MB; índice com ${Math.round(pequeno.length / 1024)} KB`);
