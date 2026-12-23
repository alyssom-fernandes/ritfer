// Ritfer: confere os baralhos prontos (conteudo/materias) contra a régua de docs/baralhos-prontos.md.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
//   node conteudo/ferramentas/conferir-baralhos.mjs            todos
//   node conteudo/ferramentas/conferir-baralhos.mjs capitais   um só, com os avisos
//
// Erro reprova (saída 1). Aviso é para olhar: pode estar certo.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..", "materias");
/** só licença que deixa redistribuir e adaptar, sem trava comercial */
export const LICENCAS = /^(domínio público|ato oficial \(Lei 9\.610, art\. 8º, IV\)|CC0 1\.0|CC BY(-SA)? (2\.0|2\.5|3\.0|4\.0)( [A-Z]{2})?|feito para o Ritfer)$/;
const TIPOS = { basico: ["frente", "verso"], invertido: ["frente", "verso"], digitar: ["frente", "verso"], lacuna: ["texto"], imagem: ["imagem", "mascaras"] };
const CAMPOS = new Set(["k", "a", "tipo", "frente", "verso", "texto", "extra", "imagem", "mascaras", "cabecalho", "fonte"]);
const MARCAS = /^<\/?(b|i|sub|sup|br|ul|li)\s*\/?>$/;
const DIA = /^20\d\d-\d\d-\d\d$/;

export const semMarcas = (h) => String(h ?? "").replace(/<br\s*\/?>|<\/li>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export const semLacuna = (t) => String(t ?? "").replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, "$1");
const chave = (t) => semMarcas(t).toLowerCase().replace(/[.!?:;]+$/, "");
const palavras = (t) => semMarcas(t).split(" ").filter(Boolean).length;

