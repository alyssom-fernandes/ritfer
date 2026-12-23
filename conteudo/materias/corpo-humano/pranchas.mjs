// Monta as pranchas de "partes escondidas" a partir de esquemas SVG do Wikimedia Commons.
// A máscara sai da posição do próprio <text> no SVG (medida no Chromium), nunca de olho.
// Usado por corpo-humano e celula. Roda pela trava do navegador.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { motor } from "../../../ui/tools/motor.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const CACHE = join(RAIZ, "dados/nivel-mundial/dev/baralhos-textos/c");
export const EM = "2026-12-23";
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function pede(url) {
  mkdirSync(CACHE, { recursive: true });
  const f = join(CACHE, createHash("sha1").update(url).digest("hex"));
  if (existsSync(f)) return readFileSync(f);
  for (let t = 0; ; t++) {
    await dormir(2000);
    const r = await fetch(url, { headers: { "User-Agent": "baralhos/1.0" } });
    if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); writeFileSync(f, b); return b; }
    if (r.status !== 429 || t >= 6) throw new Error(`${r.status} ${url}`);
    await dormir(1000 * Math.max(+r.headers.get("retry-after") || 0, 90));
  }
}

async function metadados(titulos) {
  const u = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", formatversion: "2", prop: "imageinfo", iiprop: "extmetadata|url",
    titles: titulos.map((t) => "File:" + t).join("|"),
  });
  const j = JSON.parse(await pede(u));
  return new Map(j.query.pages.map((p) => [p.title.replace(/^File:/, ""), p.imageinfo?.[0]]));
}

function licenca(curta, origem, url) {
  const l = curta === "Public domain" ? "domínio público" : curta === "CC0" ? "CC0 1.0" : curta;
  if (!/^(domínio público|CC0 1\.0|CC BY(-SA)? (2\.0|2\.5|3\.0|4\.0)( [a-z]{2})?)$/.test(l)) throw new Error(`licença não aceita: ${curta} (${origem})`);
  return { licenca: l, licenca_url: url || origem };
}

// Alguns esquemas trazem os rótulos desenhados letra a letra (<path>). Junta as letras vizinhas de uma
// mesma linha e devolve a caixa de cada pedaço: a posição continua saindo do SVG. Roda dentro da página.
export function glifos(alt = 36) {
  const b = [...document.querySelector("svg").querySelectorAll("path,use")]
    .filter((e) => { if (e.closest("defs")) return false; const c = getComputedStyle(e), m = c.fill.match(/^rgb\((\d+), (\d+), (\d+)/); return m && c.stroke === "none" && Math.max(+m[1], +m[2], +m[3]) < 100; })
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.height > 1 && r.height <= alt && r.width > 0 && r.width <= 560)
    .map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, n: 1 }));
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i], q = b[j];
      const dx = Math.max(p.x0, q.x0) - Math.min(p.x1, q.x1), dy = Math.max(p.y0, q.y0) - Math.min(p.y1, q.y1);
      if (dx > 11 || dy > -1) continue;
      Object.assign(p, { x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1), n: p.n + q.n });
      b.splice(j--, 1); mudou = true;
    }
  }
  return b.filter((c) => c.x1 - c.x0 > 25 && c.y1 - c.y0 > 8).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
}

// Troca os textos, mede os rótulos e fotografa. Roda dentro da página.
export function ajustar(lado) {
  const s = document.querySelector("svg");
  const w = parseFloat(s.getAttribute("width")) || s.viewBox.baseVal.width;
  const h = parseFloat(s.getAttribute("height")) || s.viewBox.baseVal.height;
  if (!s.getAttribute("viewBox")) s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = lado / Math.max(w, h);
  s.setAttribute("width", Math.round(w * k * 100) / 100); s.setAttribute("height", Math.round(h * k * 100) / 100);
}

