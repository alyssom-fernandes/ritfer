// Ritfer: confere o conteúdo escrito de uma língua (formato em docs/pacote-de-lingua.md) e conta a régua.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node conteudo/ferramentas/conferir.mjs LINGUA [trecho do nome do arquivo]
//   sem o segundo argumento, confere tudo e mostra a régua; com ele, só os arquivos que casam.
// ERRO impede de montar o pacote; aviso é para olhar com atenção.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DA_PAGINA, DE_OUTRO } from "./livres.mjs";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** a prova do montador usa um conteúdo pequeno, noutra pasta */
export const CONTEUDO = process.env.RITFER_CONTEUDO ? resolve(process.env.RITFER_CONTEUDO) : join(RAIZ, "conteudo");
export const NIVEIS = ["A1", "A2", "B1", "B2"];
export const MOTORES = ["escolha", "duplo", "pares", "tocar", "montar", "escrita", "ditado", "lacunas"];
export const FRENTES = ["entender", "produzir", "estudar", "fluencia"];
/** a opção "—" é "nada": some da frase montada */
export const NADA = "—";
export const REGUA = { textos: 300, contrastes: 30, dialogos: 40, situacoes: 15, sistema: 200, perguntas: 60, ditado: 600, capacidades: 45 };
// tamanho dos textos: palavras; no japonês, letras
const TAMANHO = { A1: [45, 95], A2: [80, 150], B1: [130, 220], B2: [200, 340] };
const TAMANHO_JA = { A1: [90, 230], A2: [170, 360], B1: [280, 540], B2: [430, 820] };
// posto na lista de frequência acima do qual a palavra pede apoio (estar em `palavras`)
const RARA = { A1: 5000, A2: 9000, B1: 16000, B2: 25000 };

// Marcas de Portugal na tradução: quem estuda aqui é do Brasil.
export const PORTUGAL = /(?<!\p{L})(autocarros?|comboios?|telem[óo]ve(?:l|is)|pequeno-almoço|casa de banho|raparigas?|mi[úu]d[oa]s?|ecrãs?|equipas?|facto|contactos?|autoclismo|peúgas?|talho|connosco|desportos?|desportiv[oa]s?|económic[oa]s?|académic[oa]s?|electrónic[oa]s?|elétricos? n|bilhetes? de identidade|gelad[oa]s? de|sumos?|frigoríficos?|pastelarias?|hospedeiras?|propinas?|apelidos? de família|boleias?|berma|passadeira|rés-do-chão|chávenas?|fato de banho|marcámos|falámos|chegámos|estás a|está a \p{L}+[aei]r|estou a \p{L}+[aei]r|estão a \p{L}+[aei]r|estamos a \p{L}+[aei]r|estava a \p{L}+[aei]r)(?!\p{L})/iu;

