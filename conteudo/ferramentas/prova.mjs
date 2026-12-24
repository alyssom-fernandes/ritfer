// Ritfer: a prova dos pacotes publicados (ui/public/pacotes). Cada língua da lista tem de estar inteira, em dia com
// conteudo/<l>, com a aspa dela, com som em toda fala e com a origem de tudo.
// Uso: node conteudo/ferramentas/prova.mjs [PASTA dos pacotes]
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { inteirasDe } from "./inteiras-ja.mjs";
import { ptEstranho } from "./pt.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { conferir, ler } from "./conferir.mjs";
import { comPares, conteudoDoPacote } from "./montar-lingua.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pasta = resolve(process.argv[2] ?? join(RAIZ, "ui", "public", "pacotes"));
const lista = JSON.parse(readFileSync(join(pasta, "linguas.json"), "utf8"));
let n = 0, ruins = 0;
const certo = (ok, oque) => { n++; if (!ok) { ruins++; if (ruins <= 60) console.log("ERRO " + oque); } };
const ESTRANHA = { en: /[«»„「」]/, es: /[«»„「」]/, fr: /[“”„「」]/, de: /[«»”「」]/, ja: /[“”„«»]/ };

for (const x of lista) {
  const l = x.lingua, dir = join(pasta, l), m = JSON.parse(readFileSync(join(dir, "manifesto.json"), "utf8"));
  certo(!m.parcial, `${l}: pacote pela metade na lista`);
  certo(m.versao === x.versao, `${l}: a lista diz versão ${x.versao}, o pacote é ${m.versao}`);
  // ---- os arquivos
  const arqs = new Map(Object.values(m.partes).flat().map((a) => [a[0], a]));
  for (const [parte, as] of Object.entries(m.partes)) certo(x.bytes[parte] === as.reduce((s, a) => s + a[1], 0), `${l}: tamanho de ${parte} na lista`);
  const lidos = new Map();
  for (const [nome, tam, aberto, sha] of arqs.values()) {
    const arq = join(dir, nome);
    if (!existsSync(arq)) { certo(false, `${l}: falta ${nome}`); continue; }
    const b = readFileSync(arq);
    certo(b.length === tam && createHash("sha256").update(b).digest("hex").slice(0, 12) === sha, `${l}: ${nome} não é o do manifesto`);
    certo(b.length < 25 * 1024 * 1024, `${l}: ${nome} passa de 25 MiB`);
    if (nome.startsWith("audio-")) lidos.set(nome, b); else { const t = gunzipSync(b); certo(t.length === aberto, `${l}: ${nome} aberto tem outro tamanho`); lidos.set(nome, t); }
  }
  for (const f of readdirSync(dir)) if (/-[0-9a-f]{12}\.bin$/.test(f)) certo(arqs.has(f), `${l}: sobrou ${f}`);
  const abre = (nome) => JSON.parse(lidos.get(m.arquivos[nome]).toString("utf8"));
  // ---- em dia com a fonte, sem erro
  const d = ler(l);
  const { erros } = conferir(d);
  certo(!erros.length, `${l}: ${erros.length} erros no conteúdo (${erros[0]})`);
  const pronto = conteudoDoPacote(l, comPares(l, d));
  for (const nome of ["textos", "livres", "pratica"]) if (nome !== "livres" || pronto.livres.length) certo(JSON.stringify(abre(nome)) === JSON.stringify(pronto[nome]), `${l}: ${nome} mudou em conteudo/${l} e o pacote não foi montado de novo`);
  // ---- o texto
  const anda = (v, k, onde) => {
    if (typeof v === "string") { certo(!/\[object|undefined|\bNaN\b/.test(v), `${l}: ${onde} "${v.slice(0, 60)}"`); if (k === "t" || k === "f") certo(!ESTRANHA[l].test(v), `${l}: aspa de outra língua em ${onde}: ${v.slice(0, 70)}`); }
    else if (Array.isArray(v)) v.forEach((y) => anda(y, k, onde));
    else if (v && typeof v === "object") for (const [c, y] of Object.entries(v)) if (!c.startsWith("pt") && c !== "titulo_pt") anda(y, c, v.id ?? onde);
  };
  anda(pronto.textos, "", "textos"); anda(pronto.pratica, "", "prática");
  for (const t of pronto.livres) certo(!!(t.fonte?.licenca ?? t.licenca ?? t.credito), `${l}: ${t.id} sem licença`);
  // ---- o dicionário
  const dic = abre("dicionario"), fr = abre("frequencia"), fo = abre("formas");
  let comPt = 0;
  for (const [w, v] of Object.entries(dic)) {
    if (v.sentidos.some((s) => s.pt.length)) comPt++;
    // português de hoje e do Brasil, sem sobra de verbete ("cinqüenta", "por exemplo)", "de/em equipe")
    for (const s of v.sentidos) for (const p of s.pt) if (ptEstranho(p)) certo(false, `${l}: tradução malfeita em ${w}: "${p}"`);
    if (!v.sentidos.every((s) => s.pt.every((p) => typeof p === "string" && p) && (s.defs ?? []).every((y) => typeof y === "string"))) certo(false, `${l}: verbete ${w} com sentido que não é texto`);
  }
  certo(comPt >= 15000, `${l}: ${comPt} palavras com português`);
  certo(comPt === m.contagens.palavras, `${l}: o manifesto diz ${m.contagens.palavras} palavras, são ${comPt}`);
  // letra solta fica fora do dicionário de propósito (era "m: frade"), então não entra na conta
  // "peter: -" na revisão é decisão (nome de gente não vira cartão), não buraco
  const revisao = join(RAIZ, "conteudo", l, "revisao.txt"), fora = new Set(existsSync(revisao) ? readFileSync(revisao, "utf8").split(/\r?\n/).filter((x) => x.endsWith(": -")).map((x) => x.slice(0, -3)) : []);
  const semNada = fr.slice(0, 2000).filter((w) => [...w].length > 1 && !(l === "ja" && /^[a-z]+$/.test(w)) && !fora.has(w) && ![w, ...[fo[w] ?? []].flat(), ...(l === "ja" ? inteirasDe(w) : [])].some((x) => Object.hasOwn(dic, x)));
  // (no japonês, o que vem em letras latinas é só isso: "the", "twitter", "kg")
  // nome de gente e de lugar, sigla e palavra inglesa da internet não têm verbete em português
  certo(semNada.length <= 32, `${l}: ${semNada.length} das 2.000 mais comuns fora do dicionário (${semNada.slice(0, 12).join(", ")})`);
  // ---- item da prática com fala e sem a chave do som ficaria mudo no app
  const comSom = abre("pratica"), mudos = [...["transformar", "corrigir", "natural"].flatMap((k) => comSom.sistema[k]), ...comSom.perguntas, ...comSom.ditado, ...comSom.contrastes.flatMap((x) => x.itens), ...comSom.dialogos.flatMap((x) => x.falas)].filter((x) => !x.a);
  certo(!mudos.length, `${l}: ${mudos.length} itens da prática sem a chave do som (ex.: ${JSON.stringify(mudos[0])?.slice(0, 80)})`);
  let pares = 0;
  // ---- par de sons: numa mesma voz, as duas palavras têm som; e em mais de uma voz, para o ouvido não aprender só uma
  for (const p of [comSom.proprios ?? []].flat().filter((x) => x.motor === "pares" || x.itens?.some((y) => y.sons))) for (const g of p.itens) if (g.sons) for (const [a, b] of g.pares) { const q = g.sons[a].filter((x, i) => x && g.sons[b][i]).length; certo(q >= 2, `${l}: ${a} × ${b} com ${q} vozes`); pares++; }
  // ---- o som
  const ix = abre("falas");
  for (const f of pronto.falas) {
    const y = ix.f[f.k];
    if (!y) { certo(false, `${l}: sem som: ${f.t}`); continue; }
    const b = lidos.get(ix.lotes[y[0]]), ini = b?.subarray(y[1], y[1] + 3);
    certo(!!b && y[1] + y[2] <= b.length && y[3] >= 150 && (ini.toString("latin1") === "ID3" || (ini[0] === 0xff && (ini[1] & 0xe0) === 0xe0)), `${l}: som quebrado: ${f.t}`);
  }
  // ---- a origem
  certo(m.fontes.length > 0 && m.fontes.every((f) => f.nome && f.url && f.licenca && f.usa), `${l}: fonte sem nome, endereço, licença ou uso`);
  certo(!m.fontes.some((f) => /\bNC\b|não comercial/i.test(f.licenca)), `${l}: licença não comercial`);
  console.log(`${l}: ${m.contagens.textos} textos, ${pares} pares de sons, ${m.contagens.palavras} palavras, ${Object.keys(ix.f).length} falas, versão ${m.versao}`);
}
console.log(ruins ? `${ruins} de ${n} conferências com erro` : `pacotes: ${n} conferências, tudo certo (${lista.map((x) => x.lingua).join(", ") || "nenhuma língua"})`);
process.exit(ruins ? 1 : 0);
