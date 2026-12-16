// Ritfer: roda dentro das telas do próprio Anki (os gráficos), antes do código do Anki.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// ui/tools/telas-anki.mjs põe este arquivo (e ritfer-anki.css) no index.html copiado de
// anki-upstream/out/sveltekit. Três coisas:
// - manda à interface do Ritfer a altura do conteúdo, para o iframe crescer com ele;
// - `bridgeCommand`: no Anki do computador, clicar numa barra abre o navegador de cartões
//   (pycmd do Qt). Aqui não há Qt: o pedido vai à interface, que decide o que fazer;
// - nas opções do baralho, avisa a interface quando as opções foram salvas.
(() => {
  if (window.parent === window) return;
  let ultima = 0;
  let observador = null;
  const observados = new WeakSet();
  const medir = () => {
    const corpo = document.body;
    if (!corpo) return;
    // a altura do que está desenhado, não a da janela (o iframe começa com altura fixa).
    // O SvelteKit monta a página num <div style="display: contents">, que não tem caixa: desce
    // por esses nós até os que têm.
    let fim = 0;
    const descer = (el) => {
      for (const filho of el.children) {
        if (getComputedStyle(filho).display === "contents") descer(filho);
        else {
          if (observador && !observados.has(filho)) {
            observados.add(filho);
            observador.observe(filho);
          }
          const r = filho.getBoundingClientRect();
          if (r.height) fim = Math.max(fim, r.bottom + window.scrollY);
        }
      }
    };
    descer(corpo);
    const estilo = getComputedStyle(corpo);
    const altura = Math.ceil(fim + parseFloat(estilo.marginBottom || "0") + parseFloat(estilo.paddingBottom || "0"));
    if (altura > 0 && Math.abs(altura - ultima) > 1) {
      ultima = altura;
      window.parent.postMessage({ ritferTela: "altura", altura }, "*");
    }
  };
  // muitas mudanças seguidas (o d3 desenhando) viram uma medida por quadro
  let pendente = false;
  const agendar = () => {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => {
      pendente = false;
      medir();
    });
  };
  // a tela de opções do baralho: no Anki do computador, salvar fecha a janela (Qt). Aqui a
  // interface do Ritfer é avisada de que as opções foram gravadas e decide o que mostrar.
  const buscar = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const resposta = await buscar(...args);
    try {
      const url = String(args[0] && args[0].url ? args[0].url : args[0]);
      if (url.includes("/_anki/updateDeckConfigs") && resposta.ok) {
        window.parent.postMessage({ ritferTela: "salvo" }, "*");
      }
    } catch {
      // só um aviso: a resposta segue para a tela do Anki do mesmo jeito
    }
    return resposta;
  };
  window.bridgeCommand = (comando) => {
    window.parent.postMessage({ ritferTela: "comando", comando: String(comando) }, "*");
  };
  document.addEventListener("DOMContentLoaded", () => {
    // as caixas medidas passam a ser observadas (medir); os gráficos entram depois, com os
    // dados do núcleo: cada acréscimo pede uma medida nova
    observador = new ResizeObserver(agendar);
    new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
    medir();
  });
  window.addEventListener("load", medir);
})();
