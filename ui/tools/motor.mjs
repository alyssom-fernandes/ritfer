// Ritfer: o navegador dos testes, igual no PC e no GitHub. O Playwright acha o próprio navegador
// (npx playwright-core install chromium webkit); RITFER_MOTOR=webkit usa o motor do iPhone.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chromium, webkit } from "playwright-core";

export const MOTOR = process.env.RITFER_MOTOR === "webkit" ? "webkit" : "chromium";
const base = MOTOR === "webkit" ? webkit : chromium;

/** No PC, o Chromium instalado pode ser de outra revisão do Playwright: vale o mais novo que houver. */
function outroInstalado() {
  if (MOTOR === "webkit" || existsSync(base.executablePath())) return {};
  const raiz = dirname(dirname(dirname(base.executablePath())));
  if (!existsSync(raiz)) return {};
  const rev = (n) => Number(n.split("-")[1]);
  const nomes = readdirSync(raiz).filter((n) => /^chromium_headless_shell-\d+$/.test(n)).sort((a, b) => rev(b) - rev(a));
  for (const n of nomes) for (const sub of readdirSync(join(raiz, n))) {
    const exe = ["chrome-headless-shell.exe", "chrome-headless-shell"].map((x) => join(raiz, n, sub, x)).find((x) => existsSync(x));
    if (exe) return { executablePath: exe };
  }
  return {};
}
const extra = outroInstalado();
// os argumentos de linha de comando são do Chromium; o WebKit nem abre com eles
/** O Playwright esconde as barras de rolagem, e no computador de verdade elas ocupam lugar: um defeito delas só
 *  aparecia no app do Windows. Aqui elas ficam; no celular emulado continuam por cima, como no aparelho. */
const COM_BARRAS = { ignoreDefaultArgs: ["--hide-scrollbars"] };
const limpar = (o) => (MOTOR === "webkit" ? (({ args, ...resto }) => resto)(o) : o);
// O perfil dos testes é o de quem já estudava inglês: o conteúdo dele vem sozinho, como vem para essa pessoa.
// Quem testa a primeira escolha de língua abre com { semLingua: true }.
const JA_ESTUDAVA = () => { try { if (localStorage.getItem("ritfer-ingles-aba") === null) localStorage.setItem("ritfer-ingles-aba", "ler"); } catch { /* página sem armazenamento */ } };
// RITFER_LETRA=130 ou 200: a letra maior escolhida no aparelho, em qualquer teste. No Chromium é o tamanho padrão do
// navegador, que mexe no rem e no em das @media, como o texto maior do Android e do Windows; no WebKit é a raiz da
// página, como lib/letra.svelte.ts faz no iPhone.
export const LETRA = Number(process.env.RITFER_LETRA ?? 100) / 100;
const RAIZ_MAIOR = (v) => {
  if (window !== top) return;
  const por = () => { document.documentElement.style.fontSize = v; };
  if (document.documentElement) por(); else new MutationObserver((_, o) => { if (document.documentElement) { por(); o.disconnect(); } }).observe(document, { childList: true });
};
/** No Windows, a letra japonesa do app (Yu Gothic UI) tem kana mais estreito que o do iPhone e o do Android, e um teste
 *  daqui aprovava o que lá passava da tela. Nos testes vale a Meiryo, em que cada letra ocupa o quadrado inteiro. */
const KANA_INTEIRO = process.platform === "win32";
const LETRA_JA = () => {
  const por = () => { const s = document.createElement("style"); s.textContent = ':lang(ja) { font-family: "Mona Latina", Meiryo, sans-serif !important; }'; document.head.append(s); };
  if (document.head) por(); else addEventListener("DOMContentLoaded", por, { once: true });
};
async function comLetra(p) {
  if (KANA_INTEIRO) await p.addInitScript(LETRA_JA);
  if (LETRA === 1) return p;
  if (MOTOR === "webkit") { await p.addInitScript(RAIZ_MAIOR, `${LETRA * 100}%`); return p; }
  const s = await p.context().newCDPSession(p);
  await s.send("Page.enable");
  await s.send("Page.setFontSizes", { fontSizes: { standard: Math.round(16 * LETRA), fixed: Math.round(13 * LETRA) } });
  return p;
}
/** toda página aberta por este contexto (ou navegador) já nasce com a letra pedida */
function paginasComLetra(de) {
  if (LETRA === 1 && !KANA_INTEIRO) return de;
  const nova = de.newPage.bind(de);
  de.newPage = async (...x) => comLetra(await nova(...x));
  return de;
}
/** O WebKit só guarda o cache (onde moram os pacotes das línguas) num perfil em disco: num de memória, recarregar a
 *  página perde a língua, o que no iPhone não acontece. Aqui cada contexto é um perfil próprio, apagado ao fechar. */
function emDisco(semLingua) {
  const abertos = new Set();
  const newContext = async (o = {}) => {
    const pasta = mkdtempSync(join(tmpdir(), "ritfer-wk-"));
    const c = await base.launchPersistentContext(pasta, limpar(o));
    abertos.add(c);
    c.on("close", () => { abertos.delete(c); setTimeout(() => { try { rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }); } catch { /* o sistema apaga depois */ } }, 300); });
    if (!semLingua) await c.addInitScript(JA_ESTUDAVA);
    // o perfil já nasce com uma aba: a primeira página pedida é ela
    const nova = c.newPage.bind(c); let primeira = c.pages()[0] ?? null;
    c.newPage = async () => { const p = primeira; primeira = null; return p ?? nova(); };
    return paginasComLetra(c);
  };
  return {
    newContext,
    newPage: async (o) => { const c = await newContext(o), p = await c.newPage(), fechar = p.close.bind(p); p.close = async () => { await fechar().catch(() => {}); await c.close().catch(() => {}); }; return p; },
    contexts: () => [...abertos],
    close: async () => { for (const c of [...abertos]) await c.close().catch(() => {}); },
  };
}
export const motor = {
  async launch({ semLingua, ...o } = {}) {
    if (MOTOR === "webkit") return emDisco(semLingua);
    const b = await base.launch({ ...COM_BARRAS, ...extra, ...limpar(o) });
    if (!semLingua) for (const n of ["newContext", "newPage"]) { const novo = b[n].bind(b); b[n] = async (...x) => { const c = await novo(...x); await c.addInitScript(JA_ESTUDAVA); return c; }; }
    if (LETRA !== 1 || KANA_INTEIRO) { const novo = b.newContext.bind(b); b.newContext = async (...x) => paginasComLetra(await novo(...x)); }
    return paginasComLetra(b);
  },
  async launchPersistentContext(pasta, { semLingua, ...o } = {}) {
    const c = await base.launchPersistentContext(pasta, { ...(MOTOR === "webkit" ? {} : COM_BARRAS), ...extra, ...limpar(o) });
    if (!semLingua) await c.addInitScript(JA_ESTUDAVA);
    for (const p of c.pages()) await comLetra(p);
    return paginasComLetra(c);
  },
};

/** opções de uma página de celular ou de computador; o WebKit do Playwright no Linux e no Windows aceita as mesmas */
export const pagina = (largura, altura, extra = {}) => ({ viewport: { width: largura, height: altura }, hasTouch: largura < 720, isMobile: largura < 720, ...extra });
