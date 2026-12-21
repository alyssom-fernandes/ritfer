<!-- Os próximos sete dias: um montinho de peças por dia, com o número em cima. -->
<script lang="ts">
  let { dias }: { dias: { nome: string; n: number }[] } = $props();
  const maior = $derived(Math.max(8, ...dias.map((d) => d.n)));
  const numero = new Intl.NumberFormat("pt-BR");
</script>

<ul class="carga">
  {#each dias as d, i (i)}
    <li><b>{numero.format(d.n)}</b><span class="monte" aria-hidden="true">{#each { length: d.n ? Math.max(1, Math.round((d.n / maior) * 8)) : 0 } as _, k (k)}<i></i>{/each}</span><span>{d.nome}</span></li>
  {/each}
</ul>

<style>
  .carga { display: grid; grid-template-columns: repeat(7, 1fr); align-items: end; min-height: 122px; margin: 16px 0 14px; padding: 0; list-style: none; }
  .carga li { display: grid; justify-items: center; gap: 5px; font-size: 13px; color: var(--grafite); }
  .carga b { color: var(--tinta); font-size: 14px; font-weight: 680; }
  .monte { display: grid; gap: 3px; }
  .monte i { width: 26px; height: 7px; border-radius: 2px; background: var(--peca); }
  .carga li:first-child i { background: var(--marca); }
</style>
