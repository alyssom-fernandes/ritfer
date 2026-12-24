<!--
  Primeira abertura: o monte que cresce com as escolhas. O cartão de cima é o da última; um toque mostra a resposta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { fly } from "../movimento.svelte";
  import { quintOut } from "svelte/easing";
  import type { Amostra } from "./amostras";
  let { cartao, rotulo, atras }: { cartao: Amostra; rotulo: string; /** os nomes das outras escolhas, da mais nova para a mais antiga */ atras: string[] } = $props();
  let virado = $state(false);
  $effect(() => { void rotulo; virado = false; });
</script>

<div class="monte">
  {#each atras.slice(0, 3).reverse() as n, i (i)}
    <div class="folha atras" style:--n={Math.min(atras.length, 3) - i} aria-hidden="true"><span class="pe">{n}</span></div>
  {:else}<div class="folha atras" style:--n={1} aria-hidden="true"></div>{/each}
  {#key rotulo}
    <button class="folha frente cartao-que-voa" class:virado aria-label={virado ? "Ver a pergunta" : "Ver a resposta"} onclick={() => (virado = !virado)} in:fly={{ y: 46, duration: 300, easing: quintOut }}>
      {#if virado}<strong>{cartao.verso}</strong><span class="pe">Volta quando você estiver para esquecer.</span>
      {:else}{#if cartao.capa}<img src={cartao.capa} alt={cartao.frente} />{:else}<strong lang={cartao.tag}>{cartao.frente}</strong>{/if}<span class="pe">{rotulo}</span>{/if}
    </button>
  {/key}
</div>

<style>
  .monte { position: relative; display: grid; min-height: var(--alto, 190px); }
  .folha { grid-area: 1 / 1; position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; gap: 18px; padding: 22px 52px 18px 22px; border: 0; border-radius: 18px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); font: inherit; text-align: left; }
  .folha::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); }
  .frente { cursor: pointer; }
  .frente:focus-visible { outline: 3px solid var(--foco); outline-offset: 4px; }
  /* os de trás saem tortos para os lados, cada um um pouco mais; só a ponta deles aparece */
  .atras { justify-content: flex-end; rotate: calc(var(--n) * 2.6deg - (var(--n) - 1) * 6.4deg); translate: calc((var(--n) - 1) * -5px) calc(var(--n) * 4px); background: color-mix(in srgb, var(--frente) 82%, var(--papel)); }
  .atras .pe { opacity: 0; }
  .virado { background: var(--verso); color: var(--verso-texto); }
  .virado::after { background: var(--lombada); }
  strong { font-size: var(--letra, min(1.6875rem, 8.44vw)); line-height: 1.14; font-weight: 700; letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: anywhere; }
  img { min-height: 0; flex: 1; max-width: 100%; max-height: calc(var(--alto, 190px) - 76px); object-fit: contain; object-position: 0 50%; }
  .pe { font-size: 0.90625rem; line-height: 1.35; font-weight: 600; color: color-mix(in srgb, var(--frente-texto) 86%, var(--frente)); }
  .virado .pe { color: var(--verso-sec); }
</style>
