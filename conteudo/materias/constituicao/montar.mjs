// Ritfer: baixa a lei, monta os cartões de cartoes.txt e confere cada trecho contra o texto oficial.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artigos, limpa } from "./lei.mjs";

const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', ordm: "º", sect: "§", ndash: "–", mdash: "—", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…" };
/** O texto oficial ainda traz o trema, que a ortografia de hoje não usa, e um acento que faltou digitar. */
const grafia = (t) => t.replace(/([gq])ü/gi, "$1u").replace(/\bveiculo\b/g, "veículo");
export async function baixar(url, cache) {
  if (!existsSync(cache)) {
    const r = await fetch(url, { headers: { "User-Agent": "baralhos/1.0" } });
    if (!r.ok) throw new Error(`${r.status} em ${url}`);
    writeFileSync(cache, await r.text());
  }
  let h = readFileSync(cache, "utf8");
  h = h.slice(h.search(/<body/i)).replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<(strike|s|del)\b[\s\S]*?<\/\1>/gi, "").replace(/\s+/g, " ")
    .replace(/<\/(p|h\d|div|tr|li)>|<br[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
  const txt = cache.replace(/\.htm$/, ".txt");
  writeFileSync(txt, grafia(h).split("\n").map((l) => l.replace(/[\s ]+/g, " ").trim()).filter(Boolean).join("\n"));
  return txt;
}

const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ord = (n) => (/^\d+$/.test(n) && +n <= 9 ? `${n}º` : n);
export function citar(sigla, art, disp) {
  let s = `${sigla}, art. ${ord(art)}`;
  if (disp !== "caput") for (const p of disp.split(".")) s += p === "pu" ? ", parágrafo único" : p.startsWith("§") ? `, § ${ord(p.slice(1))}` : `, ${p}`;
  return s;
}
const normal = (t) => limpa(t).replace(/\s*[;:.,]+$/, "");

/** linhas: "# Assunto" | "art|disp|texto [[lacuna]]" (» separa o começo do caput) | "?art|disp|pergunta|resposta"
 *  de uma lista da lei, "art|disp|texto [[lacuna]]|I,II,III": os outros itens aparecem, na ordem da lei. Sem eles, qualquer item da lista serviria de resposta */
export function montar({ lista, A, sigla, prefixo }) {
  const cartoes = [], falhas = [], chaves = new Set();
  let assunto = "";
  for (const linha of lista.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (linha.startsWith("# ")) { assunto = linha.slice(2); continue; }
    const pergunta = linha.startsWith("?"), [art, disp, x, y] = linha.replace(/^\?/, "").split("|");
    const d = A.get(art), alvo = d?.get(disp);
    if (alvo === undefined) { falhas.push(`não há ${art}|${disp}: ${x}`); continue; }
    const base = `${prefixo}-${art}-${disp}`.replace(/§/g, "p");
    let k = slug(`${base}-${(pergunta ? y : /\[\[(.+?)\]\]/.exec(x)?.[1] ?? "").slice(0, 30)}`);
    while (chaves.has(k)) k += "-2";
    chaves.add(k);
    if (pergunta) { cartoes.push({ k, a: assunto, tipo: "basico", frente: x, verso: y, extra: citar(sigla, art, disp) }); continue; }
    const partes = x.split("»").map((p) => p.trim()), ultima = partes.length - 1;
    partes.forEach((p, i) => {
      const puro = normal(p.replace(/\[\[|\]\]/g, ""));
      const onde = i === ultima ? [alvo] : [...d.values()];
      if (!onde.some((t) => normal(t).includes(puro) || limpa(t).includes(puro))) falhas.push(`${art}|${disp} trecho não está na lei: ${puro}`);
    });
    // os outros itens da lista
    let lista_ = partes[ultima];
    if (y) {
      const itens = y.split(","), falta = itens.filter((i) => i !== disp && !d.get(i));
      if (falta.length || !itens.includes(disp)) { falhas.push(`${art}|${disp} lista errada: ${y}`); continue; }
      lista_ = itens.map((i) => (i === disp ? partes[ultima] : normal(d.get(i)))).join("; ");
    }
    let texto = partes.map((p, i) => (i === ultima ? lista_ : /[:,]$/.test(p) ? `${p} ` : `${p}… `)).join("");
    texto = texto.replace(/^(\[\[)?\p{L}/u, (l) => l.toUpperCase());
    // trecho que para antes do fim do dispositivo termina em reticências, para não parecer a frase inteira
    const inteiro = y || normal(alvo).endsWith(normal(partes[ultima].replace(/\[\[|\]\]/g, "")));
    if (!/[.!?]$/.test(texto)) texto = `${texto.replace(/[;:,]$/, "")}${inteiro ? "." : "…"}`;
    cartoes.push({ k, a: assunto, tipo: "lacuna", texto: texto.replace(/\[\[(.+?)\]\]/g, "{{c1::$1}}"), extra: citar(sigla, art, disp) });
  }
  return { cartoes, falhas };
}
