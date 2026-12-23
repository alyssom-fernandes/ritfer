<!--
  Ritfer: a área da língua que a pessoa estuda, com três abas: Ler (a biblioteca e o leitor), Praticar (os exercícios
  de ouvir, gramática, escrita e fala) e Trilha (capacidades em ordem, com domínio medido).
  A aba escolhida fica guardada neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Ler from "./Ler.svelte";
  import Folha from "../lib/Folha.svelte";
  import Linguas from "../lib/lingua/Linguas.svelte";
  import Preparar from "../lib/lingua/Preparar.svelte";
  import { lingua } from "../lib/lingua/atual.svelte";
  import { disponiveis } from "../lib/lingua/pacotes";
  import { parar } from "../lib/pratica/audio";
  import { aplicarVersaoNova, recarregarParaAtualizar } from "../lib/wasm";
  import type { TextoDeFora } from "../lib/idioma/textoDeFora";
  // a prática e a trilha vêm sob demanda: o pacote da abertura do app fica menor. Se o pedaço não
  // vier (o app ficou aberto durante uma publicação e o nome antigo saiu do ar), o app recarrega
  // na versão nova; se já recarregou há pouco, a aba mostra o erro com "Tentar de novo".
  let atualizando = $state(false);
  const sobDemanda = <T,>(carregar: () => Promise<T>) => () => carregar().catch((e) => {
    atualizando = recarregarParaAtualizar();
    throw e;
  });
  const carregarPraticar = sobDemanda(() => import("../lib/pratica/Praticar.svelte"));
  const carregarTrilha = sobDemanda(() => import("../lib/pratica/Trilha.svelte"));

  type Aba = "ler" | "praticar" | "trilha";
  const ABAS: { id: Aba; rotulo: string }[] = [
    { id: "ler", rotulo: "Ler" }, { id: "praticar", rotulo: "Praticar" }, { id: "trilha", rotulo: "Trilha" },
  ];
  const CHAVE = "ritfer-ingles-aba";
  let { abaInicial = null, exercicio = null, deFora = null, onrecebido }: {
    abaInicial?: Aba | null; exercicio?: string | null;
    /** um texto que chegou de fora (#ler=): abre direto no leitor */
    deFora?: TextoDeFora | null; onrecebido?: () => void;
  } = $props();
  // com uma língua só pronta, não há o que trocar
  let haOutras = $state(false);
  let trocando = $state(false);
  let escolhendo = $state(false);
  onMount(() => { void disponiveis().then((d) => (haOutras = d.some((x) => x.lingua !== lingua.id))); });
  const guardada = (() => { try { return localStorage.getItem(CHAVE) as Aba | null; } catch { return null; } })();
  let aba = $state<Aba>(untrack(() => (deFora ? "ler" : exercicio ? "praticar" : abaInicial)) ?? (ABAS.some((a) => a.id === guardada) ? guardada! : "ler"));
  /** pedido de abrir um exercício (da trilha ou de outra tela) */
  // um exercício pedido de fora (a sessão do dia, no Hoje) abre direto na aba Praticar
  const pedidoFora = untrack(() => exercicio);
  let pedido = $state<{ ex: string; arg?: string; n: number; de?: "trilha" | "hoje" | "ler" } | null>(pedidoFora ? { ex: pedidoFora, n: 1, de: "hoje" } : null);

  /** o texto aberto no leitor quando um exercício saiu dele (para voltar ao mesmo texto) */
  let textoDoLer = $state<string | null>(null);
  function escolher(a: Aba) {
    parar();
    aba = a;
    try { localStorage.setItem(CHAVE, a); } catch { /* vale só agora */ }
  }
  function tecla(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const i = ABAS.findIndex((x) => x.id === aba);
    const prox = ABAS[(i + (e.key === "ArrowRight" ? 1 : ABAS.length - 1)) % ABAS.length].id;
    textoDoLer = null;
    escolher(prox);
    document.getElementById(`aba-ingles-${prox}`)?.focus();
  }
  function abrirExercicio(ex: string, arg?: string) {
    pedido = { ex, arg, n: (pedido?.n ?? 0) + 1, de: "trilha" };
    escolher("praticar");
  }
