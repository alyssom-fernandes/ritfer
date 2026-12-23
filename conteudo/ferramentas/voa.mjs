// Ritfer: coleta matérias da VOA Learning English (domínio público, com crédito à VOA).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/voa.mjs PASTA_DE_SAIDA [MAXIMO]
// Educado: 1 pedido por segundo; respeita o robots.txt (só páginas /a/...html).
// Só entram as matérias com título no endereço (/a/titulo/123.html): as páginas mais
// novas, só com o número, vêm vazias desde que a VOA parou em 2025. Matérias com menos de
// 80 palavras são puladas. Cada arquivo guarda o texto, o glossário ("Words in This
// Story"), o MP3 da leitura e se o texto cita uma agência (AP, Reuters, AFP), para conferir.

import { gunzipSync } from "node:zlib";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DA_PAGINA, DE_OUTRO } from "./livres.mjs";

const saida = process.argv[2];
const maximo = Number(process.argv[3] ?? 800);
mkdirSync(saida, { recursive: true });
const UA = "Mozilla/5.0 (compatible; estudo-pessoal)";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function buscar(url, binario = false) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return binario ? Buffer.from(await r.arrayBuffer()) : r.text();
}

const indice = await buscar("https://learningenglish.voanews.com/sitemap.xml");
const mapas = [...indice.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /sitemap_428_\d+\.xml\.gz$/.test(u));
const urls = new Set();
for (const m of mapas) {
  const xml = gunzipSync(await buscar(m, true)).toString("utf8");
  for (const [, u] of xml.matchAll(/<loc>(https:\/\/learningenglish\.voanews\.com\/a\/[^<]+\.html)<\/loc>/g)) {
    if (/\/a\/[a-z][a-z0-9-]+\/\d+\.html$/.test(u) && !/day-in-photos|quiz|video/.test(u)) urls.add(u);
  }
  await espera(1000);
}
console.log("matérias no sitemap:", urls.size);

const tirarTags = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "")
  .replace(/<br\s*\/?>/g, "\n").replace(/<\/p>/g, "\n\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&rsquo;|&lsquo;/g, "'")
  .replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&#\d+;/g, "")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

let feitos = 0, pulados = 0;
const num = (u) => Number((u.match(/(\d+)\.html$/) ?? [, 0])[1]);
for (const url of [...urls].sort((a, b) => num(b) - num(a))) {
  if (feitos >= maximo) break;
  const id = url.replace(/^.*\/a\//, "").replace(/\.html$/, "").replace(/[^a-z0-9-]+/gi, "-");
  const arq = join(saida, `${id}.json`);
  if (existsSync(arq)) { feitos++; continue; }
  try {
    const html = await buscar(url);
    const titulo = tirarTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) ?? [, ""])[1]);
    // o corpo: os parágrafos entre o início de .wsw e o fim do artigo (o player fica de fora)
    const ini = html.indexOf('class="wsw"');
    const fimRel = html.slice(ini).search(/id="comments"|class="c-author|class="media-block-wrap|<footer/);
    const trecho = ini < 0 ? "" : html.slice(ini, fimRel > 0 ? ini + fimRel : undefined);
    const pars = [...trecho.matchAll(/<(p|h2|h3)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => tirarTags(m[2]))
      .filter((p) => p && !/^No media source/i.test(p));
    const corte = pars.findIndex((p) => /^Words in This Story/i.test(p) || /^_{5,}/.test(p));
    const texto = (corte >= 0 ? pars.slice(0, corte) : pars).filter((p) => !DA_PAGINA.test(p)).join("\n\n").trim();
    const glossario = corte >= 0 ? pars.slice(corte + 1).join("\n") : "";
    const audio = (html.match(/<source src="(https:\/\/[^"]+\.mp3)"/) ?? [, ""])[1];
    const palavras = texto.split(/\s+/).filter(Boolean).length;
    if (palavras < 80) { pulados++; await espera(1000); continue; }
    const secao = (html.match(/<a[^>]*class="[^"]*category[^"]*"[^>]*>([\s\S]*?)<\/a>/) ?? [, ""])[1];
    writeFileSync(arq, JSON.stringify({
      id: `voa-${id}`, fonte: "VOA Learning English", url, licenca: "Domínio público (crédito: Voice of America)",
      titulo, secao: tirarTags(secao), audio_mp3: audio, texto_en: texto, glossario: glossario.slice(0, 3000),
      menciona_agencia: DE_OUTRO.test(texto), num_palavras: palavras,
    }, null, 1));
    feitos++;
    if (feitos % 50 === 0) console.log("matérias gravadas:", feitos);
  } catch (e) {
    console.log("falhou:", url, e.message);
  }
  await espera(1000);
}
console.log("fim: gravadas", feitos, "puladas (curtas)", pulados);
