// Ritfer: prepara o HTML de um cartão para o iframe isolado.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O cartão é HTML de terceiros (escopo 8 e 17.10). Ele vai num iframe com
// `sandbox` sem `allow-scripts` (nenhum script do cartão roda) e com uma CSP que
// só deixa carregar mídia da origem de mídia. O áudio sai do cartão: as marcas
// [sound:arquivo] viram uma lista que o app toca, fora do iframe.

import { origemMidia, urlMidia } from "./nucleo";

const SOM = /\[sound:([^\]]+)\]/g;

export function sons(html: string): string[] {
  return [...html.matchAll(SOM)].map((m) => m[1]);
}

function semSons(html: string): string {
  return html.replace(SOM, "");
}

/** Troca `src="arquivo.jpg"` relativo pelo endereço da mídia da coleção. */
function midiaAbsoluta(html: string): string {
  return html.replace(/(\ssrc\s*=\s*)(["'])(?!https?:|data:|\/)([^"']+)\2/gi,
    (_t, a: string, q: string, nome: string) => `${a}${q}${urlMidia(decodeURIComponent(nome))}${q}`);
}

/** No verso, o que vem depois de <hr id=answer> ganha um invólucro, para entrar animado. */
function marcarResposta(html: string): string {
  const m = html.match(/<hr id=["']?answer["']?\s*\/?>/i);
  if (!m || m.index === undefined) return html;
  const fim = m.index + m[0].length;
  return `${html.slice(0, fim)}<div class="ritfer-resposta">${html.slice(fim)}</div>`;
}

export interface Visual { escuro: boolean; animar: boolean; imagemMax: number }

export function documento(html: string, css: string, lado: "frente" | "verso", v: Visual): string {
  const origem = origemMidia();
  let corpo = midiaAbsoluta(semSons(html));
  if (lado === "verso") corpo = marcarResposta(corpo);
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `img-src ${origem} data:`,
    `media-src ${origem}`,
    `font-src ${origem} data:`,
  ].join("; ");
  // O cartão mantém a fonte e o tamanho do próprio modelo do Anki. O app só
  // ajusta o fundo e a cor do texto ao tema, como o Anki faz no modo noturno, e
  // amplia o cartão inteiro em 20% nas telas largas, como o zoom do Anki.
  const tema = v.escuro
    ? `.card{background:transparent!important;color:#e9ebf5!important}a{color:#8fa8ff}`
    : `.card{background:transparent!important}`;
  const animacao = v.animar
    ? `hr#answer{transform-origin:left;animation:risco .24s cubic-bezier(.22,1,.36,1) both}
       .ritfer-resposta{animation:surge .26s cubic-bezier(.22,1,.36,1) .04s both}
       @keyframes risco{from{transform:scaleX(0);opacity:0}to{transform:none;opacity:1}}
       @keyframes surge{from{opacity:0;transform:translateY(6px);filter:blur(2px)}to{opacity:1;transform:none;filter:none}}`
    : "";
  return `<!DOCTYPE html><html class="${v.escuro ? "nightMode night_mode" : ""}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="color-scheme" content="${v.escuro ? "dark" : "light"}">
<style>:root{color-scheme:${v.escuro ? "dark" : "light"}}
html,body{margin:0;padding:0;background:transparent}
body{padding:28px 24px;overflow-wrap:anywhere;box-sizing:border-box;min-height:100vh;display:grid;align-content:center}
img{max-width:100%;height:auto;max-height:${v.imagemMax}px;object-fit:contain}
@media (min-width:560px){body{padding:40px 36px}.card{zoom:1.2}}
hr#answer{border:0;height:1px;background:${v.escuro ? "rgba(233,235,245,.14)" : "rgba(23,26,44,.12)"};margin:22px 0}
${animacao}</style>
<style>${css}</style><style>${tema}</style>
</head><body><div class="card">${corpo}</div></body></html>`;
}
