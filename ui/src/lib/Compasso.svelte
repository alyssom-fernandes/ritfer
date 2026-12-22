<!--
  O trilho da sessão: uma peça por cartão. Vazada, ainda falta; cheia, foi respondida; quanto mais
  torta, antes o cartão volta. Numa sessão comprida as peças ficariam miúdas: vira uma barra fina.
-->
<script lang="ts">
  import { GIRO } from "./giro";
  // antes: respostas que já entraram hoje na mesma sessão do plano, para quem continua ver
  // "3 de 10" e não recomeçar em "0 de 7" (a nota delas não é conhecida aqui: peça reta)
  // tempo: o plano por tempo (ms); o trilho vira um fio com os minutos estudados hoje
  let { meta, batidas, antes = 0, tempo }: { meta: number; batidas: number[]; antes?: number; tempo?: { meta: number; feito: number } } = $props();
  const minutos = (ms: number) => Math.floor(ms / 60_000);
  const feitas = $derived(antes + batidas.length);
  const total = $derived(Math.max(meta + antes, feitas));
  const nomes = ["", "De novo", "Difícil", "Bom", "Fácil"];
  const resumo = $derived.by(() => {
    const partes = [1, 2, 3, 4]
      .map((n) => [n, batidas.filter((b) => b === n).length] as const)
      .filter(([, q]) => q > 0)
      .map(([n, q]) => `${q} ${nomes[n]}`);
    return `${feitas} de ${total} respostas${partes.length ? ": " + partes.join(", ") : ""}`;
  });
</script>

{#if tempo}
  <div class="trilho" role="progressbar" aria-valuemin="0" aria-valuemax={minutos(tempo.meta)} aria-valuenow={Math.min(minutos(tempo.feito), minutos(tempo.meta))}
    aria-label="Tempo estudado hoje" aria-valuetext="{minutos(tempo.feito)} de {minutos(tempo.meta)} minutos; {resumo}">
    <span class="fio"><i style:transform="scaleX({Math.min(1, tempo.feito / tempo.meta)})"></i></span>
    <span class="n">{minutos(tempo.feito)} de {minutos(tempo.meta)} min</span>
  </div>
{:else}
<div class="trilho" role="progressbar" aria-valuemin="0" aria-valuemax={total} aria-valuenow={feitas} aria-label="Progresso da sessão" aria-valuetext={resumo}>
  {#if total > 16}
    <span class="fio"><i style:transform="scaleX({feitas / total})"></i></span>
  {:else}
    {#each { length: total } as _, i (i)}
      {@const n = i < antes ? 0 : batidas[i - antes]}
      <span class="peca" class:feita={n !== undefined} class:k1={n === 1} class:agora={i === feitas} style:--g="{n ? GIRO[n] : 0}deg"></span>
    {/each}
  {/if}
  <span class="n">{feitas} de {total}</span>
</div>
{/if}

<style>
  .trilho { display: flex; align-items: center; gap: 7px; min-height: 30px; }
  .n { margin-left: auto; padding-left: 8px; font-size: 14px; color: var(--grafite); white-space: nowrap; }
  .fio { flex: 1; height: 5px; border-radius: 3px; background: var(--linha); overflow: hidden; }
  .fio i { display: block; height: 100%; border-radius: 3px; background: var(--marca); transform-origin: 0 0; transition: transform var(--d-media) var(--mola); }
  .peca { transition: transform var(--d-media) var(--mola); }
  @media (max-width: 26em) { .trilho { gap: clamp(3px, 1.4vw, 7px); } }
</style>