function preparar({ textos, apaga, grupos, lado, letras, sobra, centrar }) {
  const s = document.querySelector("svg");
  const w = parseFloat(s.getAttribute("width")) || s.viewBox.baseVal.width;
  const h = parseFloat(s.getAttribute("height")) || s.viewBox.baseVal.height;
  if (!s.getAttribute("viewBox")) s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = lado / Math.max(w, h);
  s.setAttribute("width", w * k); s.setAttribute("height", h * k);
  // margem a mais, em pontos da imagem final, para rótulo traduzido que fica mais comprido
  const [esq, dir] = sobra || [0, 0];
  if (esq || dir) {
    const v = s.viewBox.baseVal;
    v.x -= esq / k; v.width += (esq + dir) / k;
    s.setAttribute("width", w * k + esq + dir);
  }
  const t = [...s.querySelectorAll("text")];
  const escreve = (el, novo) => {
    const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nos = [];
    while (andar.nextNode()) if (andar.currentNode.nodeValue.trim()) nos.push(andar.currentNode);
    // lista: um pedaço por nó de texto, para manter as linhas do original
    const v = [].concat(novo);
    nos.forEach((n, i) => { n.nodeValue = v[i] ?? ""; });
  };
  // rótulo de duas linhas que fica no meio do desenho: as duas pelo centro que tinham, e desce px a mais
  const meio = {};
  for (const { i: linhas, desce = 0 } of centrar || []) {
    const rs = linhas.map((i) => t[i].getBoundingClientRect());
    for (const i of linhas) meio[i] = { x: (Math.min(...rs.map((r) => r.left)) + Math.max(...rs.map((r) => r.right))) / 2, desce };
  }
  for (const [i, novo] of Object.entries(textos || {})) {
    const el = t[i];
    if (!el) throw new Error("sem texto " + i);
    const antes = el.getBoundingClientRect();
    escreve(el, novo);
    if (meio[i]) {
      const r = el.getBoundingClientRect(), m = el.parentNode.getScreenCTM();
      el.setAttribute("transform", `translate(${(meio[i].x - (r.left + r.right) / 2) / m.a},${meio[i].desce / m.d}) ${el.getAttribute("transform") || ""}`);
      continue;
    }
    // rótulo à esquerda do desenho fica preso pela direita, para não correr por cima da linha
    if (antes.right < (w * k + esq + dir) / 2) {
      const depois = el.getBoundingClientRect();
      const d = Math.max(antes.right - depois.right, 2 - depois.left);
      const m = el.parentNode.getScreenCTM();
      el.setAttribute("transform", `translate(${d / m.a},0) ${el.getAttribute("transform") || ""}`);
    }
  }
  const caixas = grupos.map((g) => {
    const rs = g.g
      ? g.g.map((i) => { const c = letras[i]; if (!c) throw new Error("sem pedaço " + i); return { left: c.x0, top: c.y0, right: c.x1, bottom: c.y1 }; })
      : g.i.map((i) => t[i].getBoundingClientRect());
    const c = {
      r: g.r || g.novo || g.i.map((i) => { const w = document.createTreeWalker(t[i], NodeFilter.SHOW_TEXT), v = []; while (w.nextNode()) v.push(w.currentNode.nodeValue); return v.join(" ").replace(/\s+/g, " ").trim(); }).join(" "),
      x0: Math.min(...rs.map((r) => r.left)), y0: Math.min(...rs.map((r) => r.top)),
      x1: Math.max(...rs.map((r) => r.right)), y1: Math.max(...rs.map((r) => r.bottom)),
    };
    // rótulo desenhado em outra língua: cobre e escreve em português no mesmo lugar
    if (g.novo) {
      const d = document.createElement("div");
      d.textContent = g.novo;
      d.style.cssText = `position:absolute;left:${c.x0 - 2}px;top:${c.y0 - 2}px;min-width:${c.x1 - c.x0 + 4}px;height:${c.y1 - c.y0 + 4}px;`
        + `background:#fff;color:#000;font:${Math.round((c.y1 - c.y0) * 0.95)}px/${c.y1 - c.y0 + 4}px ${g.fonte || "\"Times New Roman\",serif"};white-space:nowrap;text-align:center`;
      document.body.appendChild(d);
      const n = d.getBoundingClientRect();
      Object.assign(c, { r: g.r || g.novo, x0: n.left, x1: n.right, y0: n.top, y1: n.bottom });
    }
    return g.sem ? null : c;
  });
  for (const i of apaga || []) t[i].remove();
  return { W: Math.ceil(w * k + esq + dir), H: Math.ceil(h * k), caixas: caixas.filter(Boolean) };
}

function mascaras(caixas, W, H, folga) {
  const m = caixas.map((c) => ({ r: c.r, x0: Math.max(0, c.x0 - folga), y0: Math.max(0, c.y0 - folga), x1: Math.min(W, c.x1 + folga), y1: Math.min(H, c.y1 + folga) }));
  // folgas que se cruzam: corta as duas no meio
  for (let a = 0; a < m.length; a++) for (let b = a + 1; b < m.length; b++) {
    const p = m[a], q = m[b];
    const dx = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), dy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
    if (dx <= 0 || dy <= 0) continue;
    const eixo = dy <= dx ? "y" : "x";
    const [e, d] = p[eixo + "0"] + p[eixo + "1"] <= q[eixo + "0"] + q[eixo + "1"] ? [p, q] : [q, p];
    const meio = (e[eixo + "1"] + d[eixo + "0"]) / 2;
    e[eixo + "1"] = meio - 0.5; d[eixo + "0"] = meio + 0.5;
  }
  const f = (v) => Math.round(v * 10000) / 10000;
  // na resposta o nome aparece sozinho, em letra grande: começa com maiúscula, salvo sigla como mRNA
  const nome = (t) => (/^\p{Ll}\p{Lu}/u.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
  return m.map((c) => ({ x: f(c.x0 / W), y: f(c.y0 / H), w: f((c.x1 - c.x0) / W), h: f((c.y1 - c.y0) / H), r: nome(c.r) }));
}

