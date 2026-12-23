// Ritfer: escolhe no Tatoeba as frases do ditado de qualquer língua, para alguém ler e aprovar uma a uma.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/ditado-lingua.mjs es candidatas [--por-nivel 190] [--niveis A1,A2]
//       sorteia (semente fixa) e grava conteudo/es/dados/ditado-candidatas.tsv: id, nível, frase, tradução, origem
//   node conteudo/ferramentas/ditado-lingua.mjs es gravar
//       junta as candidatas com conteudo/es/ditado-revisao.tsv e grava conteudo/es/pratica/ditado.json, 150 por nível
//
// ditado-revisao.tsv tem uma linha por frase que mudou: "id<TAB>fora" ou "id<TAB>tradução nova".
// Onde o Tatoeba não chega (japonês), quem revisa escreve: "novo<TAB>nível<TAB>frase<TAB>tradução" (fonte Ritfer).
// O nível sai da palavra mais rara da frase e do tamanho. No inglês, as 60 por nível que já existem ficam.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { CONTEUDO, RAIZ, NIVEIS, PORTUGAL, palavrasDe } from "./conferir.mjs";

const [lingua, acao = "candidatas", ...resto] = process.argv.slice(2);
const opcao = (n, v) => { const i = resto.indexOf("--" + n); return i < 0 ? v : resto[i + 1]; };
const POR = 150, base = join(CONTEUDO, lingua), ja = lingua === "ja";
const dados = existsSync(join(base, "dados", "frases.tsv")) ? join(base, "dados") : join(RAIZ, "ui", "public", "pacotes", lingua);
const arqCand = join(base, "dados", "ditado-candidatas.tsv"), arqRev = join(base, "ditado-revisao.tsv"), arqFim = join(base, "pratica", "ditado.json");
// teto da palavra mais rara e tamanho da frase (palavras; no japonês, letras)
const CORTE = { A1: [300, 4, 7], A2: [800, 5, 9], B1: [2000, 6, 11], B2: [5000, 7, 13] };
const CORTE_JA = { A1: [400, 5, 12], A2: [1000, 8, 18], B1: [2500, 11, 26], B2: [6000, 15, 36] };
const cortes = ja ? CORTE_JA : CORTE;
// Personagens de sempre do Tatoeba: deixam o ditado repetitivo.
const SEMPRE = /(?<!\p{L})(tom|tomás|thomas|tomas|mary|maria|maría|marie|john|boston|ken|jim|jack|alice|bob|taro|jane|yumi|mike|sami|layla|ziri|yanni|skura|トム|メアリー|ボストン|ジョン)(?!\p{L})/iu;
// Assunto que não cabe num exercício de escutar, na frase ou na tradução.
const FORA = /(?<!\p{L})(suic[ií]d\p{L}*|estupr\p{L}*|assassin\p{L}*|mat(?:ar|ou|aram|em|ei|a|e)|morr\p{L}+|mort[oae]s?|cadáver\p{L}*|enterr\p{L}+|sangue|arma|armas|bombas?|guerras?|terroris\p{L}*|nazis\p{L}*|hitler|escrav\p{L}*|tortur\p{L}*|drogas?|bêbad\p{L}*|embriag\p{L}*|sexo|sexua\p{L}*|nu|nua|nus|nuas|prostitut\p{L}*|puta\p{L}*|merda|porra|cu|bunda|idiotas?|imbecil|imbecis|burr[oa]s?|estúpid\p{L}*|feios?|feias?|gord[oa]s?|deus|jesus|bíblia|alá|diabos?|inferno|judeus?|muçulman\p{L}*|negros?|negras?|raça|gay|kill\p{L}*|die[sd]?|dead|death|hate[sd]?|stupid|fat|ugly|drunk|naked|guns?|war|god|hell|damn|shit)(?!\p{L})/iu;
// "tu" com verbo, "vós" e o pretérito com acento: tradução de Portugal ou de outro século.
const OUTRO_PT = /(?<!\p{L})(tu|vós|vosso\p{L}*|vossa\p{L}*|tens|estás|vais|fazes|podes|queres|sabes|dizes|gostas|falas|comes|moras|teu|teus|tua|tuas|lho|lha|no-lo|\p{L}+ámos|\p{L}+-(?:lhe|me|te|nos|o|a|os|as)-(?:ei|á|ão|ia|iam|emos)|connosco|outrossim|destarte|vindour\p{L}+)(?!\p{L})/iu;

