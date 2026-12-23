<!--
  O menu do botão direito: abre onde o mouse está (ou no elemento em foco, pela tecla de menu), anda com as setas e
  fecha com Esc, com um clique fora ou ao trocar de janela. O foco volta para onde estava.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script module lang="ts">
  import type { NomeIcone } from "./Icone.svelte";
  export interface Acao { nome: string; icone: NomeIcone; tecla?: string; perigo?: boolean; fazer: () => void }
</script>
<script lang="ts">
  import { onMount } from "svelte";
  import Icone from "./Icone.svelte";
  import { camada } from "./voltar";
  let { x, y, itens, rotulo, onfechar }: { x: number; y: number; itens: Acao[]; rotulo: string; onfechar: () => void } = $props();
  let caixa = $state<HTMLElement>();
  let onde = $state<{ x: number; y: number } | null>(null);
  onMount(() => camada(() => onfechar()));
  onMount(() => {
    // (escondido por opacidade, e não por visibility: um botão invisível não recebe o foco)
    const antes = document.activeElement as HTMLElement | null, r = caixa!.getBoundingClientRect();
    onde = { x: Math.max(8, Math.min(x, innerWidth - r.width - 8)), y: y + r.height > innerHeight - 8 ? Math.max(8, y - r.height) : y };
    caixa!.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return () => { if (antes?.isConnected) antes.focus({ preventScroll: true }); };
  });
  function tecla(e: KeyboardEvent) {
    e.stopPropagation();
    const l = [...caixa!.querySelectorAll<HTMLElement>("button")], i = l.indexOf(document.activeElement as HTMLElement);
    const para = { ArrowDown: (i + 1) % l.length, ArrowUp: (i + l.length - 1) % l.length, Home: 0, End: l.length - 1 }[e.key];
    if (para !== undefined) { e.preventDefault(); l[para].focus(); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); onfechar(); }
    // a letra do atalho vale também com o menu aberto
    else if (e.key.length === 1) { const a = itens.find((x) => x.tecla?.toLowerCase() === e.key.toLowerCase()); if (a) { e.preventDefault(); onfechar(); a.fazer(); } }
  }
</script>

<svelte:window onresize={onfechar} onblur={onfechar} onkeydowncapture={(e) => { if (e.key === "Escape" && !caixa?.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); onfechar(); } }} />
<div class="fora" role="presentation" onpointerdown={onfechar} oncontextmenu={(e) => { e.preventDefault(); onfechar(); }}></div>
<div class="menu" role="menu" aria-label={rotulo} tabindex="-1" bind:this={caixa} onkeydown={tecla}
  style:left="{onde?.x ?? x}px" style:top="{onde?.y ?? y}px" style:opacity={onde ? 1 : 0}>
  {#each itens as i (i.nome)}
    <button role="menuitem" class:perigo={i.perigo} onclick={() => { onfechar(); i.fazer(); }}><Icone nome={i.icone} tamanho={18} /><span>{i.nome}</span>{#if i.tecla}<kbd>{i.tecla}</kbd>{/if}</button>
  {/each}
</div>

<style>
  .fora { position: fixed; inset: 0; z-index: 60; }
  .menu { position: fixed; z-index: 61; min-width: 216px; padding: 6px; border-radius: 12px; background: var(--superficie); box-shadow: 0 0 0 1px var(--linha-forte), 0 12px 32px rgb(0 0 0 / 0.28); outline: none; }
  button { width: 100%; min-height: 36px; display: flex; align-items: center; gap: 11px; padding: 0 10px; border: 0; border-radius: 7px; background: none; color: var(--tinta); font: inherit; font-size: 0.9375rem; font-weight: 580; text-align: left; cursor: pointer; }
  button > :global(.icone) { color: var(--grafite); }
  button:hover, button:focus-visible { background: var(--superficie-2); outline: none; }
  .perigo { margin-top: 6px; }
  .perigo::before { content: ""; position: absolute; left: 6px; right: 6px; margin-top: -42px; height: 1px; background: var(--linha); }
  .perigo, .perigo > :global(.icone) { color: var(--erro); }
  kbd { margin-left: auto; }
  @media (pointer: coarse) { button { min-height: 44px; } .perigo::before { margin-top: -50px; } }
</style>
