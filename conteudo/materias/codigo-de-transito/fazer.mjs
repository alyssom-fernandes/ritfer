// Ritfer: baralho "Código de Trânsito". Rodar: node conteudo/materias/codigo-de-transito/fazer.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
// Além dos trechos e perguntas de cartoes.txt, dois formatos próprios:
//   G|art|inciso|pergunta   → a resposta (gravidade) sai da própria lei
//   D|TERMO|trecho|Nome     → o trecho é conferido contra a definição do Anexo I
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artigos, limpa } from "../constituicao/lei.mjs";
import { baixar, citar, montar } from "../constituicao/montar.mjs";

const AQUI = import.meta.dirname, TMP = join(AQUI, "..", "..", "..", "dados", "nivel-mundial", "dev", "baralhos-textos");
const URL_LEI = "https://www2.camara.leg.br/legin/fed/lei/1997/lei-9503-23-setembro-1997-372348-normaatualizada-pl.html";
const EM = "2026-12-23";
mkdirSync(TMP, { recursive: true });
const txt = await baixar(URL_LEI, join(TMP, "ctb.htm"));
const A = artigos(txt, "ANEXO I"), linhas = readFileSync(txt, "utf8").split("\n").map(limpa);
const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const falhas = [], cartoes = [];
const anexo = linhas.slice(linhas.lastIndexOf("ANEXO I"));

function gravidade(art, inc) {
  const i0 = linhas.findIndex((l) => new RegExp(`^Art\\. ?${art}(?![\\d-])`).test(l));
  let i = i0 + 1;
  if (inc !== "caput") { while (i < linhas.length && !new RegExp(`^${inc} ?[-–]`).test(linhas[i])) { if (/^Art\. /.test(linhas[i])) return null; i++; } }
  for (; i < linhas.length && !/^Art\. /.test(linhas[i]); i++) { const m = /^Infração ?[-–] ?(gravíssima|grave|média|leve)/.exec(linhas[i]); if (m) return m[1]; }
  return null;
}

let assunto = "";
for (const l of readFileSync(join(AQUI, "cartoes.txt"), "utf8").split("\n").map((x) => x.trim()).filter(Boolean)) {
  if (l.startsWith("# ")) { assunto = l.slice(2); continue; }
  const p = l.split("|");
  if (p[0] === "G") {
    const [, art, inc, pergunta] = p, g = gravidade(art, inc);
    if (!g) { falhas.push(`sem gravidade: ${art} ${inc}`); continue; }
    cartoes.push({ k: slug(`ctb-${art}-${inc}-gravidade`), a: assunto, tipo: "basico", frente: pergunta, verso: g[0].toUpperCase() + g.slice(1), extra: citar("CTB", art, inc) });
  } else if (p[0] === "D") {
    const [, termo, trecho, nome] = p, def = anexo.find((x) => x.startsWith(`${termo} - `) || x.startsWith(`${termo} (`));
    if (!def || !def.includes(trecho)) { falhas.push(`definição não confere: ${termo}: ${trecho}`); continue; }
    cartoes.push({ k: slug(`ctb-anexo-${termo}`), a: assunto, tipo: "basico", frente: `Que termo o CTB define assim: “${trecho}”?`, verso: nome, extra: "CTB, Anexo I" });
  } else {
    const r = montar({ lista: l, A, sigla: "CTB", prefixo: "ctb" });
    falhas.push(...r.falhas);
    for (const c of r.cartoes) { c.a = assunto; while (cartoes.some((x) => x.k === c.k)) c.k += "-2"; cartoes.push(c); }
  }
}
for (const f of falhas) console.log("FALHA", f);
const baralho = {
  id: "codigo-de-transito", nome: "Código de Trânsito", resumo: "Regras, infrações e habilitação para a prova da CNH.", area: "Trânsito",
  amostra: "ctb-61-p1-i-d-30-km-h",
  fontes: [{ nome: "Câmara dos Deputados: Lei 9.503/1997 (CTB), texto atualizado", url: URL_LEI, licenca: "ato oficial (Lei 9.610, art. 8º, IV)", em: EM }],
  cartoes,
};
writeFileSync(join(AQUI, "baralho.json"), JSON.stringify(baralho, null, 1) + "\n");
console.log(`${cartoes.length} cartões, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
