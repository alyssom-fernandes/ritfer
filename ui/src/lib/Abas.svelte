<!--
  As abas de uma página: uma parada de Tab só, setas para trocar, a escolhida sublinhada na cor da marca.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" generics="T extends string">
  let { abas, aba, rotulo, prefixo, painel, onescolher }: {
    abas: { id: T; rotulo: string }[];
    aba: T;
    rotulo: string;
    /** de onde saem os ids: "aba-ingles" dá "aba-ingles-ler" */
    prefixo: string;
    /** o id do painel que elas trocam */
    painel: string;
    onescolher: (a: T) => void;
  } = $props();
  function tecla(e: KeyboardEvent) {
    const i = abas.findIndex((x) => x.id === aba), u = abas.length;
    const k = ({ ArrowRight: (i + 1) % u, ArrowLeft: (i + u - 1) % u, Home: 0, End: u - 1 } as Record<string, number>)[e.key];
    if (k === undefined) return;
    e.preventDefault();
    onescolher(abas[k].id);
    document.getElementById(`${prefixo}-${abas[k].id}`)?.focus();
  }
</script>

<div class="abas" role="tablist" aria-label={rotulo}>
  {#each abas as a (a.id)}
    <button id="{prefixo}-{a.id}" role="tab" aria-selected={aba === a.id} aria-controls={painel} tabindex={aba === a.id ? 0 : -1} onclick={() => onescolher(a.id)} onkeydown={tecla}>{a.rotulo}</button>
  {/each}
</div>

<style>
  .abas { display: flex; gap: 14px; border-bottom: 1px solid var(--linha); }
  button { min-width: 44px; min-height: 44px; margin-bottom: -1px; padding: 0 2px; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--grafite); font: inherit; font-size: min(1rem, 5vw); font-weight: 620; cursor: pointer; }
  button:hover { color: var(--tinta); }
  button[aria-selected="true"] { color: var(--tinta); border-color: var(--marca); font-weight: 720; }
</style>
