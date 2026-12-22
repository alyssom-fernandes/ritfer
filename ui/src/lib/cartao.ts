// Ritfer: prepara o HTML de um cartão para o iframe isolado.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O cartão é HTML de terceiros (escopo 8 e 17.10). Ele vai num iframe com
// `sandbox` sem `allow-scripts` (nenhum script do cartão roda) e com uma CSP que
// só deixa carregar mídia da origem de mídia. O áudio sai do cartão: as marcas
// [sound:arquivo] viram uma lista que o app toca, fora do iframe.

import monaLatina from "@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2?url";
import monaEstendida from "@fontsource-variable/mona-sans/files/mona-sans-latin-ext-wdth-normal.woff2?url";
import { origemMidia, urlMidia } from "./nucleo";
import { falasDoCartao, semFalas, TTS, type Fala } from "./voz";

const SOM = /\[sound:([^\]]+)\]/g;

export function sons(html: string): string[] {
  return [...html.matchAll(SOM)].map((m) => m[1]);
}

/** `[sound:x.mp4]` é vídeo: o Anki o mostra no cartão, em vez de tocar só o som. */
export function ehVideo(nome: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogv)$/i.test(nome.trim());
}

/** O que se ouve num lado, na ordem em que aparece no HTML: sons e falas {{tts}} misturados,
 *  como no Anki. `pos` é a posição no HTML (o verso separa a pergunta da resposta por ela). */
export type ItemAudio = ({ som: string } | { fala: Fala & { voz?: string } }) & { pos: number };
export function sequenciaDeAudio(html: string): ItemAudio[] {
  const itens: ItemAudio[] = [];
  for (const m of html.matchAll(SOM)) if (!ehVideo(m[1])) itens.push({ som: m[1], pos: m.index ?? 0 });
  for (const m of html.matchAll(TTS)) {
    const [fala] = falasDoCartao(m[0]);
    if (fala) itens.push({ fala, pos: m.index ?? 0 });
  }
  return itens.sort((a, b) => a.pos - b.pos);
}

function semSons(html: string): string {
  return html.replace(SOM, (_t, nome: string) => ehVideo(nome)
    ? `<video class="ritfer-video" controls playsinline preload="metadata" data-nome="${escAttr(nome)}" src="${escAttr(urlMidia(nome))}"></video>`
    : "");
}

function escAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Nome cru de deck antigo ("50% off.jpg") não é URI válida: fica como está, sem travar o cartão. */
function decod(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Endereço de mídia que cabe em `url(...)` com ou sem aspas e dentro de `style="..."`. */
function urlParaCss(nome: string): string {
  return urlMidia(decod(nome)).replace(/[()'"\s\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
}

/** CSS do modelo: `url(_fonte.ttf)`, `url(_fundo.png)` e `@import "_estilo.css"` relativos
 *  apontam para a mídia da coleção, como no Anki (sem isso seriam lidos contra a página do app). */
function cssComMidia(css: string): string {
  return css
    .replace(/@import\s+(["'])(?!https?:|data:|blob:|\/)([^"']+)\1/gi, (_t, _q, nome: string) => `@import url("${urlParaCss(nome)}")`)
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')]+?))\s*\)/gi, (t, duplas?: string, simples?: string, cru?: string) => {
      const nome = (duplas ?? simples ?? cru ?? "").trim();
      if (!nome || /^(https?:|data:|blob:|\/|#)/i.test(nome)) return t;
      const q = duplas !== undefined ? '"' : simples !== undefined ? "'" : "";
      return `url(${q}${urlParaCss(nome)}${q})`;
    });
}

/** Troca `src="arquivo.jpg"` relativo pelo endereço da mídia da coleção; e os `url()`
 *  relativos do CSS que vem no próprio campo (`<style>` e `style="..."`). */
function midiaAbsoluta(html: string): string {
  return html
    .replace(/(\ssrc\s*=\s*)(["'])(?!https?:|data:|blob:|\/)([^"']+)\2/gi,
      (_t, a: string, q: string, nome: string) => `${a}${q}${urlMidia(decod(nome))}${q}`)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_t, a: string, css: string, b: string) => a + cssComMidia(css) + b)
    .replace(/(\sstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (t, a: string, duplas?: string, simples?: string) => {
      const css = duplas ?? simples ?? "";
      if (!/url\(/i.test(css)) return t;
      return duplas !== undefined ? `${a}"${cssComMidia(css)}"` : `${a}'${cssComMidia(css)}'`;
    });
}

/** No verso, a pergunta (antes de <hr id=answer>) e a resposta ganham invólucros: a
 *  resposta entra animada, e a pergunta pode ficar recolhida no topo num cartão longo. */
function marcarResposta(html: string): string {
  const m = html.match(/<hr id=["']?answer["']?\s*\/?>/i);
  if (!m || m.index === undefined) return html;
  const fim = m.index + m[0].length;
  return `<div class="ritfer-pergunta">${html.slice(0, m.index)}</div>${m[0]}<div class="ritfer-resposta">${html.slice(fim)}</div>`;
}

/** As cores da face em que o cartão está (tokens.css); o iframe não enxerga as variáveis do app. */
export interface Cores { texto: string; suave: string; fundo: string; fio: string }

export interface Visual {
  escuro: boolean; imagemMax: number;
  cores: Cores;
  /** o cartão ainda tem o visual padrão do Anki: ganha as cores e (com `letra`) a letra do Ritfer */
  ritfer: boolean;
  /** a letra do Ritfer nesse cartão (Ajustes > Aparência); desligada, fica a do modelo. Padrão: sim */
  letra?: boolean;
  /** o tamanho da letra escolhido, 1 = 100% (Ajustes > Aparência) */
  escala?: number;
  /** a largura do quadro, para a frase caber sem partir palavra */
  largura: number;
  /** o modelo do cartão (0 = o primeiro): o Anki põe `card{ord+1}` no body */
  ord?: number;
  /** aparelho de toque: o AnkiMobile e o AnkiDroid põem `mobile` (e `iphone`/`android`) no body */
  movel?: "iphone" | "android" | "outro";
}

/** As classes que o Anki põe no <body> do cartão (qt/aqt/theme.py e os apps de celular): o CSS
 *  de modelos usa `.card2 .x`, `.card.nightMode` e `.mobile .x`. */
export function classesDoCorpo(v: Visual): string {
  const c = ["card", `card${(v.ord ?? 0) + 1}`];
  if (v.escuro) c.push("nightMode", "night_mode");
  if (v.movel) c.push("mobile", ...(v.movel === "outro" ? [] : [v.movel]));
  return c.join(" ");
}

/** O CSS do modelo ainda é o de fábrica (do Anki ou do tipo "Ritfer Idioma")? Só esses cartões
 *  ganham a letra do Ritfer; quem mexeu no próprio modelo o vê como fez. Vale se todo seletor e
 *  toda declaração estão na lista: qualquer coisa a mais é personalização. */
const DE_FABRICA: Record<string, RegExp> = {
  ".card": /^(font-family:(arial|system-ui,sans-serif)|font-size:(20|22)px|line-height:1\.5|text-align:center|color:black|background-color:white|background:white)$/,
  ".cloze": /^(font-weight:bold|color:blue)$/,
  ".nightmode .cloze": /^color:lightblue$/,
  ".frase": /^font-size:1\.1em$/,
  ".pista": /^(opacity:\.75|font-size:\.85em|margin-top:\.6em)$/,
  ".sig,.exemplo": /^font-size:\.9em$/,
};
export function visualDeFabrica(css: string): boolean {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").toLowerCase().trim();
  const resto = limpo.replace(/([^{}]+)\{([^{}]*)\}/g, (t, sel: string, corpo: string) => {
    const regra = DE_FABRICA[sel.trim().replace(/\s*,\s*/g, ",")];
    const certas = regra && corpo.split(";").every((d) => { const x = d.trim().replace(/\s*([:,])\s*/g, "$1"); return !x || regra.test(x); });
    return certas ? "" : t;
  });
  return !resto.trim();
}

/** O corpo da frase: grande quando é curta, menor quando é longa, e nunca tão grande que a maior
 *  palavra passe da linha (nem com o tamanho escolhido nos ajustes, `escala`). */
export function corpoDaFrase(html: string, largura: number, escala = 1): number {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script").forEach((e) => e.remove());
  const texto = (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
  const n = texto.length;
  const base = n > 220 ? 18 : n > 130 ? 21 : n > 75 ? 24 : n > 44 ? 29 : 34;
  const maior = Math.max(1, ...texto.split(" ").map((p) => p.length));
  const amplo = largura >= 560;
  const util = largura - (amplo ? 100 : 44);
  return Math.max(Math.round(16 * Math.min(1, escala)), Math.floor(Math.min(base * (amplo ? 1.36 : 1) * escala, util / (maior * 0.6))));
}

/** Tamanho natural das imagens de oclusão com coordenadas antigas, em pixels (por nome). */
const tamanhos = new Map<string, { w: number; h: number }>();

/** As imagens de oclusão deste HTML cujas máscaras estão em pixels e cujo tamanho ainda
 *  não se conhece: o palco mede essas antes de desenhar (precisa da imagem carregada). */
export function imagensAMedir(html: string): string[] {
  if (!html.includes("image-occlusion-container")) return [];
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, "text/html");
  const cont = doc.getElementById("image-occlusion-container");
  const nome = cont?.querySelector("img")?.getAttribute("src");
  if (!cont || !nome || tamanhos.has(decod(nome))) return [];
  const emPixels = [...cont.ownerDocument.querySelectorAll<HTMLElement>("[data-shape]")].some(emPixel);
  return emPixels ? [decod(nome)] : [];
}
export async function medirImagens(nomes: string[]): Promise<void> {
  await Promise.all(nomes.map((nome) => new Promise<void>((pronto) => {
    const img = new Image();
    img.onload = () => { tamanhos.set(nome, { w: img.naturalWidth, h: img.naturalHeight }); pronto(); };
    img.onerror = () => pronto();
    img.src = urlMidia(nome);
  })));
}

/** Máscara gravada em pixels (Anki 23.10; desde a 23.12 o Anki grava frações da imagem). */
function emPixel(d: HTMLElement): boolean {
  const vals = ["left", "top", "width", "height", "rx", "ry"].map((k) => Number(d.getAttribute(`data-${k}`) ?? "0"));
  const pts = (d.getAttribute("data-points") ?? "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
  return [...vals, ...pts].some((v) => v > 1.0001);
}

/**
 * Oclusão de imagem do Anki sem script: o Anki desenha as máscaras num <canvas> com um
 * script (anki.imageOcclusion.setup), que não roda no iframe isolado. Aqui as máscaras
 * (divs .cloze/.cloze-inactive/.cloze-highlight com os atributos data-* da forma) viram
 * blocos posicionados por CSS sobre a imagem, com as cores padrão do Anki:
 * - retângulo: left, top, width, height;
 * - elipse: left, top e os raios rx, ry (as notas da 23.10 trazem também width e height);
 * - polígono: os pontos, por clip-path;
 * - o ângulo (em passos de 1/10000 de volta) gira a forma em torno do canto de cima à
 *   esquerda, como no fabric.js do Anki (origem left/top);
 * - coordenadas antigas em pixels viram frações pelo tamanho natural da imagem, medido
 *   antes por medirImagens(); sem a medida, a máscara não é desenhada.
 */
export function oclusaoEmCss(html: string): string {
  if (!html.includes("image-occlusion-container")) return html;
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, "text/html");
  const cont = doc.getElementById("image-occlusion-container");
  if (!cont) return html;
  cont.querySelectorAll("canvas").forEach((e) => e.remove());
  doc.querySelectorAll("script").forEach((e) => e.remove());
  doc.getElementById("err")?.remove();
  // o botão "Toggle Masks" do modelo depende de script; sem script ele não faz nada
  doc.querySelectorAll("button").forEach((e) => e.remove());
  cont.classList.add("ritfer-io");
  const nomeImg = cont.querySelector("img")?.getAttribute("src");
  const tam = nomeImg ? tamanhos.get(decod(nomeImg)) : undefined;
  for (const d of doc.querySelectorAll<HTMLElement>("[data-shape]")) {
    const tipo = d.classList.contains("cloze") ? "ativa" : d.classList.contains("cloze-highlight") ? "destaque" : "inativa";
    if (tipo === "inativa" && d.getAttribute("data-occludeinactive") !== "1") continue;
    const pixel = emPixel(d);
    if (pixel && !tam) continue;
    const fx = pixel && tam ? 1 / tam.w : 1;
    const fy = pixel && tam ? 1 / tam.h : 1;
    const n = (k: string) => Number(d.getAttribute(`data-${k}`) ?? "0");
    const m = doc.createElement("div");
    m.className = `ritfer-m ${tipo}`;
    const forma = d.getAttribute("data-shape");
    const passos = n("angle") % 10000;
    const giro = passos ? `;transform:rotate(${(passos / 10000) * 360}deg);transform-origin:0 0` : "";
    const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;
    if (forma === "polygon") {
      const pts = (d.getAttribute("data-points") ?? "").trim().split(/\s+/).map((p) => p.split(",").map(Number));
      if (!pts.length || pts.some((p) => p.length < 2 || p.some((v) => Number.isNaN(v)))) continue;
      m.setAttribute("style", `inset:0;clip-path:polygon(${pts.map(([x, y]) => `${pct(x * fx)} ${pct(y * fy)}`).join(",")})`);
    } else if (forma === "rect" || forma === "ellipse") {
      const l = n("left") * fx, t = n("top") * fy;
      const w = (forma === "ellipse" && !n("width") ? 2 * n("rx") : n("width")) * fx;
      const h = (forma === "ellipse" && !n("height") ? 2 * n("ry") : n("height")) * fy;
      if (!(w > 0 && h > 0)) continue;
      m.setAttribute("style", `left:${pct(l)};top:${pct(t)};width:${pct(w)};height:${pct(h)}${forma === "ellipse" ? ";border-radius:50%" : ""}${giro}`);
    } else continue; // texto: o Anki o desenha por cima, sem máscara
    cont.append(m);
  }
  const estilo = doc.createElement("style");
  estilo.textContent = `.ritfer-io{position:relative;display:inline-block;max-width:100%}.ritfer-io img{display:block}
.ritfer-m{position:absolute;box-sizing:border-box}.ritfer-m.ativa{background:#ff8e8e;border:1px solid #212121}
.ritfer-m.inativa{background:#ffeba2;border:1px solid #212121}.ritfer-m.destaque{border:3px solid #ff3d3d;background:transparent}`;
  doc.body.prepend(estilo);
  return doc.body.innerHTML;
}

export function documento(html: string, css: string, lado: "frente" | "verso", v: Visual): string {
  const origem = origemMidia();
  const c = v.cores;
  const escala = v.escala ?? 1;
  const px = (n: number) => Math.round(n * escala);
  // a letra do Ritfer: só no cartão de fábrica, e se não foi desligada nos ajustes
  const letra = v.ritfer && (v.letra ?? true);
  let corpo = midiaAbsoluta(semSons(semFalas(oclusaoEmCss(html))));
  const parte = lado === "verso" ? html.slice((html.match(/<hr id=["']?answer["']?\s*\/?>/i)?.index ?? -1) + 1).replace(/^hr[^>]*>/, "") : html;
  const frase = letra ? corpoDaFrase(parte, v.largura, escala) : 0;
  if (lado === "verso") corpo = marcarResposta(corpo);
  // base-uri e form-action: o cartão não troca a base dos links nem envia formulário
  // (o sandbox já barra o envio; a CSP fecha também o caminho do <base>)
  const csp = [
    "default-src 'none'",
    `style-src 'unsafe-inline' ${origem}`,
    `img-src ${origem} data:`,
    `media-src ${origem}`,
    `font-src ${origem} ${location.origin} data:`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  // O body é o .card, como no Anki (o CSS do modelo vale nele); o espaço em volta é do app
  // (body.card vence o .card do modelo), e o zoom fica num div de dentro, porque no body ele
  // somaria ao min-height de 100vh e o quadro cresceria a cada medida.
  // O cartão personalizado mantém a fonte e o tamanho do próprio modelo; o app só ajusta o fundo e
  // a cor do texto ao tema, como o Anki faz no modo noturno, e amplia 20% nas telas largas, como o
  // zoom do Anki. O cartão com o visual de fábrica (v.ritfer) usa a letra do Ritfer; com ela
  // desligada nos ajustes, fica com a letra do modelo, nas cores do cartão do Ritfer. O tamanho
  // escolhido (`escala`) vale para todos: na letra do Ritfer muda o corpo; nos outros, o zoom.
  const tema = letra
    ? `.card{background:transparent!important;color:${c.texto}!important}a{color:inherit}
body.card{font:620 ${frase}px/1.18 Mona,system-ui,sans-serif;font-stretch:108%;letter-spacing:-.018em;text-align:left;text-wrap:pretty;align-content:${lado === "frente" ? "center" : "start"}}
b,strong,.cloze{color:inherit!important;font-weight:800;font-stretch:112%;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 48%,transparent);text-decoration-thickness:3px;text-underline-offset:.17em;text-decoration-skip-ink:none}
.ritfer-pergunta{font-size:${px(v.largura >= 560 ? 20 : 17)}px;line-height:1.4;font-weight:520;font-stretch:100%;letter-spacing:0;color:${c.suave}}
.ritfer-pergunta b,.ritfer-pergunta strong{font-weight:700;font-stretch:100%;text-decoration-thickness:2px}
img,video.ritfer-video{border-radius:10px;margin:.35em 0}.frase{font-size:1em}.pista,.sig,.exemplo{font-size:max(${px(15)}px,.62em);line-height:1.4;font-weight:520;letter-spacing:0;font-stretch:100%;opacity:1;color:${c.suave}}
.ritfer-digitado,#typeans{text-align:left}code#typeans{display:block;font-size:max(${px(20)}px,.8em)}`
    : v.ritfer
      ? `.card{background:transparent!important;color:${c.texto}!important}a{color:inherit}b,strong,.cloze{color:inherit!important}.ritfer-pergunta{color:${c.suave}}`
      : v.escuro
        ? `.card{background:transparent!important;color:${c.texto}!important}a{color:${c.suave}}`
        : `.card{background:transparent!important}`;
  // zoom da letra do modelo: o tamanho escolhido e, nas telas largas, mais 20%
  const zoom = (z: number) => `.ritfer-zoom{zoom:${+z.toFixed(3)}}img{max-height:${Math.round(v.imagemMax / z)}px}`;
  return `<!DOCTYPE html><html class="${v.escuro ? "nightMode night_mode" : ""}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="color-scheme" content="${v.escuro ? "dark" : "light"}">
<style>:root{color-scheme:${v.escuro ? "dark" : "light"}}
${letra ? `@font-face{font-family:Mona;src:url(${new URL(monaEstendida, location.href).href}) format("woff2");font-weight:200 900;font-stretch:75% 125%;font-display:swap;unicode-range:U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2C60-2C7F}
@font-face{font-family:Mona;src:url(${new URL(monaLatina, location.href).href}) format("woff2");font-weight:200 900;font-stretch:75% 125%;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
` : ""}html,body{margin:0;padding:0;background:transparent}
body.card{--pv:${letra ? (lado === "frente" ? "32px" : "clamp(30px,12vh,90px)") : "28px"};--ph:24px;padding:var(--pv) var(--ph) 24px;overflow-wrap:anywhere;box-sizing:border-box;min-height:100vh;display:grid;align-content:center;margin:0}
img{max-width:100%;height:auto;max-height:${v.imagemMax}px;object-fit:contain}
${!letra && escala !== 1 ? zoom(escala) : ""}
@media (min-width:560px){body.card{--ph:${letra ? 50 : 36}px;${letra ? "" : "--pv:40px;"}padding-bottom:32px}${letra ? "" : zoom(1.2 * escala)}}
/* cartão longo (o app marca html.longo): a pergunta fica no topo, recolhida em 2 linhas */
html.longo body.card{--pv:28px}
html.longo .ritfer-pergunta{position:sticky;top:calc(-1*var(--pv));z-index:1;margin:calc(-1*var(--pv)) calc(-1*var(--ph)) 0;padding:var(--pv) var(--ph) 10px;
  background:${c.fundo};max-height:calc(2 * 1.5em + 10px + var(--pv));overflow:hidden;
  -webkit-mask-image:linear-gradient(#000 calc(100% - 14px),transparent);mask-image:linear-gradient(#000 calc(100% - 14px),transparent);
  cursor:pointer}
html.longo.pergunta-aberta .ritfer-pergunta{max-height:none;-webkit-mask-image:none;mask-image:none}
/* resposta digitada: a comparação do Anki (compare_answer), legível nos dois temas */
#typeans{width:100%;box-sizing:border-box;line-height:1.75}
code#typeans{white-space:pre-wrap;font-variant-ligatures:none;font-size:.95em}
.ritfer-digitado{margin:4px 0 18px;text-align:center}
.typeGood{background:#c6efd2;color:#0b2a17;border-radius:3px}
.typeBad{background:#ffd3cd;color:#3d0b05;border-radius:3px}
.typeMissed{background:#dfe0e8;color:#171a2c;border-radius:3px}
#typearrow{opacity:.6}
video.ritfer-video{display:block;max-width:100%;max-height:${v.imagemMax}px;margin:8px auto}
/* frente que revela com um toque (o app marca html.revelar-toque): o iPhone só entrega o
   toque a um elemento "clicável", e o cursor de mão diz isso a ele */
html.revelar-toque,html.revelar-toque body{cursor:pointer;-webkit-tap-highlight-color:transparent}
.ritfer-aviso{font-size:15px;opacity:.75}
hr#answer{border:0;height:1px;background:${c.fio};margin:22px 0}</style>
<style>${cssComMidia(css)}</style><style>${tema}</style>
</head><body class="${classesDoCorpo(v)}"><div class="ritfer-zoom">${corpo}</div></body></html>`;
}
