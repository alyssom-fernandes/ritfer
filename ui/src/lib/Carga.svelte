<!-- Os próximos sete dias: uma barra por dia, com o número em cima. A altura é proporcional ao número
     (o montinho de peças dava um bloco a qualquer dia: com 165 hoje, 2 e 6 ficavam iguais); quem tem
     cartão nunca some: 2 px no mínimo. -->
<script lang="ts">
  let { dias }: { dias: { nome: string; n: number }[] } = $props();
  const maior = $derived(Math.max(8, ...dias.map((d) => d.n)));
  const ALTO = 80;
  const numero = new Intl.NumberFormat("pt-BR");
</script>

<ul class="carga">
  {#each dias as d, i (i)}
    <li><b>{numero.format(d.n)}</b><span class="monte" aria-hidden="true" style:height="{d.n ? Math.max(2, (d.n / maior) * ALTO) : 0}px"></span><span>{d.nome}</span></li>
  {/each}
</ul>

<style>
  /* sete colunas sempre: com a letra do aparelho muito maior, a do gráfico para onde "hoje" ainda cabe na dele */
  .carga { container-type: inline-size; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); align-items: end; min-height: 122px; margin: 16px 0 14px; padding: 0; list-style: none; }
  .carga li { display: grid; justify-items: center; gap: 5px; font-size: min(0.8125rem, 5cqi); color: var(--grafite); }
  .carga b { color: var(--tinta); font-size: min(0.875rem, 5.4cqi); font-weight: 680; }
  .monte { width: clamp(24px, 46%, 46px); border-radius: 2px; background: var(--peca); }
  .carga li:first-child .monte { background: var(--tinta); }
  .carga li:first-child > span:last-child { color: var(--tinta); font-weight: 660; }
</style>
