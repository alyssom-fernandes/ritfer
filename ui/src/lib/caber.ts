// O título que leva um nome escolhido pela pessoa ("Direito Constitucional em dia."): a letra encolhe até a
// maior palavra caber na linha, em vez de a palavra partir no meio. Uso: <h1 use:caber>…</h1>; numa lista,
// <span use:caber={17}>, com a menor letra que ainda vale.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export function caber(el: HTMLElement, menor = 26) {
  let largura = 0;
  const ajustar = () => {
    el.style.fontSize = "";
    // durante a medida a palavra não parte: o que passar da largura é o que falta encolher
    el.style.overflowWrap = "normal";
    const cs = getComputedStyle(el), folga = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const largo = el.clientWidth - folga, texto = el.scrollWidth - folga;
    if (largo > 0 && texto > largo + 1) el.style.fontSize = `${Math.max(menor, Math.floor((parseFloat(cs.fontSize) * largo) / texto))}px`;
    el.style.overflowWrap = "";
    largura = el.clientWidth;
  };
  ajustar();
  const largo = new ResizeObserver(() => { if (el.clientWidth !== largura) ajustar(); });
  largo.observe(el);
  const texto = new MutationObserver(ajustar);
  texto.observe(el, { characterData: true, childList: true, subtree: true });
  void document.fonts?.ready.then(ajustar);
  return { destroy() { largo.disconnect(); texto.disconnect(); } };
}
