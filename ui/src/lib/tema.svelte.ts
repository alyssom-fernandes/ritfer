// Ritfer: o tema claro ou escuro, em um lugar só.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O CSS (tokens.css) lê `data-tema` na raiz. Por padrão ele segue o aparelho; a preferência
// (automático, escuro ou claro) é deste aparelho. O cartão e as telas do Anki, que rodam em
// quadros separados, perguntam a `tema.escuro` em vez de olhar o sistema.

export type PrefTema = "sistema" | "escuro" | "claro";
const CHAVE = "ritfer:tema";
/** a cor da barra do sistema: o mesmo --papel de tokens.css */
const FUNDO = { escuro: "#0b0b0c", claro: "#ececee" };

function ler(): PrefTema {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "escuro" || v === "claro" ? v : "sistema";
  } catch {
    return "sistema";
  }
}

const doSistema = matchMedia("(prefers-color-scheme: dark)");
let sistemaEscuro = $state(doSistema.matches);
let pref = $state<PrefTema>(ler());

const agora = () => (pref === "sistema" ? sistemaEscuro : pref === "escuro");
function aplicar() {
  const t = agora() ? "escuro" : "claro";
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", FUNDO[t]);
}
aplicar();
doSistema.addEventListener("change", () => { sistemaEscuro = doSistema.matches; aplicar(); });

export const tema = {
  get pref() { return pref; },
  set pref(v: PrefTema) {
    pref = v;
    try { localStorage.setItem(CHAVE, v); } catch { /* vale só agora */ }
    aplicar();
  },
  /** o tema escuro está valendo agora */
  get escuro() { return agora(); },
};
