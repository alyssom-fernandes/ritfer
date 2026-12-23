// Ritfer: baralho "Constituição Federal". Rodar: node conteudo/materias/constituicao/fazer.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artigos } from "./lei.mjs";
import { baixar, montar } from "./montar.mjs";

const AQUI = import.meta.dirname, TMP = join(AQUI, "..", "..", "..", "dados", "nivel-mundial", "dev", "baralhos-textos");
const URL_LEI = "https://www2.camara.leg.br/legin/fed/consti/1988/constituicao-1988-5-outubro-1988-322142-normaatualizada-pl.html";
const EM = "2026-12-23";
mkdirSync(TMP, { recursive: true });
const A = artigos(await baixar(URL_LEI, join(TMP, "cf.htm")), "ATO DAS");
const { cartoes, falhas } = montar({ lista: readFileSync(join(AQUI, "cartoes.txt"), "utf8"), A, sigla: "CF", prefixo: "cf" });
for (const f of falhas) console.log("FALHA", f);
const baralho = {
  id: "constituicao", nome: "Constituição Federal", resumo: "O texto em vigor, nos artigos que mais caem em prova.", area: "Direito",
  amostra: "cf-5-xl-beneficiar-o-reu",
  fontes: [{ nome: "Câmara dos Deputados: Constituição, texto atualizado até a EC 143/2026", url: URL_LEI, licenca: "ato oficial (Lei 9.610, art. 8º, IV)", em: EM }],
  cartoes,
};
writeFileSync(join(AQUI, "baralho.json"), JSON.stringify(baralho, null, 1) + "\n");
console.log(`${cartoes.length} cartões, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
