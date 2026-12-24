<!--
  Ritfer: o objetivo, perguntado depois de a pessoa já ter estudado, no fim do Hoje, sem tapar nada. Com uma língua: o
  nível e os minutos por dia. Sem língua: a meta mínima de cartões. "Agora não" também conta, e tudo muda depois em
  Ajustes.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  /** já deu cinco respostas nesta abertura do app: na volta ao Hoje a pergunta nasce com a tela, e não um instante depois */
  let jaEstudou = false;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { gravarHabito, lerHabito } from "./habito";
  import { lingua } from "./lingua/atual.svelte";
  import { nucleo } from "./nucleo";
  import { dispensarObjetivo, gravarObjetivo, MINUTOS, NIVEIS_OBJETIVO, type NivelObjetivo } from "./objetivo";
  import { eventosDeTodas } from "./pratica/armazem";

  let { onfechar }: { onfechar: () => void } = $props();
  let estudou = $state(jaEstudou);
  let nivel = $state<NivelObjetivo | null>(null);
  let titulo = $state<HTMLElement>();
  onMount(async () => {
    if (estudou) return;
    const [r, p] = await Promise.all([nucleo.resumo().catch(() => null), eventosDeTodas().then((l) => l.length).catch(() => 0)]);
    estudou = jaEstudou = (r?.respostas_na_media ?? 0) >= 5 || p >= 5;
  });
  function escolherNivel(n: NivelObjetivo) { nivel = n; titulo?.focus({ preventScroll: true }); }
  function comMinutos(minutos: number) { gravarObjetivo({ foco: "tudo", minutos, nivel: nivel ?? "A2", nome: "" }); onfechar(); }
  async function comCartoes(meta: number) {
    await lerHabito().then((h) => gravarHabito({ ...h, meta })).catch(() => {});
    dispensarObjetivo();
    onfechar();
  }
  const depois = () => { dispensarObjetivo(); onfechar(); };
</script>

{#if estudou}
  <section class="primeira" aria-labelledby="t-primeira">
    <h2 id="t-primeira" tabindex="-1" bind:this={titulo}>{!lingua.escolhida ? "Quantos cartões por dia, no mínimo?" : nivel ? "Quantos minutos por dia?" : `Quanto ${lingua.nome} você já sabe?`}</h2>
    <div class="fichas">
      {#if !lingua.escolhida}
        {#each [5, 10, 20, 40] as n (n)}<button onclick={() => comCartoes(n)}>{n}</button>{/each}
      {:else if nivel}
        {#each MINUTOS as n (n)}<button onclick={() => comMinutos(n)}>{n}</button>{/each}
      {:else}
        {#each NIVEIS_OBJETIVO as n (n.id)}<button onclick={() => escolherNivel(n.id)}>{n.rotulo.replace(/ \(.*/, "")}</button>{/each}
      {/if}
    </div>
    <button class="v-elo" onclick={depois}>Agora não</button>
  </section>
{/if}

<style>
  .primeira { max-width: var(--coluna); margin: 34px auto 0; padding: 0 22px 28px; }
  h2 { margin: 0 0 14px; font-size: 1.3125rem; line-height: 1.2; font-weight: 720; letter-spacing: -0.014em; text-wrap: balance; }
  h2:focus { outline: none; }
  .fichas { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px; }
  .fichas button { flex: 1 0 auto; min-width: 58px; min-height: 52px; padding: 0 16px; border: 0; border-radius: 13px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 1rem; font-weight: 660; cursor: pointer; transition: background-color 90ms; }
  .fichas button:hover { background: var(--frente); color: var(--frente-texto); }
  @media (min-width: 60em) { .primeira { max-width: 1440px; margin: 0; padding: 0 clamp(32px, 3.6vw, 56px) 48px; } .fichas { max-width: 560px; } .fichas button { flex: 0 1 auto; } }
  /* onde o Hoje se centra */
  @media (min-width: 112em) { .primeira { max-width: 1840px; margin: 0 auto; } }
</style>
