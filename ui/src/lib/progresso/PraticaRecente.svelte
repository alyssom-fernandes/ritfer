<!--
  A prática das línguas nos últimos 30 dias: o total de cada uma e o acerto por habilidade, a que mais precisa
  primeiro. Só aparece para quem fez exercício.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { PraticaDaLingua } from "./numeros";
  let { linguas }: { linguas: PraticaDaLingua[] } = $props();
  const num = new Intl.NumberFormat("pt-BR");
  const pct = (a: number, n: number) => Math.round((a / n) * 100);
</script>

{#each linguas as l (l.lingua)}
  <section>
    <p class="total"><b>{l.nome}</b><span>{num.format(l.n)} {l.n === 1 ? "exercício" : "exercícios"}, {pct(l.certos, l.n)}% certos</span></p>
    {#if l.habilidades.length}
      <ul>
        {#each l.habilidades as h (h.id)}
          <li title="{h.certos} de {h.n}"><span>{h.nome}</span><i aria-hidden="true"><i style:width="{pct(h.certos, h.n)}%"></i></i><b>{pct(h.certos, h.n)}%</b></li>
        {/each}
      </ul>
    {/if}
  </section>
{/each}

<style>
  section + section { margin-top: 22px; }
  .total { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; margin: 10px 0 0; font-size: 0.9375rem; color: var(--grafite); }
  .total b { color: var(--tinta); font-size: 1.0625rem; font-weight: 660; }
  ul { list-style: none; margin: 8px 0 0; padding: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) 40% 44px; align-items: center; gap: 14px; min-height: 36px; font-size: 0.9375rem; }
  li > i { height: 6px; border-radius: 2px; background: var(--superficie-2); overflow: hidden; }
  li > i > i { display: block; height: 100%; border-radius: 2px; background: var(--peca); }
  li b { font-weight: 660; text-align: right; }
</style>
