<!--
  O título novo da sequência (Faísca, Chama, Labareda...), no fim do dia em que ele chega: um cartão com o título
  de antes, que vira para o novo depois que o monte do dia caiu no lugar.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Chama from "./Chama.svelte";
  import { movimento } from "./movimento.svelte";
  let { antes, novo }: { /** o título que a pessoa já tinha; nenhum, no primeiro */ antes: string | null; novo: string } = $props();
  let virado = $state(movimento.reduzido);
  onMount(() => { const t = setTimeout(() => (virado = true), 760); return () => clearTimeout(t); });
</script>

<p class="so-leitor">Novo título: {novo}.</p>
<div class="cartao-titulo" class:virado aria-hidden="true">
  <div class="lado frente"><small>Seu título</small><b>{antes ?? "Nenhum ainda"}</b></div>
  <div class="folha">
    <div class="lado verso"><small>Novo título</small><b>{novo}<Chama acesa /></b></div>
    <i class="lombada"></i><i class="dobra"></i>
  </div>
</div>

<style>
  .cartao-titulo { position: relative; isolation: isolate; display: grid; overflow: hidden; width: min(100%, 21.25rem); min-height: 7.25rem; margin-top: 26px; border-radius: 16px; background: var(--frente); box-shadow: var(--sombra-cartao); }
  .cartao-titulo > * { grid-area: 1 / 1; min-width: 0; }
  .lado { display: flex; flex-direction: column; justify-content: center; gap: 6px; }
  .frente { padding: 18px 40px 18px 20px; color: var(--frente-texto); }
  .frente small { color: color-mix(in srgb, var(--frente-texto) 80%, var(--frente)); }
  .verso { padding: 18px 30px 18px 46px; background: var(--verso); color: var(--verso-texto); }
  .verso small { color: var(--verso-sec); }
  small { font-size: 0.9375rem; line-height: 1.3; font-weight: 600; }
  b { display: flex; align-items: center; gap: 0.18em; font-size: min(2rem, 10vw); line-height: 1.05; font-weight: 740; font-stretch: 112%; letter-spacing: -0.025em; }
  b :global(.chama) { width: 0.85em; height: 0.85em; }
  .folha { display: grid; position: relative; z-index: 1; width: calc(100% + 13px); overflow: hidden; clip-path: polygon(0 0, 100% 0, 100% 100%, 13px 100%); transform: translate3d(calc(100% - 36px), 0, 0); }
  .folha > .verso { grid-area: 1 / 1; }
  .virado .folha { transform: translate3d(-13px, 0, 0); }
  .lombada { position: absolute; inset: 0 auto 0 0; width: 26px; background: var(--lombada); clip-path: polygon(0 0, 18px 0, 25px 100%, 0 100%); }
  .dobra { position: absolute; inset: 0 auto 0 0; width: 24px; background: var(--dobra); }
  .virado .dobra { opacity: 0; }
  @media (prefers-reduced-motion: no-preference) {
    .virado .folha { transition: transform 480ms cubic-bezier(0.32, 0.72, 0, 1); }
    .virado .dobra { transition: opacity 200ms linear 160ms; }
    /* a chama acende depois que o cartão assentou */
    .virado .verso :global(.chama) { animation: acende 260ms 380ms cubic-bezier(0.2, 0, 0, 1) backwards; }
    @keyframes acende { from { transform: scale(0.4); opacity: 0; } }
  }
  @media (min-width: 60em) { .cartao-titulo { min-height: 9rem; margin-top: 34px; width: 24rem; } b { font-size: 2.5rem; } }
</style>
