// Ritfer: monta os baralhos prontos (conteudo/materias) para o app: um índice pequeno e um arquivo por baralho,
// com as imagens dentro, baixado só quando a pessoa pede. O formato está em docs/baralhos-prontos.md.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/montar-baralhos.mjs [--saida PASTA]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { conferir, semLacuna, semMarcas } from "./conferir-baralhos.mjs";

const RAIZ = join(import.meta.dirname, "..", "materias"), k = process.argv.indexOf("--saida");
const SAIDA = k > 0 ? process.argv[k + 1] : join(import.meta.dirname, "..", "..", "ui", "public", "baralhos");
/** as que se usam mais vêm primeiro; o que não está aqui vai para o fim, em ordem de nome */
const ORDEM = ["constituicao", "codigo-de-transito", "corpo-humano", "capitais", "bandeiras", "formulas", "elementos", "estados-do-brasil", "placas-de-transito", "celula", "quadros-famosos", "notas-musicais"];
const lugar = (id) => { const n = ORDEM.indexOf(id); return n < 0 ? ORDEM.length : n; };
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
  const texto = JSON.stringify({ id, nome: b.nome, fontes: b.fontes, creditos, cartoes: b.cartoes, midia });
  const arquivo = `${id}-${createHash("sha256").update(texto).digest("hex").slice(0, 12)}.json`;
  const a = b.cartoes.find((c) => c.k === b.amostra) ?? b.cartoes[0], capa = b.capa ? join(pasta, b.capa) : null;
  indice.push({
    id, nome: b.nome, resumo: b.resumo, area: b.area, cartoes: r.cartoes, bytes: Buffer.byteLength(texto), arquivo,
    assuntos: [...new Set(b.cartoes.map((c) => c.a).filter(Boolean))],
    amostra: { frente: semMarcas(a.tipo === "lacuna" ? a.texto.replace(/\{\{c1::[\s\S]*?\}\}/g, "___") : a.frente ?? a.cabecalho ?? ""), verso: semMarcas(a.tipo === "lacuna" ? semLacuna(/\{\{c1::([\s\S]*?)(?:::[\s\S]*?)?\}\}/.exec(a.texto)?.[1] ?? "") : a.verso ?? "") },
    ...(capa ? { capa: `data:${TIPO_DE[b.capa.split(".").pop()]};base64,${readFileSync(capa).toString("base64")}` } : {}),
    fontes: b.fontes, licencas: Object.entries(Object.groupBy(creditos, (c) => c.licenca)).map(([l, x]) => [l, x.length]),
    texto,
  });
}
if (process.exitCode) process.exit(1);
indice.sort((a, b) => lugar(a.id) - lugar(b.id) || a.nome.localeCompare(b.nome, "pt-BR"));
rmSync(SAIDA, { recursive: true, force: true }); mkdirSync(SAIDA, { recursive: true });
for (const { texto, arquivo } of indice) writeFileSync(join(SAIDA, arquivo), texto);
const pequeno = JSON.stringify({ formato: 1, baralhos: indice.map(({ texto, ...x }) => x) });
writeFileSync(join(SAIDA, "indice.json"), pequeno);
console.log(`${indice.length} baralhos, ${indice.reduce((s, x) => s + x.cartoes, 0)} cartões, ${(indice.reduce((s, x) => s + x.bytes, 0) / 1048576).toFixed(1)} MB; índice com ${Math.round(pequeno.length / 1024)} KB`);