const seg = new Intl.Segmenter("ja", { granularity: "word" });
export function palavrasDe(lingua, t) {
  if (lingua === "ja") return [...seg.segment(t)].filter((s) => s.isWordLike).map((s) => s.segment);
  let x = t.normalize("NFC").toLowerCase().replace(/’/g, "'");
  if (lingua === "fr") x = x.replace(/(?<!\p{L})(l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu|quoiqu)'/gu, "$1' ");
  return x.match(/\p{L}+(?:['·-]\p{L}+)*/gu) ?? [];
}
/** a frase com a opção no lugar da lacuna */
export function completar(f, o) {
  // o espaço francês antes de ? ! : chega comum (do escritor) ou estreito (já no pacote): a frase completa é a mesma
  f = f.replace(/[\u00a0\u202f]/g, " ");
  let s = f.replace("___", o === NADA ? "" : o).replace(/\s+/g, " ").replace(/\s+([.,;:!?…。、？！])/g, (m, p, i, t) => (/[;:!?]/.test(p) && /\S\s[;:!?]/.test(t.slice(i - 1)) && f.includes(" " + p) ? " " + p : p)).trim();
  return s.replace(/^([¿¡«„"]?\s*)(\p{Ll})/u, (m, a, b) => a + b.toUpperCase());
}

// Letras que não existem na língua (fora de nome próprio): português que escapou.
const ESTRANHA = {
  en: /[ãõçâêôàèìòùäëöáíóúñ]/i, es: /[ãõçâêôàèìòùäëïö]/i, fr: /[ãõáíóúñìò]/i, de: /[ãõçáíóúâêôàèñ]/i,
};
// o acervo é o alemão da Alemanha: a grafia suíça ("dreissig") ensina errado e muda a chave do áudio
const SUICA = /(?<!\p{L})(heiss|dreissig|gross|grösse|grösst|strasse|fuss|füsse|gruss|grüss|weiss|ausser|äusser|draussen|süss|schliess|fliess|spass|regelmässig|massnahme|begrüss|einigermassen)\p{L}*/giu;
export function letrasEstranhas(lingua, t) {
  if (lingua === "ja") return [];
  if (lingua === "de" && /ss/.test(t)) { const s = t.match(SUICA); if (s) return s; }
  const re = ESTRANHA[lingua];
  return re ? (t.match(/\p{L}+/gu) ?? []).filter((w) => re.test(w) && !/^\p{Lu}/u.test(w)) : [];
}

/** Lê tudo o que está escrito para a língua. */
export function ler(lingua) {
  const base = join(CONTEUDO, lingua);
  const json = (p) => JSON.parse(readFileSync(p, "utf8"));
  const pasta = (p) => (existsSync(join(base, p)) ? readdirSync(join(base, p)).filter((f) => f.endsWith(".json")).sort() : []);
  const d = { lingua, base, arquivos: [], ficha: existsSync(join(base, "lingua.json")) ? json(join(base, "lingua.json")) : null, textos: [], proprios: [], quebrados: [] };
  const abrir = (rel) => { try { const v = json(join(base, rel)); d.arquivos.push(rel); return v; } catch (e) { d.quebrados.push([rel, e.message]); return null; } };
  for (const f of pasta("textos")) for (const t of abrir("textos/" + f) ?? []) d.textos.push({ ...t, _arq: "textos/" + f });
  d.livres = [];
  for (const f of pasta("livres")) for (const t of abrir("livres/" + f) ?? []) d.livres.push({ ...t, _arq: "livres/" + f });
  for (const n of ["contrastes", "dialogos", "situacoes", "perguntas", "ditado", "capacidades"]) d[n] = existsSync(join(base, "pratica", n + ".json")) ? (abrir(`pratica/${n}.json`) ?? []) : [];
  d.sistema = existsSync(join(base, "pratica", "sistema.json")) ? (abrir("pratica/sistema.json") ?? {}) : {};
  for (const k of ["transformar", "corrigir", "natural"]) d.sistema[k] ??= [];
  for (const f of pasta("proprios")) { const p = abrir("proprios/" + f); if (p) d.proprios.push({ ...p, _arq: "proprios/" + f }); }
  d.correcoes = existsSync(join(base, "correcoes.json")) ? (abrir("correcoes.json") ?? {}) : {};
  d.revisao = existsSync(join(base, "revisao.txt")) ? lerRevisao(readFileSync(join(base, "revisao.txt"), "utf8")) : {};
  return d;
}

/** O dicionário revisto linha por linha: "ejercer: v exercer | s exercício", ou "juan: -" para tirar o verbete.
 *  Devolve palavra -> null ou [[classe, [tradução]]]; a última linha de uma palavra vale. */
export function lerRevisao(texto) {
  const r = {};
  for (const l of texto.split(/\r?\n/)) {
    const i = l.indexOf(": "); if (i < 1 || l[0] === "#") continue;
    const w = l.slice(0, i), v = l.slice(i + 2).trim();
    r[w] = v === "-" ? null : v.split("|").map((p) => { const m = /^\s*(\S+)\s+(.+?)\s*$/.exec(p); return m ? [m[1], m[2].split(/\s*,\s*/)] : null; }).filter(Boolean);
  }
  return r;
}

export function conferir(d, filtro = "") {
  const { lingua } = d, ja = lingua === "ja";
  const erros = [], avisos = [];
  const casa = (arq) => !filtro || arq.includes(filtro);
  const E = (arq, id, m) => { if (casa(arq)) erros.push([arq, id, m]); };
  const A = (arq, id, m) => { if (casa(arq)) avisos.push([arq, id, m]); };
  for (const [a, m] of d.quebrados) E(a, "", "não é JSON válido: " + m);

  const ids = new Map();
  const id = (arq, x, tipo) => {
    if (typeof x?.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x.id)) return E(arq, x?.id ?? "?", "id em minúsculas sem acento, com hífen");
    const k = tipo + ":" + x.id;
    if (ids.has(k)) E(arq, x.id, "id repetido (já está em " + ids.get(k) + ")"); else ids.set(k, arq);
  };
  const nivel = (arq, x) => { if (!NIVEIS.includes(x.nivel)) E(arq, x.id, `nivel "${x.nivel}"`); };
  /** texto na língua */
  const T = (arq, i, s, onde = "t") => {
    if (typeof s !== "string" || !s.trim()) return E(arq, i, `${onde} vazio`);
    if (s !== s.normalize("NFC")) E(arq, i, `${onde} fora de NFC`);
    if (s !== s.trim() || / {2,}/.test(s)) E(arq, i, `${onde} com espaço sobrando: "${s}"`);
    if (/<[a-z/]|&[a-z]+;|\*\*|__(?!_)/i.test(s.replace("___", ""))) E(arq, i, `${onde} com marcação: "${s}"`);
    const l = letrasEstranhas(lingua, s);
    if (l.length) E(arq, i, `${onde} com letra que a língua não tem: ${l.join(", ")}`);
    if (lingua === "es") {
      if ((s.match(/\?/g) ?? []).length !== (s.match(/¿/g) ?? []).length) E(arq, i, `¿ ? desencontrados: "${s}"`);
      if ((s.match(/!/g) ?? []).length !== (s.match(/¡/g) ?? []).length) E(arq, i, `¡ ! desencontrados: "${s}"`);
    }
    if (lingua === "fr" && /[^\s\u00a0\u202f?!][?!;]|[^\s\u00a0\u202f\d]:(?!\d)/.test(s)) E(arq, i, `falta espaço antes de ? ! ; ou : em "${s}"`);
    if (ja) {
      if (/[?!.,](?!\d)/.test(s)) E(arq, i, `pontuação ocidental: use 。、？！ em "${s}"`);
      if (!/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(s)) E(arq, i, `sem japonês: "${s}"`);
      if (/\s/.test(s)) E(arq, i, `japonês sem espaço: "${s}"`);
    }
  };
  /** texto em português */
  const P = (arq, i, s, onde = "pt") => {
    if (typeof s !== "string" || !s.trim()) return E(arq, i, `${onde} vazio`);
    const m = PORTUGAL.exec(s);
    if (m) E(arq, i, `${onde} com português de Portugal ("${m[0]}"): "${s}"`);
    if (s !== s.trim() || / {2,}/.test(s)) E(arq, i, `${onde} com espaço sobrando: "${s}"`);
  };
  const explica = (arq, i, s, onde = "e") => {
    P(arq, i, s, onde);
    const n = String(s ?? "").split(/\s+/).length;
    if (n > 20) E(arq, i, `${onde} com ${n} palavras (até 15)`); else if (n > 15) A(arq, i, `${onde} com ${n} palavras (até 15)`);
    absoluta(arq, i, s, onde);
  };
  /** "sempre" e "nunca" numa regra só ficam se não houver contraexemplo corrente ("antes de mejor, sempre mucho" esquecia bastante mejor) */
  const absoluta = (arq, i, s, onde) => { const m = /(?<!\p{L})(sempre|nunca|jamais)(?!\p{L})/iu.exec(s ?? ""); if (m) A(arq, i, `${onde} com "${m[0]}": confira se não há exceção`); };
  const opcoes = (arq, i, o, c, min = 2, max = 4) => {
    if (!Array.isArray(o) || o.length < min || o.length > max) return E(arq, i, `de ${min} a ${max} opções`);
    if (new Set(o.map((x) => String(x).toLowerCase())).size !== o.length) E(arq, i, "opções repetidas: " + o.join(" / "));
    if (!Number.isInteger(c) || c < 0 || c >= o.length) E(arq, i, `a certa (${c}) não existe`);
  };
  const perguntas = (arq, x, n, frases, total) => {
    const ps = x.perguntas ?? [];
    if (ps.length !== n) E(arq, x.id, `${ps.length} perguntas (são ${n})`);
    const naLingua = ["B1", "B2"].includes(x.nivel);
    ps.forEach((p, j) => {
      const i = `${x.id} pergunta ${j + 1}`;
      if (!["assunto", "detalhe", "conclusao"].includes(p.tipo)) E(arq, i, `tipo "${p.tipo}"`);
      opcoes(arq, i, p.o, p.c, 3, 4);
      if (naLingua) { T(arq, i, p.q, "q"); (p.o ?? []).forEach((o) => T(arq, i, o, "opção")); } else { P(arq, i, p.q, "q"); (p.o ?? []).forEach((o) => P(arq, i, o, "opção")); }
      if (!Number.isInteger(p.onde) || p.onde < 0 || p.onde >= total) E(arq, i, `onde (${p.onde}) fora das ${total} frases`);
    });
    if (n === 3 && ps.map((p) => p.tipo).join() !== "assunto,detalhe,conclusao") A(arq, x.id, "as três perguntas são assunto, detalhe e conclusao, nesta ordem");
  };

  // ------------------------------------------------------------ frequência, para o nível dos textos
  let posto = null, formas = {};
  const arqF = join(d.base, "dados", "frequencia.json");
  if (existsSync(arqF)) { posto = new Map(JSON.parse(readFileSync(arqF, "utf8")).map((w, i) => [w, i + 1])); formas = JSON.parse(readFileSync(join(d.base, "dados", "formas.json"), "utf8")); }
  const postoDe = (w) => Math.min(...[w, ...[].concat(formas[w] ?? [])].map((x) => posto.get(x) ?? 1e9));

  // ------------------------------------------------------------ textos
  const caps = new Set((d.capacidades.length ? d.capacidades : JSON.parse(readFileSync(join(RAIZ, "conteudo", "capacidades.json"), "utf8"))).map((c) => c.id));
  const nomes = new Map(), finais = new Map(), comecos = new Map(), titulos = new Map();
  for (const x of d.textos) {
    const arq = x._arq, i = x.id;
    id(arq, x, "texto"); nivel(arq, x);
    if (!caps.has(x.capacidade)) E(arq, i, `capacidade "${x.capacidade}" não existe`);
    for (const c of ["tema", "genero"]) if (!x[c]) E(arq, i, `falta ${c}`);
    T(arq, i, x.titulo, "titulo"); P(arq, i, x.titulo_pt, "titulo_pt");
    const tk = String(x.titulo).toLowerCase();
    if (titulos.has(tk)) E(arq, i, `título repetido (${titulos.get(tk)})`); else titulos.set(tk, i);
    const fs = (x.paragrafos ?? []).flatMap((p) => p.f ?? []);
    if (!fs.length) { E(arq, i, "sem frases"); continue; }
    for (const p of x.paragrafos) if (p.q !== undefined && !(x.vozes ?? {})[p.q]) E(arq, i, `falta dizer se ${p.q} é f ou m em vozes`);
    for (const [n, g] of Object.entries(x.vozes ?? {})) { if (!["f", "m"].includes(g)) E(arq, i, `voz de ${n}: "${g}"`); if (!x.paragrafos.some((p) => p.q === n)) A(arq, i, `${n} está em vozes e não fala`); }
    fs.forEach((f, j) => {
      if (!Array.isArray(f) || f.length !== 2) return E(arq, i, `frase ${j}: [texto, tradução]`);
      T(arq, `${i} frase ${j}`, f[0]); P(arq, `${i} frase ${j}`, f[1]);
      const partes = f[0].split(ja ? /(?<=[。？！])/ : /(?<=[.?!…])\s+(?=[¿¡«„\p{Lu}])/u).filter(Boolean);
      if (partes.length > 2) A(arq, `${i} frase ${j}`, `${partes.length} frases juntas: separe ("${f[0]}")`);
    });
    const tudo = fs.map((f) => f[0]).join(ja ? "" : " ");
    const n = ja ? tudo.replace(/[\s\p{P}]/gu, "").length : palavrasDe(lingua, tudo).length, [a, b] = (ja ? TAMANHO_JA : TAMANHO)[x.nivel] ?? [0, 1e9];
    if (n < a || n > b) (n < a * 0.8 || n > b * 1.25 ? E : A)(arq, i, `${n} ${ja ? "letras" : "palavras"} (${x.nivel}: de ${a} a ${b})`);
    const pal = x.palavras ?? [];
    if (pal.length < 4 || pal.length > 6) E(arq, i, `${pal.length} palavras-chave (de 4 a 6)`);
    const baixo = " " + (ja ? tudo : tudo.toLowerCase()) + " ";
    for (const w of pal) {
      T(arq, i, w.t, "palavra-chave"); P(arq, i, w.pt, "palavra-chave pt");
      const alvo = ja ? (w.f ?? w.t) : String(w.f ?? w.t).toLowerCase(); // `f`: como a palavra aparece no texto, quando `t` é a forma de dicionário
      const pos = baixo.indexOf(alvo);
      if (pos < 0 || (!ja && !new RegExp(`(?<!\\p{L})${alvo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(baixo))) E(arq, i, `palavra-chave "${w.t}" não está no texto nessa forma`);
    }
    perguntas(arq, x, 3, fs, fs.length);
    for (const w of x.nomes ?? []) { if (!tudo.includes(w) && !(x.paragrafos.some((p) => p.q === w))) E(arq, i, `nome "${w}" não aparece`); nomes.set(w, [...(nomes.get(w) ?? []), i]); }
    if (!Array.isArray(x.nomes)) E(arq, i, "falta nomes (lista das pessoas do texto; pode ser vazia)");
    const lim = (s) => s.toLowerCase().replace(/[\p{P}\s]/gu, "");
    for (const [m, s, o] of [[finais, fs.at(-1)[0], "final"], [comecos, fs[0][0], "começo"]]) { const k = lim(s); if (m.has(k)) (o === "final" ? E : A)(arq, i, `${o} igual ao de ${m.get(k)}: "${s}"`); else m.set(k, i); }
    if (posto && !ja) {
      const apoio = new Set(pal.flatMap((w) => palavrasDe(lingua, w.t))), proprios = new Set((tudo.match(/\p{Lu}\p{L}+/gu) ?? []).map((w) => w.toLowerCase()));
      const raras = [...new Set(palavrasDe(lingua, tudo).map((w) => (lingua === "en" ? w.replace(/n['’]t$|['’](?:s|re|ll|m|ve|d)$/, "") : w)))].filter((w) => w.length > 2 && !apoio.has(w) && !(lingua !== "de" && proprios.has(w)) && postoDe(w) > RARA[x.nivel]);
      if (raras.length > (x.nivel === "A1" ? 2 : 4)) A(arq, i, `palavras difíceis para ${x.nivel}, sem apoio: ${raras.join(", ")}`);
    }
  }
  // textos de fonte livre: nada da página da fonte (botão, teste, endereço), nenhum código de HTML, nada que termine no meio, e só o que é mesmo livre
  for (const x of d.livres) {
    const linhas = x.paragrafos.map((p) => p.f.map((f) => f[0]).join(" "));
    if (!x.licenca || !x.url || !x.creditos?.length) E(x._arq, x.id, "sem licença, endereço ou crédito");
    if (!linhas.length) { E(x._arq, x.id, "vazio"); continue; }
    for (const [i, l] of [x.titulo, ...linhas].entries()) {
      if (DA_PAGINA.test(l.trim())) E(x._arq, x.id, `parágrafo ${i} é da página, e não do texto: ${l.slice(0, 60)}`);
      if (/&#?\w+;|<\/?[a-z][^>]*>|\ufffd/i.test(l)) E(x._arq, x.id, `código no parágrafo ${i}: ${l.slice(0, 80)}`);
      if (/VOA/.test(x.fonte) && DE_OUTRO.test(l)) E(x._arq, x.id, `não é só da VOA: ${l.slice(0, 100)}`);
    }
    if (/[:,;]$/.test(linhas.at(-1).trim())) E(x._arq, x.id, `termina no meio: ${linhas.at(-1).slice(-60)}`);
  }
  for (const [n, l] of nomes) if (l.length > 3) for (const i of l.slice(3)) E(d.textos.find((t) => t.id === i)._arq, i, `nome "${n}" em mais de 3 textos (${l.join(", ")})`);

  // ------------------------------------------------------------ prática
  const padroes = new Set(d.contrastes.map((c) => c.id));
  for (const x of d.contrastes) {
    const arq = "pratica/contrastes.json";
    id(arq, x, "contraste"); nivel(arq, x); P(arq, x.id, String(x.titulo ?? "").replace(/[^\p{L}\s]/gu, "").replace(/\s+/g, " ").trim(), "titulo"); P(arq, x.id, x.regra, "regra"); absoluta(arq, x.id, x.regra, "regra");
    if (!Array.isArray(x.contraste) || x.contraste.length !== 2) E(arq, x.id, "contraste: [errado, certo]"); else T(arq, x.id, x.contraste[1], "contraste certo");
    const it = x.itens ?? [];
    if (it.length < 8 || it.length > 10) E(arq, x.id, `${it.length} itens (de 8 a 10)`);
    if (it.filter((y) => (y.o ?? []).length >= 3).length < 4) E(arq, x.id, "pelo menos 4 itens com três opções");
    it.forEach((y, j) => {
      const i = `${x.id} item ${j + 1}`;
      if ((String(y.f).match(/___/g) ?? []).length !== 1) E(arq, i, `uma lacuna ___ em "${y.f}"`);
      opcoes(arq, i, y.o, y.c, 2, 3); P(arq, i, y.pt); explica(arq, i, y.e);
      if (y.o?.[y.c] !== undefined && /___/.test(y.f)) T(arq, i, completar(y.f, y.o[y.c]), "frase completa");
    });
    if (new Set(it.map((y) => y.f)).size !== it.length) E(arq, x.id, "frase repetida entre os itens");
  }
  for (const x of d.dialogos) {
    const arq = "pratica/dialogos.json", fs = x.falas ?? [];
    id(arq, x, "dialogo"); nivel(arq, x);
    if (!caps.has(x.capacidade)) E(arq, x.id, `capacidade "${x.capacidade}" não existe`);
    P(arq, x.id, x.titulo, "titulo");
    if (fs.length < 8 || fs.length > 12) E(arq, x.id, `${fs.length} falas (de 8 a 12)`);
    for (const q of new Set(fs.map((f) => f.q))) { if (!["f", "m"].includes(x.vozes?.[q])) E(arq, x.id, `voz de ${q}`); if (!x.nomes?.[q]) E(arq, x.id, `nome de ${q}`); }
    if (!x.vozes?.[x.eu]) E(arq, x.id, `eu ("${x.eu}") não é um dos papéis`);
    if (Object.values(x.vozes ?? {}).join() === "f,f" || Object.values(x.vozes ?? {}).join() === "m,m") A(arq, x.id, "duas vozes do mesmo gênero ficam parecidas");
    fs.forEach((f, j) => { T(arq, `${x.id} fala ${j + 1}`, f.t); P(arq, `${x.id} fala ${j + 1}`, f.pt); });
    perguntas(arq, x, 2, fs, fs.length);
  }
  for (const x of d.situacoes) {
    const arq = "pratica/situacoes.json", nos = x.nos ?? {};
    id(arq, x, "situacao"); nivel(arq, x);
    if (!caps.has(x.capacidade)) E(arq, x.id, `capacidade "${x.capacidade}" não existe`);
    P(arq, x.id, x.titulo, "titulo"); P(arq, x.id, x.papel, "papel");
    if (!["f", "m"].includes(x.voz)) E(arq, x.id, `voz "${x.voz}"`);
    const visto = new Set(), fila = [x.inicio];
    while (fila.length) {
      const k = fila.pop(); if (visto.has(k)) continue; visto.add(k);
      const no = nos[k];
      if (!no) { E(arq, x.id, `o nó "${k}" não existe`); continue; }
      T(arq, `${x.id}/${k}`, no.t); P(arq, `${x.id}/${k}`, no.pt);
      if (no.fim) continue;
      if (!no.opcoes && !no.livre) E(arq, `${x.id}/${k}`, "sem opcoes, livre nem fim");
      for (const o of no.opcoes ?? []) { T(arq, `${x.id}/${k}`, o.t, "opção"); P(arq, `${x.id}/${k}`, o.pt, "opção pt"); if (o.quase && !o.motivo) E(arq, `${x.id}/${k}`, `"${o.t}" é quase e não diz o motivo`); fila.push(o.vai); }
      if (no.opcoes && no.opcoes.filter((o) => !o.quase).length < 1) E(arq, `${x.id}/${k}`, "nenhuma opção certa");
      if (no.livre) {
        const l = no.livre, s = (v) => v.toLowerCase();
        P(arq, `${x.id}/${k}`, l.pede, "pede"); T(arq, `${x.id}/${k}`, l.modelo, "modelo");
        if (!l.aceita?.length) E(arq, `${x.id}/${k}`, "aceita vazio");
        else if (!l.aceita.some((a) => s(l.modelo).includes(s(a)))) E(arq, `${x.id}/${k}`, "o modelo não passa no próprio aceita");
        if ((l.recusa ?? []).some((a) => s(l.modelo).includes(s(a)))) E(arq, `${x.id}/${k}`, "o modelo cai no recusa");
        fila.push(l.vai);
      }
    }
    for (const k of Object.keys(nos)) if (!visto.has(k)) E(arq, `${x.id}/${k}`, "ninguém chega neste nó");
    if (![...visto].some((k) => nos[k]?.fim)) E(arq, x.id, "não tem fim");
  }
  {
    const arq = "pratica/sistema.json", sem = (s) => String(s).toLowerCase().replace(/[\p{P}\s]/gu, "");
    for (const k of ["transformar", "corrigir", "natural"]) for (const x of d.sistema[k]) {
      id(arq, x, k); nivel(arq, x);
      if (k === "natural") { T(arq, x.id, x.a, "a"); T(arq, x.id, x.b, "b"); if (!["a", "b"].includes(x.c)) E(arq, x.id, `c é "a" ou "b"`); if (sem(x.a) === sem(x.b)) E(arq, x.id, "a e b iguais"); explica(arq, x.id, x.e); continue; }
      if (k === "transformar") { T(arq, x.id, x.f, "f"); P(arq, x.id, x.pede, "pede"); } else explica(arq, x.id, x.e);
      if (!x.r?.length) E(arq, x.id, "sem resposta"); else x.r.forEach((r) => T(arq, x.id, r, "resposta"));
      if (x.r?.some((r) => sem(r) === sem(x.f))) E(arq, x.id, "a resposta é igual à frase dada");
      if (padroes.size && !padroes.has(x.padrao)) E(arq, x.id, `padrao "${x.padrao}" não é um contraste`);
    }
  }
  for (const x of d.perguntas) {
    const arq = "pratica/perguntas.json";
    id(arq, x, "pergunta"); nivel(arq, x); T(arq, x.id, x.t); P(arq, x.id, x.pt); T(arq, x.id, x.ajuda, "ajuda"); T(arq, x.id, x.modelo, "modelo");
    if (!caps.has(x.capacidade)) E(arq, x.id, `capacidade "${x.capacidade}" não existe`);
    const n = String(x.modelo).split(ja ? /[。？！]/ : /[.?!…]+(?:\s|$)/).filter((s) => s.trim()).length;
    if (n < 2 || n > 4) A(arq, x.id, `modelo com ${n} frases (de 2 a 4)`);
  }
  {
    const arq = "pratica/ditado.json", vistas = new Set();
    for (const x of d.ditado) {
      id(arq, x, "ditado"); nivel(arq, x); T(arq, x.id, x.t); P(arq, x.id, x.pt);
      if (!["Tatoeba", "Ritfer"].includes(x.fonte)) E(arq, x.id, `fonte "${x.fonte}"`);
      if (x.fonte === "Tatoeba" && !(x.ids?.length === 2 && x.autores?.length === 2)) E(arq, x.id, "falta o id ou o autor do Tatoeba");
      const k = String(x.t).toLowerCase(); if (vistas.has(k)) E(arq, x.id, "frase repetida"); vistas.add(k);
    }
  }
  for (const p of d.proprios) {
    const arq = p._arq;
    if (!p.ex || !p.titulo) E(arq, "", "falta ex ou titulo");
    if (!MOTORES.includes(p.motor)) E(arq, p.ex, `motor "${p.motor}"`);
    if (!FRENTES.includes(p.frente)) E(arq, p.ex, `frente "${p.frente}"`);
    if (!p.como) E(arq, p.ex, "falta como (uma linha que diz o que fazer)"); else P(arq, p.ex, p.como, "como");
    if (!p.itens?.length) { E(arq, p.ex, "sem itens"); continue; }
    if (p.motor !== "pares" && p.itens.length < 24) A(arq, p.ex, `${p.itens.length} itens (pelo menos 24: três rodadas de 8)`);
    for (const x of p.itens) {
      id(arq, x, p.ex);
      const motor = x.motor ?? p.motor; // um item pode usar outra tela
      if (!MOTORES.includes(motor)) E(arq, x.id, `motor "${motor}"`);
      if (motor === "pares") {
        P(arq, x.id, x.dica, "dica"); if (!x.titulo) E(arq, x.id, "sem titulo");
        const treino = (x.pares ?? []).filter((y) => y[2] !== "controle");
        if (treino.length < 4) E(arq, x.id, `${treino.length} pares de treino (pelo menos 4)`);
        if ((x.pares ?? []).length === treino.length) E(arq, x.id, "falta o par de controle");
        for (const y of x.pares ?? []) { T(arq, x.id, y[0], "par"); T(arq, x.id, y[1], "par"); if (y[0] === y[1]) E(arq, x.id, `par igual: ${y[0]}`); }
        continue;
      }
      if (motor === "escrita") { if (!x.sinal || !x.som) E(arq, x.id, "falta sinal ou som"); continue; }
      nivel(arq, x); P(arq, x.id, x.pt); if (motor !== "lacunas") explica(arq, x.id, x.e); // completar de ouvido não pede explicação
      if (motor === "escolha" || motor === "duplo") {
        if (!x.f && !x.pergunta) E(arq, x.id, "falta f ou pergunta");
        if (x.pergunta) P(arq, x.id, x.pergunta, "pergunta");
        opcoes(arq, x.id, x.o, x.c, 2, 4);
        if (motor === "duplo") opcoes(arq, x.id, x.o2, x.c2, 2, 4);
        if (x.f) { const s = /___/.test(x.f) ? completar(x.f, x.o?.[x.c] ?? "") : x.f; T(arq, x.id, s, "frase"); if (x.palavra && !x.f.toLowerCase().includes(String(x.palavra).toLowerCase())) E(arq, x.id, `"${x.palavra}" não está em "${x.f}"`); }
        else (x.o ?? []).forEach((o) => T(arq, x.id, o, "opção"));
        if (x.par) { P(arq, x.id, x.par.pt, "par.pt"); T(arq, x.id, x.par.t, "par.t"); if (x.par.f) T(arq, x.id, x.par.f, "par.f"); }
      }
      if (motor === "ditado") { T(arq, x.id, x.f, "f"); if (!x.r?.length) E(arq, x.id, "faltam as respostas aceitas"); for (const r of x.r ?? []) T(arq, x.id, r, "r"); }
      if (motor === "lacunas") { T(arq, x.id, String(x.f).replace(/[[\]]/g, ""), "f"); if (!/\[[^\]]+\]/.test(x.f ?? "")) E(arq, x.id, "nenhuma palavra entre colchetes"); }
      if (motor === "tocar") {
        const alvo = x.palavra ?? x.f; T(arq, x.id, alvo, x.palavra ? "palavra" : "f"); if (x.palavra && x.f) T(arq, x.id, x.f, "f");
        const lim = (s) => String(s).replace(/\s/g, "");
        if (lim((x.partes ?? []).join("")) !== lim(alvo)) E(arq, x.id, `as partes não formam "${alvo}": ${(x.partes ?? []).join("|")}`);
        if (!x.certas?.length || x.certas.some((c) => !(c in (x.partes ?? [])))) E(arq, x.id, "certas: índices das partes a tocar");
      }
      if (motor === "montar") {
        const lim = (s) => String(s).toLowerCase().replace(/[\s\p{P}]/gu, "");
        for (const r of x.r ?? []) {
          T(arq, x.id, r, "resposta");
          const usa = (resto, livres) => !resto || livres.some((y, k) => y && resto.startsWith(y) && usa(resto.slice(y.length), livres.filter((_, q) => q !== k)));
          if (!usa(lim(r), (x.pecas ?? []).map(lim))) E(arq, x.id, `as peças não formam "${r}": ${(x.pecas ?? []).join(" | ")}`);
        }
        if (!x.r?.length) E(arq, x.id, "sem resposta");
      }
    }
  }
  {
    const arq = "pratica/capacidades.json";
    const tem = { dialogo: new Set(d.dialogos.map((x) => x.id)), contraste: padroes, situacao: new Set(d.situacoes.map((x) => x.id)), fala: new Set(d.perguntas.map((x) => x.id)), texto: new Set(d.textos.map((x) => x.id)) };
    const usados = new Set();
    for (const x of d.capacidades) {
      id(arq, x, "capacidade"); nivel(arq, x); P(arq, x.id, x.titulo, "titulo"); P(arq, x.id, x.consigo, "consigo");
      if (!/^Consigo /.test(x.consigo ?? "")) E(arq, x.id, 'consigo começa com "Consigo"');
      for (const p of x.passos ?? []) {
        if (p.tipo === "proprio") { if (!d.proprios.some((y) => y.ex === p.ex)) E(arq, x.id, `exercício "${p.ex}" não existe`); continue; }
        if (!tem[p.tipo]) E(arq, x.id, `passo "${p.tipo}"`); else if (!tem[p.tipo].has(p.id)) E(arq, x.id, `${p.tipo} "${p.id}" não existe`);
        if (p.tipo === "contraste") usados.add(p.id);
      }
      if ((x.passos ?? []).length < 4) A(arq, x.id, `${(x.passos ?? []).length} passos`);
    }
    if (d.capacidades.length) for (const c of padroes) if (!usados.has(c)) E(arq, c, "contraste fora da trilha");
  }
  return { erros, avisos };
}

/** Quanto há de cada coisa, contra a régua. */
export function contar(d) {
  return {
    textos: d.textos.length, contrastes: d.contrastes.length, dialogos: d.dialogos.length, situacoes: d.situacoes.length,
    sistema: d.sistema.transformar.length + d.sistema.corrigir.length + d.sistema.natural.length,
    perguntas: d.perguntas.length, ditado: d.ditado.length, capacidades: d.capacidades.length,
    proprios: d.proprios.reduce((s, p) => s + (p.itens?.length ?? 0), 0),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [lingua, filtro = ""] = process.argv.slice(2);
  if (!["en", "es", "fr", "de", "ja"].includes(lingua)) { console.error("uso: node conteudo/ferramentas/conferir.mjs en|es|fr|de|ja [arquivo]"); process.exit(2); }
  const d = ler(lingua), { erros, avisos } = conferir(d, filtro);
  const mostra = (nome, l) => { for (const [a, i, m] of l.slice(0, 120)) console.log(`${nome} ${a} ${i}: ${m}`); if (l.length > 120) console.log(`... e mais ${l.length - 120}`); };
  mostra("ERRO", erros); mostra("aviso", avisos);
  const c = contar(d);
  if (!filtro) console.log("régua:", Object.entries(REGUA).map(([k, n]) => `${k} ${c[k]}/${n}`).join(", ") + `, itens próprios ${c.proprios}`);
  else console.log("textos nos arquivos conferidos:", d.textos.filter((t) => t._arq.includes(filtro)).length);
  console.log(`${erros.length} erros, ${avisos.length} avisos`);
  process.exitCode = erros.length ? 1 : 0;
}