</script>

{#snippet semAba()}
  <div class="sem-aba" role="status">
    {#if atualizando}<p>Atualizando o app…</p>
    {:else}<p>Não deu para abrir esta aba.</p><button class="botao" onclick={() => void aplicarVersaoNova()}>Tentar de novo</button>{/if}
  </div>
{/snippet}

<div class="ingles">
  <header class="faixa">
    <div class="titulo">
      <h1 tabindex="-1">{escolhendo ? "Línguas" : lingua.titulo}</h1>
      {#if haOutras && !escolhendo}<button class="trocar" aria-haspopup="dialog" onclick={() => (trocando = true)}>Trocar de língua</button>{/if}
    </div>
    {#if !escolhendo}<div class="abas" role="tablist" aria-label={lingua.titulo}>
      {#each ABAS as a (a.id)}
        <button id="aba-ingles-{a.id}" role="tab" aria-selected={aba === a.id} aria-controls="painel-ingles" tabindex={aba === a.id ? 0 : -1}
          onclick={() => { textoDoLer = null; escolher(a.id); }} onkeydown={tecla}>{a.rotulo}</button>
      {/each}
    </div>{/if}
  </header>
  <div id="painel-ingles" role={escolhendo ? undefined : "tabpanel"} aria-labelledby={escolhendo ? undefined : `aba-ingles-${aba}`}>
    <Preparar bind:escolhendo>
    {#if aba === "ler"}
      <Ler abrirTexto={textoDoLer} {deFora} {onrecebido} onpraticar={(ex, arg, texto) => { textoDoLer = texto ?? null; pedido = { ex, arg, n: (pedido?.n ?? 0) + 1, de: "ler" }; escolher("praticar"); }} />
    {:else if aba === "praticar"}
      {#key pedido?.n}
        {#await carregarPraticar() then m}<m.default {pedido} ontrilha={() => { pedido = null; escolher("trilha"); }} onler={() => { pedido = null; escolher("ler"); }} />{:catch}{@render semAba()}{/await}
      {/key}
    {:else}
      {#await carregarTrilha() then m}<m.default onabrir={abrirExercicio} />{:catch}{@render semAba()}{/await}
    {/if}
    </Preparar>
  </div>
</div>
{#if trocando}
  <Folha titulo="Trocar de língua" onfechar={() => (trocando = false)}>
    <Linguas onescolher={() => { parar(); pedido = null; textoDoLer = null; trocando = false; }} />
  </Folha>
{/if}

<style>
  /* o título da área e as abas; o conteúdo começa logo abaixo */
  .faixa { max-width: 480px; margin: 0 auto; padding: 14px 22px 0; }
  .titulo { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
  .trocar { min-height: 44px; padding: 0; border: 0; background: none; color: var(--grafite); font: inherit; font-size: 15px; font-weight: 620; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--linha); }
  .faixa h1 { margin: 6px 0 8px; font-size: 31px; line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; }
  .ingles :global(#painel-ingles > .v-pagina) { padding-top: 22px; }
  /* com um exercício ou um texto aberto, o título e as abas saem: o "voltar" basta */
  :global(.app.imersivo) .faixa { display: none; }
  .abas { display: flex; gap: 14px; border-bottom: 1px solid var(--linha); }
  .abas button { min-width: 44px; min-height: 44px; margin-bottom: -1px; padding: 0 2px; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--grafite); font: inherit; font-size: 16px; font-weight: 620; cursor: pointer; }
  .abas button:hover { color: var(--tinta); }
  .abas button[aria-selected="true"] { color: var(--tinta); border-color: var(--marca); font-weight: 720; }
  .sem-aba { display: grid; justify-items: start; gap: var(--e3); padding: var(--e6) clamp(var(--e5), 3vw, var(--e7)); color: var(--grafite); }
  .sem-aba p { margin: 0; }
  @media (min-width: 68.75em) {
    .faixa { max-width: none; margin: 0; padding: 46px clamp(40px, 5vw, 80px) 0; }
    .faixa > * { max-width: 1040px; }
    .faixa h1 { font-size: 38px; }
  }
</style>
