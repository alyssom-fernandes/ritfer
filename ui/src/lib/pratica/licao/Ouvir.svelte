<!--
  Ouvir o trecho da lição pronta: a frente do cartão diz o que se vai ouvir; ao tocar, ele vira, e cada fala
  aparece quando é dita. Tocar numa fala repete só ela.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import Icone from "../../Icone.svelte";
  import { LINGUAS } from "../../lingua/linguas";
  import type { ApoioLingua } from "../../lingua/conteudo";
  import TextoLingua from "../../lingua/TextoLingua.svelte";
  import { ouvirFala } from "../../lingua/tocador";
  import { cronometro } from "../armazem";
  import { esperar, parar } from "../audio";
  import Mesa from "../Mesa.svelte";
  import { semSom } from "../semSom.svelte";
  import type { FalaLicao, Fonte } from "../licao";
  import { teclado } from "../../lingua/exercicios/tela";

  let { ap, fonte, falas, seguir }: { ap: ApoioLingua; fonte: Fonte; falas: FalaLicao[]; seguir: () => void } = $props();
  /** até onde a conversa já apareceu, e a fala que está soando */
  let ate = $state(-1), tocando = $state(-1), acabou = $state(false), pt = $state(false), vez = 0;
  let lista = $state<HTMLElement>(), botao = $state<HTMLButtonElement>();
  const quem = $derived([...new Set(falas.map((f) => f.q).filter(Boolean))].slice(0, 3) as string[]);
  const tag = $derived(LINGUAS[ap.l].tag);
  onDestroy(() => { vez++; parar(); });
  $effect(() => cronometro("escuta", ap.l));

  async function mostrar(k: number) {
    ate = Math.max(ate, k); tocando = k;
    await tick();
    lista?.children[k]?.scrollIntoView({ block: "nearest" });
  }
  async function ouvir(desde = 0) {
    const minha = ++vez;
    parar(); semSom.limpar();
    for (let k = desde; k < falas.length; k++) {
      await mostrar(k);
      const soou = await ouvirFala(falas[k].a, falas[k].t, 1, ap.l).catch(() => false);
      if (minha !== vez) return;
      // sem som, a conversa inteira aparece para ler
      if (!soou) { ate = falas.length - 1; break; }
      await esperar(260);
      if (minha !== vez) return;
    }
    tocando = -1; acabou = true;
    await tick();
    botao?.focus({ preventScroll: true });
  }
  async function uma(k: number) { const minha = ++vez; parar(); tocando = k; await ouvirFala(falas[k].a, falas[k].t, 1, ap.l).catch(() => false); if (minha === vez) tocando = -1; }
  /** quem já entendeu não espera: a conversa aparece inteira */
  function pular() { vez++; parar(); ate = falas.length - 1; tocando = -1; acabou = true; }
  function tecla(e: KeyboardEvent) {
    teclado(e, { espaco: () => (tocando >= 0 ? pular() : void ouvir()), enter: ate < 0 ? () => void ouvir() : acabou ? seguir : undefined });
  }
</script>

<svelte:window onkeydown={tecla} />

<Mesa outro={ate >= 0}>
  {#snippet topo()}<p class="px-como">{fonte.tipo === "dialogo" ? "Ouça a conversa" : "Ouça o trecho"}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente alto" tabindex="-1">
      <p class="v-frase" lang={fonte.naLingua ? tag : undefined}>{fonte.titulo}</p>
      {#if quem.length > 1}<p class="v-traducao">{quem.slice(0, -1).join(", ")} e {quem.at(-1)}</p>{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <ol class="conversa" bind:this={lista}>
      {#each falas as f, k (k)}
        <li class:falta={k > ate} class:quieta={tocando >= 0 && tocando !== k} class:troca={!!f.q && f.q !== falas[k - 1]?.q} aria-hidden={k > ate}>
          {#if f.q && f.q !== falas[k - 1]?.q}<small>{f.q}</small>{/if}
          <button lang={tag} disabled={k > ate} onclick={() => void uma(k)} title="Ouvir esta fala"><TextoLingua a={ap} t={f.t} /></button>
          {#if pt}<span>{f.pt}</span>{/if}
        </li>
      {/each}
    </ol>
  {/snippet}
  {#snippet pe()}
    {#if ate < 0}
      <button class="v-grande" onclick={() => void ouvir()}><Icone nome="som" tamanho={24} />Ouvir <kbd>Enter</kbd></button>
    {:else}
      <div class="v-par">
        {#if tocando >= 0 && !acabou}<button class="v-quieto" onclick={pular}>Mostrar tudo</button>
        {:else}<button class="v-quieto" onclick={() => void ouvir()}>Ouvir de novo</button>{/if}
        <button class="v-quieto" aria-pressed={pt} onclick={() => (pt = !pt)}>{pt ? "Sem o português" : "Em português"}</button>
      </div>
      <button class="v-grande" bind:this={botao} disabled={!acabou} onclick={seguir}>Entendi <kbd>Enter</kbd></button>
    {/if}
  {/snippet}
</Mesa>

<style>
  /* como o cartão do estudo: o título no alto, quem fala no pé */
  .alto { flex: 1; align-content: space-between; }
  /* a conversa comprida rola dentro do cartão: o botão continua no lugar */
  .conversa { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; max-height: max(200px, calc(var(--alto, 100dvh) - 330px - var(--aviso, 0px))); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .conversa li { display: grid; justify-items: start; gap: 1px; scroll-margin: 40px; transition: opacity 180ms; }
  .conversa .troca:not(:first-child) { margin-top: 4px; }
  /* a fala que ainda não foi dita guarda o lugar: nada pula quando ela chega */
  .conversa .falta { opacity: 0; }
  .conversa .quieta:not(.falta) { opacity: 0.5; }
  small { font-size: 0.875rem; font-weight: 600; color: var(--grafite); }
  /* a fala tem a altura do dedo: tocar nela é ouvir de novo */
  li button { min-height: 44px; margin: 0; padding: 8px 0; border: 0; background: none; color: var(--tinta); font: inherit; font-size: 1.25rem; line-height: 1.32; font-weight: 640; font-stretch: 104%; letter-spacing: -0.008em; text-align: left; text-wrap: pretty; cursor: pointer; }
  li small + button { padding-top: 4px; }
  li button + span { margin-top: -6px; padding-bottom: 6px; }
  @media (min-width: 68.75em) { .conversa { gap: 4px; } li button { font-size: 1.5rem; } }
  li span { font-size: 0.96875rem; line-height: 1.38; color: var(--grafite); }
  @media (hover: hover) { li button:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; text-decoration-color: var(--grifo); } }
  :global(:root[data-apertada]) li button { font-size: 1.125rem; }
  @media (prefers-reduced-motion: reduce) { .conversa li { transition: none; } }
</style>
