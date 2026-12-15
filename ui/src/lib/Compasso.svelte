<!--
  O compasso da sessão: uma batida por resposta, na cor da nota, agrupadas de 4
  em 4 como num compasso, com uma barra a cada 16. A próxima batida pulsa de leve.
-->
<script lang="ts">
  let { meta, batidas }: { meta: number; batidas: number[] } = $props();

  const MAX = 96;
  const vagas = $derived(Math.max(1, Math.min(MAX, Math.max(meta, batidas.length))));
  const deslocamento = $derived(Math.max(0, batidas.length - MAX + 8));
  const nomes = ["", "De novo", "Difícil", "Bom", "Fácil"];
</script>

<div class="compasso" role="progressbar" aria-valuemin="0" aria-valuemax={meta} aria-valuenow={batidas.length}
  aria-label="Respostas desta sessão">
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
      title={n ? nomes[n] : undefined}
    ></span>
  {/each}
</div>

<style>
  .compasso {
    display: flex;
    align-items: flex-end;
    gap: clamp(1px, 0.35vw, 3px);
    height: 22px;
    min-width: 0;
    align-self: center;
    overflow: hidden;
  }
  .vaga {
    flex: 1 1 0;
    max-width: 14px;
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
    height: 20px;
    /* acende quando a batida que voa do botão pousa (Estudo.svelte, voarBatida) */
    animation: batida var(--d-media) var(--mola) 400ms backwards;
  }
  .vaga.cheia:not(:last-child):not(.ultima) { animation-delay: 0ms; }
  .vaga.proxima {
    background: var(--ritmo);
    opacity: 0.55;
    animation: espera 1.6s ease-in-out infinite;
  }
  @keyframes batida {
    0% { transform: scaleY(0); background: var(--linha-forte); }
    1% { transform: scaleY(0.2); filter: brightness(1.4); }
    60% { transform: scaleY(1.12); }
    100% { transform: scaleY(1); filter: none; }
  }
  @keyframes espera { 50% { opacity: 0.2; } }
  @media (prefers-reduced-motion: reduce) {
    .vaga.cheia, .vaga.proxima { animation: none; }
  }
</style>
