// Ritfer: o navegador dos testes, igual no PC e no GitHub. O Playwright acha o próprio navegador
// (npx playwright-core install chromium webkit); RITFER_MOTOR=webkit usa o motor do iPhone.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { chromium, webkit } from "playwright-core";

export const MOTOR = process.env.RITFER_MOTOR === "webkit" ? "webkit" : "chromium";
export const motor = MOTOR === "webkit" ? webkit : chromium;
/** opções de uma página de celular ou de computador; o WebKit do Playwright no Linux e no Windows aceita as mesmas */
export const pagina = (largura, altura, extra = {}) => ({ viewport: { width: largura, height: altura }, hasTouch: largura < 720, isMobile: largura < 720, ...extra });