/** Largura e altura de PNG, JPEG, WebP e SVG, lidas do arquivo. */
export function medidas(caminho) {
  const b = readFileSync(caminho), s = b.toString("latin1", 0, 16);
  if (s.startsWith("\x89PNG")) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") {
    const q = b.toString("latin1", 12, 16);
    if (q === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (q === "VP8L") { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  const v = /viewBox="([\d.\-\s,]+)"/.exec(b.toString("utf8", 0, 4000));
  if (v) { const [, , l, a] = v[1].trim().split(/[\s,]+/).map(Number); return [l, a]; }
  return null;
}

/** quantos cartões uma nota rende: um por parte escondida ou por lacuna numerada, dois quando também pergunta ao contrário */
export const rende = (c) => (c.tipo === "invertido" ? 2 : c.tipo === "imagem" ? c.mascaras?.length ?? 0 : c.tipo === "lacuna" ? new Set([...String(c.texto).matchAll(/\{\{c(\d+)::/g)].map((m) => m[1])).size : 1);

export function conferir(id) {
  const erros = [], avisos = [], E = (m) => erros.push(m), A = (m) => avisos.push(m), pasta = join(RAIZ, id);
  let b;
  try { b = JSON.parse(readFileSync(join(pasta, "baralho.json"), "utf8")); } catch (e) { return { id, erros: [`baralho.json não abre: ${e.message}`], avisos, cartoes: 0 }; }
  if (b.id !== id) E(`id "${b.id}" não é o nome da pasta`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.id ?? "")) E("id fora do formato");
  if (!b.nome || b.nome.length > 28) E(`nome com ${b.nome?.length ?? 0} letras (até 28)`);
  if (!b.resumo || palavras(b.resumo) > 12) E(`resumo com ${palavras(b.resumo)} palavras (até 12)`);
  if (!b.area) E("falta a área");
  if (!b.fontes?.length) E("falta fonte");
  for (const f of b.fontes ?? []) {
    if (/\(s\)|\.json|cada um/.test(f.nome ?? "")) E(`nome de fonte que não se lê bem na tela: ${f.nome}`);
    if (!f.nome || !DIA.test(f.em ?? "")) E(`fonte sem nome ou sem data: ${JSON.stringify(f).slice(0, 90)}`);
    if (!LICENCAS.test(f.licenca ?? "")) E(`licença fora da lista: "${f.licenca}"`);
    if (!f.url && f.licenca !== "feito para o Ritfer") E(`fonte sem endereço: ${f.nome}`);
  }

  // as imagens: cada uma registrada, e cada registro com arquivo
  const midia = existsSync(join(pasta, "midia.json")) ? JSON.parse(readFileSync(join(pasta, "midia.json"), "utf8")) : [];
  const arquivos = existsSync(join(pasta, "midia")) ? readdirSync(join(pasta, "midia")) : [], registro = new Map(midia.map((m) => [m.arquivo, m])), usadas = new Set();
  let peso = 0;
  for (const a of arquivos) {
    const t = statSync(join(pasta, "midia", a)).size; peso += t;
    if (!registro.has(a)) E(`imagem sem registro em midia.json: ${a}`);
    if (!/^[a-z0-9-]+\.(png|jpg|webp|svg)$/.test(a)) E(`nome de imagem fora do formato: ${a}`);
    if (t > 200 * 1024) E(`imagem com ${Math.round(t / 1024)} KB: ${a}`); else if (t > 60 * 1024) A(`imagem com ${Math.round(t / 1024)} KB: ${a}`);
  }
  if (peso > 4 * 1024 * 1024) E(`as imagens somam ${(peso / 1048576).toFixed(1)} MB (até 4)`);
  for (const m of midia) {
    if (!arquivos.includes(m.arquivo)) E(`midia.json cita um arquivo que não existe: ${m.arquivo}`);
    if (!m.titulo || !DIA.test(m.em ?? "")) E(`imagem sem título ou sem o dia da conferência: ${m.arquivo}`);
    if (!LICENCAS.test(m.licenca ?? "")) E(`${m.arquivo}: licença fora da lista: "${m.licenca}"`);
    if (m.licenca !== "feito para o Ritfer" && !/^https:\/\//.test(m.origem ?? "")) E(`${m.arquivo}: falta a página de origem`);
    if (/^CC BY/.test(m.licenca ?? "") && !m.autor) E(`${m.arquivo}: ${m.licenca} exige o autor`);
  }

  const l = b.cartoes ?? [], ks = new Set(), frentes = new Map(), assuntos = new Map();
  if (l.length < 20) E(`só ${l.length} cartões`);
  for (const c of l) {
    const q = `${c.k ?? "?"}: `;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.k ?? "")) E(`${q}chave fora do formato`);
    if (ks.has(c.k)) E(`${q}chave repetida`); ks.add(c.k);
    if (!TIPOS[c.tipo]) { E(`${q}tipo "${c.tipo}"`); continue; }
    for (const n of TIPOS[c.tipo]) if (!c[n] || !c[n].length) E(`${q}falta ${n}`);
    for (const n of Object.keys(c)) if (!CAMPOS.has(n)) E(`${q}campo desconhecido: ${n}`);
    if (c.a !== undefined && (!c.a.trim() || c.a.includes("::"))) E(`${q}assunto inválido`);
    assuntos.set(c.a ?? "", (assuntos.get(c.a ?? "") ?? 0) + 1);
    for (const n of ["frente", "verso", "texto", "extra", "cabecalho"]) {
      const v = c[n]; if (v === undefined) continue;
      if (typeof v !== "string") { E(`${q}${n} não é texto`); continue; }
      for (const m of v.replace(/\\\([\s\S]*?\\\)/g, "").match(/<[^>]*>/g) ?? []) if (!MARCAS.test(m)) E(`${q}marcação ${m} em ${n}`);
      if (/\s{2,}|^\s|\s$/.test(v)) E(`${q}espaço sobrando em ${n}`);
      if (/[“”]/.test(v) && /"/.test(v)) A(`${q}aspas de dois tipos em ${n}`);
      if ((v.match(/\\\(/g) ?? []).length !== (v.match(/\\\)/g) ?? []).length) E(`${q}fórmula sem fechar em ${n}`);
      if (/�|Ã[£©§³¡]/.test(v)) E(`${q}letra quebrada em ${n}`);
    }
    if (c.frente !== undefined) {
      const f = chave(c.frente) + (c.imagem ? `|${c.imagem}` : "");
      if (frentes.has(f)) E(`${q}mesma frente de ${frentes.get(f)}: ${semMarcas(c.frente).slice(0, 60)}`); frentes.set(f, c.k);
      if (semMarcas(c.frente).length > 220) E(`${q}frente com ${semMarcas(c.frente).length} letras (até 220)`);
      const v = semMarcas(c.verso).length; if (v > 200) E(`${q}verso com ${v} letras (até 200)`); else if (v > 60 && c.tipo !== "basico") A(`${q}verso com ${v} letras`);
      if (chave(c.frente) === chave(c.verso)) E(`${q}frente e verso iguais`);
      if (c.tipo === "digitar" && v > 24) E(`${q}resposta de digitar com ${v} letras (até 24)`);
      if (c.tipo === "invertido") { const d = `<${chave(c.verso)}`; if (frentes.has(d)) A(`${q}o verso também é o de ${frentes.get(d)}: no sentido inverso há duas respostas`); frentes.set(d, c.k); }
      if (c.tipo !== "invertido" && c.frente.length > 12 && !/[?:…]$|___/.test(semMarcas(c.frente)) && !c.imagem) A(`${q}a frente não termina em pergunta: ${semMarcas(c.frente).slice(0, 50)}`);
    }
    if (c.tipo === "lacuna") {
      const nums = [...String(c.texto).matchAll(/\{\{c(\d+)::([\s\S]*?)\}\}/g)], limpo = semMarcas(semLacuna(c.texto));
      if (!nums.length) E(`${q}lacuna sem {{c1::…}}`);
      if (new Set(nums.map((m) => m[1])).size > 3) E(`${q}mais de três lacunas numa nota`);
      if (limpo.length > 420) E(`${q}texto com ${limpo.length} letras (até 420)`); else if (limpo.length > 260) A(`${q}texto com ${limpo.length} letras`);
      for (const m of nums) if (semMarcas(m[2]).length > 70) E(`${q}lacuna com ${semMarcas(m[2]).length} letras (até 70)`);
      const f = `lac|${chave(semLacuna(c.texto))}|${nums.map((m) => m[2]).join("|")}`; if (frentes.has(f)) E(`${q}repete ${frentes.get(f)}`); frentes.set(f, c.k);
    }
    if (c.extra && (c.tipo === "digitar" || c.tipo === "invertido")) E(`${q}o tipo ${c.tipo} não tem extra: ele entraria na resposta`);
    if (c.imagem && c.tipo !== "basico" && c.tipo !== "imagem") E(`${q}imagem só em basico e imagem`);
    if (c.imagem) { usadas.add(c.imagem); if (!arquivos.includes(c.imagem)) E(`${q}imagem que não existe: ${c.imagem}`); }
    if (c.tipo === "imagem" && Array.isArray(c.mascaras)) {
      const m = c.mascaras, med = arquivos.includes(c.imagem) ? medidas(join(pasta, "midia", c.imagem)) : null;
      if (m.length > 24) E(`${q}${m.length} máscaras numa imagem (até 24)`);
      if (new Set(m.map((x) => chave(x.r))).size !== m.length) E(`${q}rótulo repetido entre as máscaras`);
      m.forEach((x, i) => {
        const w = `${q}máscara ${i + 1} (${x.r ?? "sem rótulo"}): `;
        if (!x.r) E(`${w}falta r`);
        if (![x.x, x.y, x.w, x.h].every((n) => typeof n === "number" && n >= 0 && n <= 1) || x.x + x.w > 1.0005 || x.y + x.h > 1.0005) E(`${w}fora da imagem`);
        if (med && (x.w * med[0] < 12 || x.h * med[1] < 10)) E(`${w}pequena demais`);
        for (const y of m.slice(i + 1)) { const l1 = Math.min(x.x + x.w, y.x + y.w) - Math.max(x.x, y.x), a1 = Math.min(x.y + x.h, y.y + y.h) - Math.max(x.y, y.y); if (l1 > 0 && a1 > 0 && (l1 * a1) / Math.min(x.w * x.h, y.w * y.h) > 0.08) E(`${w}cobre a de ${y.r}`); }
      });
    }
  }
  const am = l.find((c) => c.k === b.amostra);
  if (!am) E(`amostra "${b.amostra}" não é a chave de um cartão`); else if (semMarcas(semLacuna(am.texto ?? am.frente ?? am.cabecalho)).length > 90) E("a amostra passa de 90 letras");
  if (b.capa && !existsSync(join(pasta, b.capa))) E(`a capa não existe: ${b.capa}`); else if (b.capa && statSync(join(pasta, b.capa)).size > 12 * 1024) E("a capa passa de 12 KB");
  if (!b.capa && am?.imagem) E("a amostra tem imagem: falta a capa");
  for (const a of arquivos) if (!usadas.has(a)) E(`imagem que nenhum cartão usa: ${a}`);
  if (assuntos.has("") && l.length > 40) E(`${assuntos.get("")} cartões sem assunto`);
  if (assuntos.size > 12) E(`${assuntos.size} assuntos (até 12)`);
  for (const [a, n] of assuntos) if (a && n < 5) A(`o assunto "${a}" tem só ${n}`);
  const lados = l.reduce((s, c) => s + rende(c), 0);
  return { id, erros, avisos, cartoes: lados, notas: l.length, assuntos: assuntos.size, imagens: arquivos.length, peso };
}

if (process.argv[1]?.endsWith("conferir-baralhos.mjs")) {
  const quais = process.argv.slice(2), todos = quais.length ? quais : readdirSync(RAIZ, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  let ruim = 0;
  for (const id of todos) {
    const r = conferir(id); ruim += r.erros.length;
    console.log(`${r.erros.length ? "FALHOU" : "ok    "} ${id}: ${r.cartoes} cartões em ${r.notas ?? 0} notas, ${r.assuntos ?? 0} assuntos, ${r.imagens ?? 0} imagens (${Math.round((r.peso ?? 0) / 1024)} KB); ${r.erros.length} erros, ${r.avisos.length} avisos`);
    for (const e of r.erros.slice(0, 40)) console.log("   erro ", e); if (r.erros.length > 40) console.log(`   … e mais ${r.erros.length - 40}`);
    if (quais.length) { for (const a of r.avisos.slice(0, 40)) console.log("   aviso", a); if (r.avisos.length > 40) console.log(`   … e mais ${r.avisos.length - 40}`); }
  }
  console.log(`${todos.length} baralhos, ${ruim} erros`);
  process.exit(ruim ? 1 : 0);
}
