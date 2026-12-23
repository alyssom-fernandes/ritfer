<!--
  O monte, visto de lado: um traço por cartão que falta. Até 8 traços são contados um a um; acima disso, o número
  escrito ao lado é que diz quantos. Feito, o monte fica batido na mesa: os traços se alinham e ganham a cor.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { movimento } from "./movimento.svelte";
  let { n, licao = false, feito = false, semente = 1, max = 8 }: {
    n: number;
    /** um traço de cor: a lição do dia */
    licao?: boolean;
    feito?: boolean;
    semente?: number;
    max?: number;
  } = $props();
  const acaso = (k: number) => { const x = Math.sin(k * 127.1 + semente * 11.7) * 43758.5453; return ((x - Math.floor(x)) * 2 - 1).toFixed(2); };
  const quantos = $derived(Math.min(n, max));
  // o traço é o mesmo enquanto sobe: conta de baixo para cima
  const tracos = $derived(Array.from({ length: quantos }, (_, k) => n - k));
  let caixa = $state<HTMLElement>();
  let antes = untrack(() => n);
  $effect(() => {
    const agora = n, d = antes - agora;
    antes = agora;
    // saiu um cartão: o monte inteiro sobe um traço
    if (d === 1 && caixa && !movimento.reduzido) caixa.animate([{ transform: "translateY(6px)" }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,0,0,1)" });
  });
</script>

<span class="monte" class:feito aria-hidden="true" bind:this={caixa}>
  {#each tracos as t (t)}<i style:--j={acaso(t)}></i>{/each}
  {#if licao}<i class="licao" style:--j={acaso(0)}></i>{/if}
</span>

<style>
  .monte { --e: 2px; --v: 4px; --jog: 4px; display: flex; flex-direction: column; gap: var(--v); }
  i { height: var(--e); border-radius: 1px; background: var(--fio, var(--campo)); transform: translateX(calc(var(--j) * var(--jog))); transition: background 140ms, transform 220ms cubic-bezier(0.2, 0, 0, 1); }
  .licao { height: calc(var(--e) * 2); background: var(--dobra); }
  .feito i { background: var(--peca); transform: none; }
</style>
