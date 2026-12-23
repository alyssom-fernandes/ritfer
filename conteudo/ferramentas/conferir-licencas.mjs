// Ritfer: pergunta ao Wikimedia Commons a licença e o autor de cada imagem das matérias prontas e compara com o que
// está registrado em conteudo/materias/<id>/midia.json. Precisa de rede; roda quando entra ou muda imagem.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/conferir-licencas.mjs [matéria…] [--tudo]     --tudo mostra também as que batem
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..", "materias"), args = process.argv.slice(2);
const TUDO = args.includes("--tudo"), pedidas = args.filter((a) => !a.startsWith("--"));
const API = "https://commons.wikimedia.org/w/api.php";
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const limpo = (h) => (h ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&[a-z]+;|&#\d+;/g, " ").replace(/\s+/g, " ").trim();

/** o nome da licença do jeito do registro: "CC BY-SA 3.0", "CC0 1.0", "domínio público" */
function jeito(curta, codigo) {
  const t = `${curta} ${codigo}`.toLowerCase();
  if (/cc0|cc-zero/.test(t)) return "CC0 1.0";
  const m = /cc[ -]by(-sa|-nc|-nd)*[ -]?(\d\.\d)?/.exec(t);
  if (m) return `CC BY${/by-sa/.test(m[0]) ? "-SA" : ""}${/-nc/.test(m[0]) ? "-NC" : ""}${/-nd/.test(m[0]) ? "-ND" : ""}${m[2] ? ` ${m[2]}` : ""}`;
  if (/public domain|^pd|\bpd\b|pd-/.test(t)) return "domínio público";
  return curta || codigo || "sem licença";
}
async function perguntar(titulos) {
  const u = `${API}?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", prop: "imageinfo", iiprop: "extmetadata", iiextmetadatafilter: "LicenseShortName|License|Artist|Copyrighted|UsageTerms", titles: titulos.join("|") })}`;
  for (let i = 0; ; i++) {
    const r = await fetch(u, { headers: { "User-Agent": "conferidor-de-licencas/1.0" } }).catch(() => null);
    if (r?.ok) return r.json();
    if (i > 5) throw new Error(`o Commons não respondeu (${r?.status ?? "sem rede"})`);
    await espera(4000 * (i + 1));
  }
}

let erros = 0, avisos = 0, certas = 0;
for (const id of pedidas.length ? pedidas : readdirSync(RAIZ, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const arq = join(RAIZ, id, "midia.json");
  if (!existsSync(arq)) continue;
  const lista = JSON.parse(readFileSync(arq, "utf8")).filter((m) => /commons\.wikimedia\.org\/wiki\/File:/.test(m.origem));
  const por = new Map(lista.map((m) => [decodeURIComponent(m.origem.split("/wiki/")[1]).replace(/_/g, " "), m]));
  const nomes = [...por.keys()];
  for (let i = 0; i < nomes.length; i += 40) {
    const { query } = await perguntar(nomes.slice(i, i + 40));
    const volta = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((x) => [x.to, x.from]));
    for (const p of query.pages) {
      let t = p.title;
      while (!por.has(t) && volta.has(t)) t = volta.get(t);
      const m = por.get(t), d = p.imageinfo?.[0]?.extmetadata;
      if (!m) { console.log(`?      ${id}: resposta sem par: ${p.title}`); avisos++; continue; }
      if (!d) { console.log(`FALTA  ${id}/${m.arquivo}: o arquivo não está mais no Commons (${p.title})`); erros++; continue; }
      const la = jeito(d.LicenseShortName?.value ?? "", d.License?.value ?? ""), autor = limpo(d.Artist?.value);
      if (la !== m.licenca) {
        // o que está aqui como domínio público e lá pede crédito é erro; o contrário só é aviso
        const grave = /^CC BY/.test(la) || /NC|ND|sem licença/.test(la);
        console.log(`${grave ? "ERRO  " : "aviso "} ${id}/${m.arquivo}: aqui "${m.licenca}", lá "${la}" (${d.LicenseShortName?.value}); autor lá: ${autor.slice(0, 90)}`);
        if (grave) erros++; else avisos++;
      } else {
        certas++;
        if (/^CC BY/.test(la) && !autor.toLowerCase().split(/[^\p{L}\d]+/u).some((x) => x.length > 3 && m.autor.toLowerCase().includes(x))) { console.log(`aviso  ${id}/${m.arquivo}: autor aqui "${m.autor.slice(0, 80)}", lá "${autor.slice(0, 80)}"`); avisos++; }
        else if (TUDO) console.log(`ok     ${id}/${m.arquivo}: ${la}`);
      }
    }
    await espera(700);
  }
}
console.log(`${certas} licenças iguais, ${erros} erros, ${avisos} avisos`);
process.exit(erros ? 1 : 0);
