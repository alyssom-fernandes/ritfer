<!--
  O fim de uma rodada: um momento próprio. As peças enchem uma a uma (cheia é acerto, vazada é o que
  falta), o resultado em número grande e a próxima ação no polegar.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { getContext, onMount, type Snippet } from "svelte";
  import { lingua } from "../lingua/atual.svelte";

  let { numero, titulo, feitas, certas = 0, total = 0, rever = [], children, acoes }: {
    /** o resultado em destaque: "7 de 8" */
    numero?: string;
    titulo: string;
    /** o resultado de cada item, na ordem; sem ele, contam as certas e o total */
    feitas?: boolean[]; certas?: number; total?: number;
    /** as frases que escaparam, para ler de novo antes de sair */
    rever?: string[];
    children?: Snippet; acoes?: Snippet;
  } = $props();
  // aberto pela Trilha: o fim leva ao próximo passo dela, sem voltar para procurar
  const origem = getContext<{ proximo?: () => Promise<{ nome: string; ir: () => void } | null> } | undefined>("ritfer:origem-exercicio");
  let seguinte = $state<{ nome: string; ir: () => void } | null>(null);
  onMount(() => {
    let vivo = true;
    // o resultado desta rodada ainda está sendo gravado quando o fim aparece
    const t = setTimeout(() => void origem?.proximo?.().then((x) => { if (vivo) seguinte = x; }).catch(() => {}), 300);
    return () => { vivo = false; clearTimeout(t); };
  });
  const pecas = $derived(feitas ?? Array.from({ length: total }, (_, k) => k < certas));
  /** poucas peças ficam grandes; muitas, em fileiras de oito */
  const colunas = $derived(pecas.length <= 5 ? pecas.length : pecas.length <= 10 ? Math.ceil(pecas.length / 2) : 8);
</script>

<section class="fim" aria-label="Fim da rodada">
  <div class="meio">
    {#if pecas.length}
      <div class="retas" class:muitas={pecas.length > 10} style:--n={colunas} aria-hidden="true">{#each pecas as f, k (k)}<i class:feita={f} style:--k={k}></i>{/each}</div>
    {/if}
    <h2>{#if numero}<strong>{numero}</strong>{" "}{/if}{titulo}</h2>
    {#if rever.length}
      <ul class="rever" aria-label="Para ler de novo" lang={lingua.tag}>{#each rever.slice(0, 3) as r, k (k)}<li>{r[0].toUpperCase() + r.slice(1)}</li>{/each}</ul>
      {#if rever.length > 3}<p class="mais">e mais {rever.length - 3}</p>{/if}
    {/if}
    {#if children}<div class="texto">{@render children()}</div>{/if}
  </div>
  {#if acoes}<div class="acoes-fim">{@render acoes()}{#if seguinte}<button class="v-contorno" onclick={seguinte.ir}>Próximo passo: {seguinte.nome}</button>{/if}</div>{/if}
</section>

<style>
  .fim { min-height: 100%; display: flex; flex-direction: column; gap: 24px; }
  .meio { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .retas { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 52px)); gap: 12px; margin-bottom: 34px; }
  .retas i { aspect-ratio: 26 / 37; border: 2.5px solid var(--campo); border-radius: 18%; }
  .muitas { gap: 9px; grid-template-columns: repeat(var(--n), minmax(0, 32px)); }
  .muitas i { border-width: 2px; }
  .retas .feita { background: var(--peca); border-color: var(--peca); }
  @media (prefers-reduced-motion: no-preference) {
    .retas .feita { animation: enche 200ms var(--mola) calc(120ms + var(--k) * 60ms) backwards; }
    @keyframes enche { from { background: transparent; border-color: var(--campo); transform: scale(0.92); } }
  }
  h2 { margin: 0; font-size: 1.5rem; line-height: 1.2; font-weight: 700; font-stretch: 107%; letter-spacing: -0.012em; text-wrap: balance; }
  strong { display: block; margin-bottom: 6px; font-size: clamp(min(4rem, 20vw), 20vw, 5.5rem); line-height: 0.95; font-weight: 760; font-stretch: 112%; letter-spacing: -0.045em; }
  /* o verso das que escaparam: a mesma cor da resposta */
  .rever { list-style: none; margin: 20px 0 0; padding: 0; display: grid; gap: 4px; }
  .rever li { padding: 12px 16px; border-radius: 6px; background: var(--verso); color: var(--verso-texto); font-size: 1.0625rem; line-height: 1.35; font-weight: 600; box-shadow: 0 0 0 1px var(--linha); }
  .rever li:first-child { border-radius: 16px 16px 6px 6px; }
  .rever li:last-child { border-radius: 6px 6px 16px 16px; }
  .rever li:only-child { border-radius: 16px; }
  .mais { margin: 8px 0 0; font-size: 0.9375rem; color: var(--grafite); }
  .texto { display: grid; gap: 10px; margin-top: 14px; }
  .texto :global(p) { margin: 0; font-size: 1.03125rem; line-height: 1.45; color: var(--grafite); text-wrap: pretty; }
  .acoes-fim { display: grid; gap: 4px; }
  @media (min-width: 45em) { .fim { min-height: 0; max-width: 620px; width: 100%; margin: 0 auto; } .meio { padding: 30px 0 10px; } }
</style>
