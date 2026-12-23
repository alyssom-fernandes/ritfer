// Ritfer: monta as 45 capacidades de uma língua, com os passos de cada uma, a partir do que já foi escrito.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/capacidades.mjs es
//
// A lista das 45 (conteudo/capacidades.json) é a mesma em todas as línguas. A ordem dos passos também:
// diálogo, contraste 1, exercício próprio, situação, contraste 2, pergunta falada, texto. Capacidade sem
// diálogo abre pelo texto. O exercício próprio é o que treina o mesmo assunto dos contrastes dela.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONTEUDO, RAIZ, ler } from "./conferir.mjs";

const lingua = process.argv[2], d = ler(lingua);
// contraste -> exercício próprio; "" = o que gira quando nenhum contraste puxa um deles
const PROPRIO = {
  en: { "": ["pares", "conectada", "fracas", "acento"] },
  es: { tratamiento: "tratamiento", "para-por": "por-para", "pronombre-objeto": "pronombres", "pronombre-lugar": "pronombres", "le-lo": "pronombres", "se-lo": "pronombres", genero: "gemelas", "acento-tonico": "gemelas", "falsos-amigos": "falsos-amigos", "": ["falsos-amigos", "sonidos", "gemelas"] },
  fr: { genre: "genre", "article-general": "genre", partitif: "genre", "y-en": "y-en", regence: "y-en", "cest-ilest": "homophones", possessifs: "homophones", "pc-auxiliaire": "homophones", sujet: "lettres-muettes", "pc-accord": "lettres-muettes", "quand-futur": "lettres-muettes", elision: "liaison", "tu-vous": "liaison", "adj-place": "liaison", negation: "liaison", "": ["sons", "liaison", "lettres-muettes", "homophones"] },
  de: { genus: "artikel", possessiv: "artikel", adjektivendung: "artikel", akkusativ: "kasus", "dativ-praep": "kasus", wechselpraep: "kasus", "es-gibt": "kasus", "verb-praep": "kasus", v2: "satzbau", nebensatz: "satzbau", satzklammer: "satzbau", "um-zu": "satzbau", "wann-wenn-als": "satzbau", trennbar: "trennbar", partizip: "trennbar", plural: "komposita", "": ["laute", "komposita", "artikel", "satzbau"] },
  ja: { "wa-topico": "particulas", "wa-ga": "particulas", "o-objeto": "particulas", "ni-de": "particulas", "ni-tempo": "particulas", no: "particulas", contadores: "contadores", "numeros-leitura": "contadores", "desu-casual": "formalidade", "ageru-kureru": "formalidade", anata: "formalidade", gairaigo: "kana", "": ["kana", "duracao", "kanji", "furigana"] },
};
const mapa = PROPRIO[lingua] ?? { "": d.proprios.map((p) => p.ex) };
const tem = new Set(lingua === "en" ? mapa[""] : d.proprios.map((p) => p.ex));
const lista = JSON.parse(readFileSync(join(CONTEUDO === join(RAIZ, "conteudo") ? CONTEUDO : join(RAIZ, "conteudo"), "capacidades.json"), "utf8"));
const NIVEL = ["A1", "A2", "B1", "B2"];
let gira = 0; const falta = [];
const saida = lista.map((c) => {
  const passos = [], conta = (tipo, id) => passos.push({ tipo, id });
  const dialogos = c.dialogos.filter((x) => d.dialogos.some((y) => y.id === x)), textos = d.textos.filter((t) => t.capacidade === c.id && t.nivel === c.nivel);
  const contrastes = (c.contrastes[lingua] ?? []).filter((x) => d.contrastes.some((y) => y.id === x));
  if (c.dialogos.length !== dialogos.length) falta.push(`${c.id}: diálogo ${c.dialogos.filter((x) => !dialogos.includes(x))}`);
  if ((c.contrastes[lingua] ?? []).length !== contrastes.length) falta.push(`${c.id}: contraste ${c.contrastes[lingua].filter((x) => !contrastes.includes(x))}`);
  // o texto do meio da lista: o primeiro costuma ser o mais curto, e a lição pronta usa os outros
  const texto = textos[Math.floor(textos.length / 2)];
  if (!dialogos.length && texto) conta("texto", texto.id);
  for (const x of dialogos) conta("dialogo", x);
  if (contrastes[0]) conta("contraste", contrastes[0]);
  const ex = contrastes.map((x) => mapa[x]).find((x) => x && tem.has(x)) ?? (mapa[""] ?? []).filter((x) => tem.has(x))[gira++ % Math.max(1, (mapa[""] ?? []).filter((x) => tem.has(x)).length)];
  if (ex) passos.push({ tipo: "proprio", ex });
  for (const x of c.situacoes) if (d.situacoes.some((y) => y.id === x)) conta("situacao", x); else falta.push(`${c.id}: situação ${x}`);
  if (contrastes[1]) conta("contraste", contrastes[1]);
  const fala = d.perguntas.find((x) => x.capacidade === c.id && NIVEL.indexOf(x.nivel) <= NIVEL.indexOf(c.nivel));
  if (fala) conta("fala", fala.id); else falta.push(`${c.id}: pergunta para falar`);
  if (dialogos.length && texto) conta("texto", texto.id);
  if (!texto) falta.push(`${c.id}: texto`);
  return { id: c.id, nivel: c.nivel, titulo: c.titulo, consigo: c.consigo, passos };
});
const p = join(CONTEUDO, lingua, "pratica"); if (!existsSync(p)) mkdirSync(p, { recursive: true });
writeFileSync(join(p, "capacidades.json"), JSON.stringify(saida, null, 1) + "\n");
console.log(`${saida.length} capacidades, ${saida.reduce((n, c) => n + c.passos.length, 0)} passos`);
if (falta.length) console.log(`falta:\n  ${falta.join("\n  ")}`);
