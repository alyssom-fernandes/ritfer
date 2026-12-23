// Ritfer: roda dentro das telas do próprio Anki (os gráficos), antes do código do Anki.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// ui/tools/telas-anki.mjs põe este arquivo (e ritfer-anki.css) no index.html copiado de
// anki-upstream/out/sveltekit. Quatro coisas:
// - manda à interface do Ritfer a altura do conteúdo, para o iframe crescer com ele;
// - `bridgeCommand`: no Anki do computador, clicar numa barra abre o navegador de cartões
//   (pycmd do Qt). Aqui não há Qt: o pedido vai à interface, que decide o que fazer;
// - nas opções do baralho, avisa a interface quando as opções foram salvas;
// - pede a letra, as cores e as palavras do app e as aplica ao que o Anki desenha (a lista vem de
//   ui/src/lib/vestirAnki.ts, por mensagem: em duas das três cascas a origem é outra).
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
  // muitas mudanças seguidas (o d3 desenhando) viram uma medida por quadro. Fora da janela visível
  // o navegador para os quadros de um iframe de outra origem, e a altura nunca chegava: 120 ms valem
  let pendente = 0;
  const agendar = () => {
    if (pendente) return;
    const jaFoi = () => {
      if (!pendente) return;
      clearTimeout(pendente);
      pendente = 0;
      medir();
    };
    pendente = setTimeout(jaFoi, 120);
    requestAnimationFrame(jaFoi);
  };

  // ---- a roupa do app
  const limpo = (t) => t.replace(/[\u2068\u2069]/g, "").trim();
  const FORA = /^(SCRIPT|STYLE|TEXTAREA)$/;
  let folha = null;
  let termos = [];
  let baralho = "";
  let escolheu = true;
  const traduzir = (no) => {
    const troca = (t) => {
      const l = limpo(t.nodeValue || "");
      if (!l || FORA.test(t.parentElement ? t.parentElement.tagName : "")) return;
      let novo = null;
      if (baralho && l === "baralho" && t.parentElement && t.parentElement.closest(".range-box")) novo = `só ${baralho}`;
      else for (const [de, para] of termos) if (de.test(l)) { novo = l.replace(de, para); break; }
      if (novo !== null && novo !== t.nodeValue) t.nodeValue = novo;
    };
    if (no.nodeType === 3) { troca(no); return; }
    if (no.nodeType !== 1 || FORA.test(no.tagName)) return;
    const w = document.createTreeWalker(no, 4);
    for (let t = w.nextNode(); t; t = w.nextNode()) troca(t);
  };
  // os gráficos do Anki abrem no baralho atual; a segunda opção do alcance é a coleção inteira
  // (RangeBox.svelte, SearchRange.Collection)
  const filtrar = () => {
    if (escolheu) return;
    const colecao = document.querySelectorAll(".range-box input[type=radio]")[1];
    if (!colecao) return;
    escolheu = true;
    colecao.click();
  };
  const porUltimo = () => { if (document.head.lastElementChild !== folha) document.head.append(folha); };
  const vestir = (r) => {
    const primeira = !folha;
    folha = folha || document.createElement("style");
    folha.textContent = r.css;
    termos = r.termos.map(([de, para]) => [new RegExp(de), para]);
    baralho = r.baralho;
    escolheu = !r.colecao;
    document.documentElement.lang = "pt-BR";
    porUltimo();
    traduzir(document.body);
    filtrar();
    if (!primeira) return;
    // a folha do Anki que chega depois não passa à frente da nossa
    new MutationObserver(porUltimo).observe(document.head, { childList: true });
    new MutationObserver((ms) => {
      for (const m of ms) { if (m.type === "characterData") traduzir(m.target); else m.addedNodes.forEach(traduzir); }
      filtrar();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || !e.data || e.data.ritfer !== "vestir") return;
    if (document.body) vestir(e.data);
    else document.addEventListener("DOMContentLoaded", () => vestir(e.data), { once: true });
  });
  window.parent.postMessage({ ritferTela: "pronta" }, "*");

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
