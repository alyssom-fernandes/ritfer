<!--
  O nome na saudação, vazado: só o contorno das letras, no degradê da marca (o mesmo do
  contorno da Sessão de hoje). Em SVG, porque o CSS não pinta o contorno do texto com um
  degradê sem preencher as letras. A fonte e o tamanho vêm do título em volta (1em); a largura
  é medida depois que a fonte carrega. O leitor de tela lê o texto normal, ao lado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";

  let { texto }: { texto: string } = $props();
  const id = `vazado-${Math.random().toString(36).slice(2, 8)}`;
  let el = $state<SVGTextElement>();
  let largura = $state(0);

  function medir() {
    if (el) largura = Math.ceil(el.getComputedTextLength()) + 4;
  }
  onMount(() => {
    medir();
    document.fonts?.ready.then(medir);
  });
  $effect(() => { void texto; requestAnimationFrame(medir); });
</script>

<span class="vazado"><span class="so-leitor">{texto}</span><svg aria-hidden="true" width={largura || undefined} height="1.18em" style:width={largura ? `${largura}px` : `${texto.length * 0.6}em`}>
    <defs>
      <linearGradient {id} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#4b6bfb" />
        <stop offset="0.45" stop-color="#9b6bf0" />
        <stop offset="1" stop-color="#f08a6b" />
      </linearGradient>
    </defs>
    <text bind:this={el} x="2" y="0.92em" fill="none" stroke="url(#{id})" stroke-width="1.6" stroke-linejoin="round">{texto}</text>
  </svg></span>

<style>
  .vazado { display: inline-block; vertical-align: baseline; }
  svg { display: inline-block; vertical-align: -0.22em; overflow: visible; }
  text { font: inherit; font-size: 1em; letter-spacing: inherit; }
</style>
