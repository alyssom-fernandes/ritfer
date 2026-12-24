<!--
  A frase corrigida palavra a palavra: a correção fica embaixo da palavra, como a tradução entre
  linhas de um livro de idiomas. A onda é o que passou despercebido; a linha reta, só a escrita.
  Quando quase nada bate, vão as duas frases inteiras: a certa e a da pessoa.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { longe, type Resultado } from "./comparar";
  let { ops, certa, escrito }: { ops: Resultado["ops"]; certa: string; escrito: string } = $props();
</script>

{#if longe(ops)}
  <p class="v-frase" lang={lingua.id}><NaLingua t={certa} /></p>
  <p class="v-traducao">A sua: <span lang={lingua.id}>{escrito.trim()}</span></p>
{:else}
<p class="correcao" lang={lingua.id}>
  {#each ops as op, k (k)}
    {#if op.tipo === "ok"}<span>{op.mostra ?? op.esperado}</span>
    {:else if op.tipo === "troca"}<span><b class={op.causa}>{op.mostra ?? op.esperado}</b><small>{op.digitado}</small></span>
    {:else if op.tipo === "falta"}<span><b class="escuta">{op.mostra ?? op.esperado}</b><small lang="pt-BR">faltou</small></span>
    {:else}<span><b class="sobra">{op.digitado}</b><small lang="pt-BR">sobrou</small></span>{/if}
  {/each}
</p>
{/if}

<style>
  .correcao { max-width: none; display: flex; flex-wrap: wrap; gap: 16px 10px; margin: 8px 0; font-size: 1.5625rem; line-height: 1.2; font-weight: 640; font-stretch: 107%; letter-spacing: -0.012em; }
  .correcao > span { display: grid; justify-items: start; align-content: start; }
  b { font-weight: 640; }
  small { margin-top: 12px; font-size: 0.9375rem; line-height: 1.25; font-weight: 560; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
  .escuta { text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2.5px; text-underline-offset: 7px; }
  .grafia { text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2.5px; text-underline-offset: 6px; }
  .sobra { color: var(--grafite); text-decoration: line-through; }
</style>
