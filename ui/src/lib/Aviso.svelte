<!--
  Ritfer: o aviso do que acabou de acontecer, com "Desfazer". Ele fica no lugar mais baixo da tela em que não tapa nada que
  se toca: por cima da barra das áreas, do botão principal ou da barra da seleção, e nunca por cima da busca e do Voltar.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "./Icone.svelte";
  import { aviso, desfazer, fecharAviso, segurarAviso } from "./desfazer.svelte";

  const FOLGA = 8;
  let caixa: HTMLElement;
  /** quanto ele sobe a partir do pé da tela */
  let sobe = $state(0);
  let pronto = $state(false);

  /** O que tapa pesa: numa lista, que rola, pouco; título e cartão, mais; botão, busca e barra, muito. */
  const peso = (e: Element, alto: number) => (e.closest("nav, [role=toolbar]") ? 12 : e.closest("li, [role=row]") ? 1 : alto > 120 ? 2 : /^(H\d|P)$/.test(e.tagName) ? 3 : 12);
  const custo = (coisas: { cima: number; baixo: number; p: number }[], cima: number, baixo: number) =>
    coisas.reduce((s, c) => s + c.p * Math.max(0, Math.min(c.baixo, baixo + FOLGA) - Math.max(c.cima, cima - FOLGA)), 0);

  /** `fica`: ele já está à vista, e só sai do lugar se passou a tapar o que se toca. */
  function acomodar(fica = false) {
    if (!caixa) return;
    const c = caixa.getBoundingClientRect(), alto = innerHeight, chao = parseFloat(getComputedStyle(caixa).bottom), vv = window.visualViewport;
    const coisas = [...document.querySelectorAll<HTMLElement>("main :is(button, a, input, select, textarea, [contenteditable=true], h1, h2, p, iframe), nav, [role=toolbar]")]
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ e, r }) => r.width && r.height && r.right > c.left && r.left < c.right && r.bottom > 0 && r.top < alto && !e.closest("[inert]") && getComputedStyle(e).visibility !== "hidden")
      .map(({ e, r }) => ({ cima: r.top, baixo: r.bottom, p: peso(e, r.height) }));
    // com o teclado do celular aberto, o pé da tela é o alto dele
    const teclado = vv ? Math.max(0, alto - vv.offsetTop - vv.height - chao) : 0;
    const tapa = (k: number) => custo(coisas, alto - chao - k - c.height, alto - chao - k);
    let melhor = teclado, menor = Infinity;
    for (let k = teclado; chao + k + c.height < alto - FOLGA; k += 4) {
      // entre dois lugares parecidos, o de baixo
      const t = tapa(k), x = t + k * 0.1;
      if (x < menor) { menor = x; melhor = k; }
      if (!t) break;
    }
    if (!fica || sobe < teclado || tapa(sobe) > tapa(melhor) + 60) sobe = melhor;
  }
  /** A tela mudou debaixo dele (toque, tecla, voltar, janela). Medir uma vez não basta: ao sair da busca, a barra das áreas volta. */
  let marcados: number[] = [];
  const largar = () => { marcados.forEach(clearTimeout); marcados = []; };
  function conferir(e: Event) {
    if (e.target instanceof Node && caixa?.contains(e.target)) return;
    largar();
    marcados = [40, 420, 1200].map((ms) => window.setTimeout(() => acomodar(true), ms));
  }
  $effect(() => {
    void aviso.atual;
    // a folha ou a página que acabou de fechar ainda está saindo: mede no quadro seguinte e confere depois dela
    let quadro = requestAnimationFrame(() => { acomodar(); quadro = requestAnimationFrame(() => (pronto = true)); });
    const depois = setTimeout(acomodar, 420, true);
    return () => { cancelAnimationFrame(quadro); clearTimeout(depois); largar(); };
  });
</script>

<svelte:window onclickcapture={conferir} onkeyup={conferir} onpopstate={conferir} onresize={conferir} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="v-aviso geral" class:pronto role="status" bind:this={caixa} style:--sobe="{sobe}px"
  onpointerenter={() => segurarAviso(true)} onpointerleave={() => segurarAviso(false)} onfocusin={() => segurarAviso(true)} onfocusout={() => segurarAviso(false)}>
  <span>{aviso.atual?.texto}</span>
  {#if aviso.atual?.acao}<button onclick={() => void desfazer(aviso.atual?.acao ?? undefined)}>Desfazer</button>{/if}
  <button class="fecha" onclick={fecharAviso} aria-label="Fechar o aviso"><Icone nome="fechar" tamanho={18} /></button>
</div>

<style>
  .geral { bottom: calc(12px + env(safe-area-inset-bottom)); opacity: 0; translate: 0 calc(8px - var(--sobe)); }
  .geral.pronto { opacity: 1; translate: 0 calc(0px - var(--sobe)); transition: opacity var(--d-rapida) ease-out, translate var(--d-media) var(--mola); }
  .fecha { min-width: 44px; display: grid; place-items: center; text-decoration: none; }
  @media (min-width: 68.75em) {
    .geral { bottom: 34px; }
    /* ao lado da lateral, onde ficam as listas: no centro, ele batia no painel do cartão e subia para cima dele */
    :global(.app.com-navegacao:not(.foco, .imersivo)) ~ .geral, :global(.app.com-navegacao:not(.foco, .imersivo)) .geral { left: calc(var(--lateral) + var(--margem)); transform: none; }
  }
  @media (prefers-reduced-motion: reduce) { .geral, .geral.pronto { translate: 0 calc(0px - var(--sobe)); transition: none; } }
</style>
