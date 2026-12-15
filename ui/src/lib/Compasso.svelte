<!--
  O compasso da sessão: uma batida por resposta, na cor da nota, agrupadas de 4
  em 4 como num compasso, com uma barra a cada 16. A próxima batida pulsa de leve.
-->
<script lang="ts">
  let { meta, batidas, fechado = false }: { meta: number; batidas: number[]; fechado?: boolean } = $props();

  const MAX = 96;
  const vagas = $derived(Math.max(1, Math.min(MAX, Math.max(meta, batidas.length))));
  const deslocamento = $derived(Math.max(0, batidas.length - MAX + 8));
  const nomes = ["", "De novo", "Difícil", "Bom", "Fácil"];
  // a cor não é o único código: a altura da batida cresce com a nota
  const ALTURAS = [0, 9, 14, 18, 22];
  const resumo = $derived.by(() => {
    const partes = [1, 2, 3, 4]
      .map((n) => [n, batidas.filter((b) => b === n).length] as const)
      .filter(([, q]) => q > 0)
      .map(([n, q]) => `${q} ${nomes[n]}`);
    return `${batidas.length} de ${meta} respostas${partes.length ? ": " + partes.join(", ") : ""}`;
  });
</script>

<div class="compasso" class:fechado role="progressbar" aria-valuemin="0" aria-valuemax={meta} aria-valuenow={batidas.length}
  aria-label="Compasso da sessão" aria-valuetext={resumo}>
  {#each { length: vagas } as _, i (i)}
    {@const n = batidas[i + deslocamento]}
    <span
      class="vaga"
      class:ultima={i + deslocamento === batidas.length - 1}
      class:cheia={n !== undefined}
      class:proxima={i + deslocamento === batidas.length}
      class:grupo={i % 4 === 0 && i > 0}
      class:barra={i % 16 === 0 && i > 0}
      style:--cor={n ? `var(--nota-${n})` : undefined}
      style:--alto={n ? `${ALTURAS[n]}px` : undefined}
      title={n ? nomes[n] : undefined}
      style:--k={i}
    ></span>
  {/each}
  {#if fechado}<span class="barra-final" aria-hidden="true"></span>{/if}
</div>

<style>
  .compasso {
    display: flex;
    align-items: flex-end;
    gap: clamp(1px, 0.35vw, 3px);
    height: 22px;
    min-width: 0;
    max-width: 560px;
    align-self: center;
    overflow: hidden;
  }
  .vaga {
    flex: 1 1 0;
    max-width: 28px;
    min-width: 1px;
    height: 8px;
    border-radius: 2px;
    background: var(--linha-forte);
    transform-origin: bottom;
    transition: background var(--d-rapida);
  }
  .vaga.grupo { margin-left: clamp(2px, 0.5vw, 4px); }
  .vaga.barra { margin-left: clamp(4px, 1.2vw, 10px); }
  .vaga.cheia {
    background: var(--cor);
    height: var(--alto, 18px);
    /* acende quando a batida que voa do botão pousa (Estudo.svelte, voarBatida) */
    animation: batida 220ms var(--mola) 230ms backwards;
  }
  .vaga.cheia:not(:last-child):not(.ultima) { animation-delay: 0ms; }
  .vaga.proxima {
    background: var(--superficie-2);
    box-shadow: inset 0 0 0 1.5px var(--tinta);
    height: 12px;
    animation: espera 1.6s ease-in-out infinite;
  }
  @keyframes batida {
    0% { transform: scaleY(0); background: var(--linha-forte); }
    1% { transform: scaleY(0.2); filter: brightness(1.4); }
    60% { transform: scaleY(1.12); }
    100% { transform: scaleY(1); filter: none; }
  }
  @keyframes espera { 50% { opacity: 0.35; } }
  /* fim da sessão: a barra dupla da partitura fecha o compasso, e as batidas tocam de novo, uma vez */
  .fechado .vaga:not(.cheia) { display: none; }
  .fechado .vaga.cheia { animation: reprise 420ms var(--mola) calc(var(--k) * 28ms) both; }
  @keyframes reprise { 40% { transform: scaleY(1.25); filter: brightness(1.25); } }
  .barra-final {
    flex: none;
    align-self: stretch;
    width: 7px;
    margin-left: 6px;
    margin-top: -5px;
    margin-bottom: -5px;
    border-left: 1.5px solid var(--tinta);
    border-right: 4px solid var(--tinta);
    opacity: 0.8;
    animation: fecha 300ms var(--mola) both;
    animation-delay: calc(var(--d-media) + 80ms);
  }
  @keyframes fecha { from { transform: scaleY(0); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .vaga.cheia, .vaga.proxima, .fechado .vaga.cheia, .barra-final { animation: none; }
  }
</style>
