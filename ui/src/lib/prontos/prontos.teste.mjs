// Ritfer: teste dos baralhos prontos na tela: a busca, o cartão da prévia e a conta dos dias (prontos.ts), com o índice
// e as prévias que vão para o ar (ui/public/baralhos).
//   node ui/src/lib/prontos/prontos.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { achar, diasDe, lados, tamanho } = await import("./prontos.ts");
const PASTA = fileURLToPath(new URL("../../../public/baralhos/", import.meta.url));
let certas = 0;
const falhas = [];
const t = (nome, passou, detalhe = "") => { if (passou) certas++; else falhas.push(`${nome}${detalhe ? `: ${detalhe}` : ""}`); };
const ler = (n) => JSON.parse(readFileSync(PASTA + n, "utf8"));
const lista = ler("indice.json").baralhos;

// o índice e os arquivos dele
t("há pelo menos dez matérias", lista.length >= 10, String(lista.length));
for (const p of lista) {
  t(`${p.id}: o arquivo está na pasta, com o tamanho dito`, existsSync(PASTA + p.arquivo) && statSync(PASTA + p.arquivo).size === p.bytes);
  const a = ler(p.arquivo), v = ler(p.previa);
  t(`${p.id}: notas do índice`, a.cartoes.length === p.notas, `${a.cartoes.length} e ${p.notas}`);
  t(`${p.id}: a prévia tem cartões do baralho`, v.cartoes.length >= 4 && v.cartoes.every((c) => a.cartoes.some((x) => x.k === c.k)), String(v.cartoes.length));
  t(`${p.id}: toda fonte tem nome e licença`, p.fontes.length > 0 && p.fontes.every((f) => f.nome && f.licenca && !/\(s\)|midia\.json/.test(f.nome)), p.fontes.map((f) => f.nome).join("; "));
  for (const c of v.cartoes) {
    const l = lados(c, v.midia), limpo = (h) => h.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<(?!img)[^>]+>/g, "").trim();
    t(`${p.id}/${c.k}: a frente e o verso têm o que mostrar`, limpo(l.frente) && l.verso !== l.frente, limpo(l.frente).slice(0, 60));
    t(`${p.id}/${c.k}: nenhuma marca do Anki sobra`, !/\{\{|\}\}|undefined|null/.test((l.frente + l.verso).replace(/base64,[^"]+/g, "").replace(/\\\([\s\S]*?\\\)/g, "")), (l.frente + l.verso).slice(0, 120));
    if (c.imagem) t(`${p.id}/${c.k}: a imagem veio junto`, /<img src="data:image\/(png|webp|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]{100}/.test(l.frente));
    if (c.tipo === "lacuna") t(`${p.id}/${c.k}: a lacuna se esconde na frente`, l.frente.includes("[...]") || /class="cloze"[^>]*>\[/.test(l.frente), l.frente.slice(0, 120));
    if (c.tipo === "imagem") t(`${p.id}/${c.k}: uma parte perguntada, as outras cobertas`, l.frente.split('class="cloze"').length === 2 && l.verso.split('class="cloze-highlight"').length === 2);
  }
}

// a busca: o que se digita ao criar uma matéria
for (const [texto, id] of [["Direito Constitucional", "constituicao"], ["direito", "constituicao"], ["anatomia", "corpo-humano"], ["Química", "elementos"], ["cnh", "codigo-de-transito"], ["placas", "placas-de-transito"], ["bandeira", "bandeiras"],
  ["geografia", "capitais"], ["matematica", "formulas"], ["Física", "formulas"], ["história da arte", "quadros-famosos"], ["musica", "notas-musicais"], ["genética", "celula"], ["estados", "estados-do-brasil"], ["constitu", "constituicao"],
  ["Direito Constitucional II", "constituicao"], ["Capitais da Europa", "capitais"], ["Anatomia humana", "corpo-humano"], ["mapa do Brasil", "estados-do-brasil"], ["Tabela periódica", "elementos"], ["Teoria musical", "notas-musicais"], ["Genética médica", "celula"]])
  t(`"${texto}" acha ${id}`, achar(lista, texto).slice(0, 2).some((p) => p.id === id), achar(lista, texto).map((p) => p.id).join(", "));
for (const texto of ["", "a", "Contabilidade", "Programação em Python", "Estudo para a prova", "Informática",
  // a palavra ampla sozinha não basta: a matéria é outra
  "Direito Civil", "Direito Penal", "História do Brasil", "Química Orgânica", "Matemática financeira", "Medicina veterinária", "Lei Maria da Penha"])
  t(`"${texto}" não acha nada`, achar(lista, texto).length === 0, achar(lista, texto).map((p) => p.id).join(", "));

t("dias até o último novo", diasDe(318, 10) === 32 && diasDe(5, 10) === 1 && diasDe(20, 10) === 2);
t("tamanho", tamanho(77_000) === "77 KB" && tamanho(5_304_901) === "5,3 MB" && tamanho(120) === "1 KB", `${tamanho(77_000)} ${tamanho(5_304_901)} ${tamanho(120)}`);
console.log(falhas.length ? `FALHOU ${falhas.length}:\n  ${falhas.slice(0, 25).join("\n  ")}\n${certas} certas` : `baralhos prontos: ${certas} verificações, todas certas`);
process.exit(falhas.length ? 1 : 0);