const ENCOLHER = `
import sys, io
from PIL import Image
a, b, limite = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = Image.open(a).convert("RGB")
lado = max(im.size)
for escala, cores in [(1,128),(1,64),(1,48),(0.9,48),(0.85,32),(0.75,32),(0.7,24),(0.6,24)]:
    j = im.resize((round(im.width*escala), round(im.height*escala)), Image.LANCZOS)
    s = io.BytesIO()
    j.quantize(cores, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(s, "PNG", optimize=True)
    w = io.BytesIO()
    j.save(w, "WEBP", quality=80 if cores >= 128 else 68 if cores >= 64 else 55 if cores >= 48 else 45, method=6)
    if b.endswith(".png") and s.tell() <= limite: open(b, "wb").write(s.getvalue()); break
    if b.endswith(".webp") and w.tell() <= limite: open(b, "wb").write(w.getvalue()); break
else:
    sys.exit("não coube: " + b)
`;

/** Devolve { cartoes, midia } e grava as imagens em <pasta>/midia. */
export async function pranchas(pasta, lista, prefixo) {
  const midiaDir = join(pasta, "midia");
  rmSync(midiaDir, { recursive: true, force: true });
  mkdirSync(midiaDir, { recursive: true });
  const meta = await metadados(lista.map((p) => p.titulo));
  // baixa tudo antes de abrir o navegador, para não segurar a vez esperando a rede
  for (const p of lista) {
    const info = meta.get(p.titulo);
    if (!info) throw new Error("não achei no Commons: " + p.titulo);
    await pede(info.url);
  }
  const nav = await motor.launch({ semLingua: true });
  const pagina = await nav.newPage();
  const cartoes = [], midia = [];
  try {
    for (const p of lista) {
      const info = meta.get(p.titulo);
      const svg = String(await pede(info.url)).replace(/^﻿/, "").replace(/<\?xml[^>]*>/, "").replace(/<!DOCTYPE[^>\[]*(\[[^\]]*\])?>/i, "");
      await pagina.setViewportSize({ width: 1300, height: 1300 });
      // entidades declaradas no DOCTYPE (Adobe) só abrem como documento XML; como HTML, são ignoradas
      await pagina.setContent(`<body style="margin:0;background:#fff">${svg}</body>`);
      await pagina.evaluate(() => document.fonts.ready);
      const grupos = p.partes.map((x) => (Array.isArray(x) ? { i: x } : typeof x === "number" ? { i: [x] } : x));
      let letras;
      if (grupos.some((g) => g.g)) { await pagina.evaluate(ajustar, 1200); letras = await pagina.evaluate(glifos, p.alturaLetra); }
      const r = await pagina.evaluate(preparar, { textos: p.textos, apaga: p.apaga, grupos, lado: 1200, letras, sobra: p.sobra, centrar: p.centrar });
      await pagina.setViewportSize({ width: r.W, height: r.H });
      const bruto = join(CACHE, p.k + ".png");
      writeFileSync(bruto, await pagina.screenshot());
      const arquivo = `${prefixo}-${p.k}.${p.webp ? "webp" : "png"}`;
      execFileSync(join(RAIZ, ".ferramentas/kokoro/Scripts/python.exe"), ["-c", ENCOLHER, bruto, join(midiaDir, arquivo), String(60 * 1024)]);
      cartoes.push({ k: "prancha-" + p.k, a: p.a, tipo: "imagem", imagem: arquivo, mascaras: mascaras(r.caixas, r.W, r.H, 4), cabecalho: p.cabecalho });
      const s = (n) => (info.extmetadata[n]?.value ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      midia.push({
        arquivo, titulo: p.cabecalho, origem: info.descriptionurl, autor: p.autor || s("Artist"),
        ...licenca(s("LicenseShortName"), info.descriptionurl, s("LicenseUrl")),
        mudou: (p.textos ? "rótulos traduzidos, " : "") + "convertida para " + (p.webp ? "WebP" : "PNG") + " e reduzida", em: EM,
      });
    }
  } finally {
    await nav.close();
  }
  return { cartoes, midia };
}

/** Lê "chave|frente|verso" por linha; "# Assunto" abre um assunto. */
export function perguntas(arquivo) {
  let a = "";
  const out = [];
  for (const l of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    if (!l.trim()) continue;
    if (l.startsWith("# ")) { a = l.slice(2).trim(); continue; }
    const [k, frente, verso, extra] = l.split("|");
    out.push({ k, a, tipo: "basico", frente, verso, ...(extra ? { extra } : {}) });
  }
  return out;
}

/** Uma linha de fonte por licença, contada a partir das imagens. */
export function fontesDe(midia) {
  return [...new Set(midia.map((m) => m.licenca))].map((licenca) => ({
    nome: ((n) => `Wikimedia Commons, ${n} ${n === 1 ? "esquema" : "esquemas"}`)(midia.filter((m) => m.licenca === licenca).length),
    url: midia.find((m) => m.licenca === licenca).origem, licenca, em: EM,
  }));
}
