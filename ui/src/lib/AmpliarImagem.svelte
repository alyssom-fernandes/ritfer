<!--
  A imagem do cartão em tela cheia, com as partes tapadas no lugar. Mais e menos mudam o tamanho; o
  dedo arrasta. O quadro é tão fechado quanto o do cartão: nenhum script roda.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { camada } from "./voltar";
  import { documentoDaImagem } from "./cartao";
  /** `largura` é a que a imagem tinha no cartão: aqui ela abre sempre bem maior */
  let { html, largura = 0, onfechar }: { html: string; largura?: number; onfechar: () => void } = $props();
  const PASSOS = [1, 1.5, 2, 3, 4];
  let passo = $state(2);
  let caixa: HTMLDialogElement;
  let quadro: HTMLIFrameElement;
  const doc = $derived(documentoDaImagem(html));
  onMount(() => {
    caixa.showModal();
    caixa.querySelector<HTMLElement>("[data-foco]")?.focus();
    const soltar = camada(() => caixa.close());
    return () => { soltar(); if (caixa?.open) caixa.close(); };
  });
  function pecas() {
    const d = quadro?.contentDocument, el = d?.scrollingElement, c = d?.querySelector<HTMLElement>(".ritfer-io, .so-imagem"), i = c?.querySelector("img");
    return el && c && i?.naturalWidth ? { el, c, i, cabe: Math.min(el.clientWidth / i.naturalWidth, el.clientHeight / i.naturalHeight) } : null;
  }
  /** abre no primeiro tamanho pelo menos 50% maior que o do cartão, com a parte perguntada no meio */
  function abrir() {
    const p = pecas();
    if (!p) return;
    const k = PASSOS.findIndex((x) => p.i.naturalWidth * p.cabe * x >= largura * 1.5);
    passo = k < 0 ? PASSOS.length - 1 : Math.max(k, p.el.clientWidth < 700 ? 2 : 0);
    aplicar();
    const parte = p.c.querySelector(".ritfer-m.ativa, .ritfer-m.destaque")?.getBoundingClientRect();
    if (parte) p.el.scrollBy(parte.left + parte.width / 2 - p.el.clientWidth / 2, parte.top + parte.height / 2 - p.el.clientHeight / 2);
  }
  /** o tamanho, mantendo no meio o que estava no meio */
  function aplicar() {
    const p = pecas();
    if (!p) return;
    const { el, c, i, cabe } = p;
    const mx = (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth), my = (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight);
    c.style.width = `${Math.round(i.naturalWidth * cabe * PASSOS[passo])}px`;
    el.scrollTo(mx * el.scrollWidth - el.clientWidth / 2, my * el.scrollHeight - el.clientHeight / 2);
  }
  $effect(() => { void passo; aplicar(); });
  /** vale também com o foco dentro do quadro, depois de arrastar a imagem */
  function tecla(e: KeyboardEvent) {
    if (e.key === "+" || e.key === "=") passo = Math.min(PASSOS.length - 1, passo + 1);
    else if (e.key === "-") passo = Math.max(0, passo - 1);
    else if (e.key === "Escape") { e.preventDefault(); caixa.close(); }
    // as teclas são desta janela, não do estudo
    if (e.key !== "Tab") e.stopPropagation();
  }
</script>

<dialog bind:this={caixa} aria-label="Imagem ampliada" onclose={onfechar} onkeydown={tecla}>
  <iframe bind:this={quadro} title="Imagem do cartão" sandbox="allow-same-origin" srcdoc={doc} tabindex="-1" onload={() => { abrir(); quadro.contentDocument?.addEventListener("keydown", tecla); }}></iframe>
  <div class="barra">
    <div class="v-numero">
      <button onclick={() => passo--} disabled={passo === 0} aria-label="Diminuir">−</button>
      <output>{Math.round(PASSOS[passo] * 100)}%</output>
      <button onclick={() => passo++} disabled={passo === PASSOS.length - 1} aria-label="Aumentar">+</button>
    </div>
    <button class="v-elo" data-foco onclick={() => caixa.close()}>Fechar</button>
  </div>
</dialog>

<style>
  dialog { width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: var(--papel); color: var(--tinta); }
  dialog[open] { display: grid; grid-template-rows: minmax(0, 1fr) auto; }
  iframe { width: 100%; height: 100%; border: 0; display: block; }
  .barra { display: flex; align-items: center; justify-content: space-between; padding: 10px 22px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); }
</style>
