// Ritfer: o navegador dos testes, igual no PC e no GitHub. O Playwright acha o próprio navegador
// (npx playwright-core install chromium webkit); RITFER_MOTOR=webkit usa o motor do iPhone.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { existsSync, readdirSync } from "node:fs";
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
const limpar = (o) => (MOTOR === "webkit" ? (({ args, ...resto }) => resto)(o) : o);
// O perfil dos testes é o de quem já estudava inglês: o conteúdo dele vem sozinho, como vem para essa pessoa.
// Quem testa a primeira escolha de língua abre com { semLingua: true }.
const JA_ESTUDAVA = () => { try { if (localStorage.getItem("ritfer-ingles-aba") === null) localStorage.setItem("ritfer-ingles-aba", "ler"); } catch { /* página sem armazenamento */ } };
export const motor = {
  async launch({ semLingua, ...o } = {}) {
    const b = await base.launch({ ...extra, ...limpar(o) });
    if (!semLingua) for (const n of ["newContext", "newPage"]) { const novo = b[n].bind(b); b[n] = async (...x) => { const c = await novo(...x); await c.addInitScript(JA_ESTUDAVA); return c; }; }
    return b;
  },
  async launchPersistentContext(pasta, { semLingua, ...o } = {}) {
    const c = await base.launchPersistentContext(pasta, { ...extra, ...limpar(o) });
    if (!semLingua) await c.addInitScript(JA_ESTUDAVA);
    return c;
  },
};

/** opções de uma página de celular ou de computador; o WebKit do Playwright no Linux e no Windows aceita as mesmas */
export const pagina = (largura, altura, extra = {}) => ({ viewport: { width: largura, height: altura }, hasTouch: largura < 720, isMobile: largura < 720, ...extra });