let s = 20261222;
const acaso = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mistura = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(acaso() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

const velhas = () => { // as que o inglês já tem, com a correção mais nova
  const f = join(RAIZ, "ui", "public", "pacotes", "en", "pratica", "ditado.json");
  if (lingua !== "en") return [];
  return JSON.parse(readFileSync(f, "utf8")).frases.map((x) => ({ id: x.id, nivel: NIVEIS[x.nivel - 1], t: x.en, pt: x.pt, fonte: x.enId ? "Tatoeba" : "Ritfer", ...(x.enId ? { ids: [+x.enId, +x.ptId], autores: [x.enAutor, x.ptAutor] } : {}) }));
};

if (acao === "candidatas") {
  const porNivel = +opcao("por-nivel", 190), niveis = opcao("niveis", NIVEIS.join()).split(",");
  const posto = new Map(JSON.parse(readFileSync(join(dados, "frequencia.json"), "utf8")).map((w, i) => [w, i + 1]));
  const formas = existsSync(join(dados, "formas.json")) ? JSON.parse(readFileSync(join(dados, "formas.json"), "utf8")) : {};
  const postoDe = (w) => Math.min(...[w, w.split("'")[0], ...[formas[w] ?? []].flat()].map((x) => posto.get(x) ?? 1e9));
  const linhas = readFileSync(join(dados, "frases.tsv"), "utf8").split("\n").slice(1).filter(Boolean).map((l) => l.split("\t"));
  const temNativo = linhas.some((c) => c[6] === "0");
  const saco = Object.fromEntries(NIVEIS.map((n) => [n, []]));
  for (const [t, pt, id, autor, ptId, ptAutor, nativo] of linhas) {
    if (temNativo && nativo !== "1") continue;
    if (/["“”«»()[\]…:;\d]|\.\.|—|「|」/.test(t) || !/[.?!。？！]$/.test(t) || /[.?!。？！]./.test(t.replace(/\b(?:Mr|Mrs|Dr|Ms|Sr|Sra)\. /g, ""))) continue;
    if (SEMPRE.test(t) || SEMPRE.test(pt) || FORA.test(t) || FORA.test(pt) || PORTUGAL.test(pt) || OUTRO_PT.test(pt)) continue;
    const ws = palavrasDe(lingua, t), n = ja ? t.replace(/[\s\p{P}]/gu, "").length : ws.length, np = palavrasDe("pt", pt).length;
    if (!ja && (np < n * 0.5 || np > n * 1.9)) continue;
    const pior = Math.max(...ws.map(postoDe));
    let teto = 0;
    for (const v of NIVEIS) { const [ate, a, b] = cortes[v]; if (pior > teto && pior <= ate && n >= a && n <= b) saco[v].push({ t, pt, id, autor, ptId, ptAutor, ws }); teto = ate; }
  }
  const antes = velhas(), vistas = antes.map((x) => new Set(palavrasDe(lingua, x.t)));
  const nomes = new Map(), linhasFim = [];
  for (const v of niveis) {
    const comeco = new Map(); let pegas = 0;
    for (const c of mistura(saco[v])) {
      if (pegas >= porNivel) break;
      const p = c.ws[0], junto = new Set(c.ws);
      if ((comeco.get(p) ?? 0) >= Math.ceil(porNivel * 0.1)) continue;
      // parecida com outra que já está: não treina nada novo
      if (vistas.some((o) => { let i = 0; for (const w of junto) if (o.has(w)) i++; return i / (junto.size + o.size - i) >= 0.6; })) continue;
      const prop = ja ? [] : (c.t.slice(1).match(/\p{Lu}\p{L}+/gu) ?? []).filter((w) => lingua !== "de" && w !== "I");
      if (prop.some((w) => (nomes.get(w) ?? 0) >= 2)) continue;
      for (const w of prop) nomes.set(w, (nomes.get(w) ?? 0) + 1);
      comeco.set(p, (comeco.get(p) ?? 0) + 1); vistas.push(junto); pegas++;
      linhasFim.push([`${v}-${String(pegas).padStart(3, "0")}`, v, c.t, c.pt, c.id, c.autor, c.ptId, c.ptAutor].join("\t"));
    }
    console.log(`${v}: ${saco[v].length} possíveis, ${pegas} candidatas`);
  }
  mkdirSync(join(base, "dados"), { recursive: true });
  writeFileSync(arqCand, linhasFim.join("\n") + "\n");
} else if (acao === "gravar") {
  const linhas = readFileSync(arqRev, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#"));
  const novas = linhas.filter((l) => l.startsWith("novo\t")).map((l) => { const [, nivel, t, pt] = l.split("\t").map((x) => x.trim()); if (!NIVEIS.includes(nivel) || !t || !pt) throw new Error("linha nova incompleta: " + l); return { nivel, t, pt, fonte: "Ritfer" }; });
  const rev = new Map(linhas.filter((l) => !l.startsWith("novo\t")).map((l) => { const [i, ...r] = l.split("\t"); return [i.trim(), r.join("\t").trim()]; }));
  const cand = readFileSync(arqCand, "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
  for (const i of rev.keys()) if (!cand.some((c) => c[0] === i)) throw new Error(`a revisão fala de ${i}, que não está nas candidatas`);
  const fim = [], antes = velhas();
  for (const [k, v] of NIVEIS.entries()) {
    const l = [...antes.filter((x) => x.nivel === v), ...cand.filter((c) => c[1] === v && rev.get(c[0]) !== "fora").map(([i, , t, pt, id, autor, ptId, ptAutor]) => ({ nivel: v, t, pt: rev.get(i) || pt, fonte: "Tatoeba", ids: [+id, +ptId], autores: [autor, ptAutor] })), ...novas.filter((x) => x.nivel === v)].slice(0, POR);
    if (l.length < POR) console.log(`${v}: só ${l.length} de ${POR}`);
    l.forEach((x, i) => fim.push({ id: `d${k + 1}-${String(i + 1).padStart(2, "0")}`, ...x })); // as antigas trazem o próprio número
  }
  mkdirSync(join(base, "pratica"), { recursive: true });
  writeFileSync(arqFim, JSON.stringify(fim, null, 1) + "\n");
  console.log(`${fim.length} frases em ${arqFim}`);
} else { console.error("ação: candidatas ou gravar"); process.exit(2); }
