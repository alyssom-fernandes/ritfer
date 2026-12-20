<!--
  A casca de cada exercício da prática: o "voltar", o título com o "?", o progresso da rodada
  (texto e barra) e o botão dos sons de retorno, que fica à vista no próprio exercício.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { getContext, onMount, type Snippet } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { parar } from "./audio";
  import { gravarNivelSom, nivelSom, type NivelSom } from "../sons";
  import { imersao } from "../imersao.svelte";

  onMount(() => imersao.entrar());

  let { titulo, dica = "", voltar = "Praticar", onvoltar, progresso = "", children, lado }: {
    titulo: string; dica?: string; voltar?: string; onvoltar: () => void; progresso?: string;
    children: Snippet; lado?: Snippet;
  } = $props();
  function sair() { parar(); onvoltar(); }
  // aberto pela Trilha: o "voltar" para o hub diz Trilha (e o Praticar devolve à Trilha)
  const origem = getContext<{ rotulo: string } | undefined>("ritfer:origem-exercicio");
  const rotuloVoltar = $derived(voltar === "Praticar" && origem ? origem.rotulo : voltar);

  // "3 de 10" vira também uma barra: a parte feita é a anterior à atual
  const fracao = $derived.by(() => {
    const m = /^(\d+) de (\d+)/.exec(progresso);
    return m && +m[2] > 0 ? Math.min(1, (+m[1] - 1) / +m[2]) : null;
  });

  let som = $state<NivelSom>(nivelSom());
  const PROXIMO: Record<NivelSom, NivelSom> = { desligado: "discreto", discreto: "claro", claro: "desligado" };
  const ROTULO: Record<NivelSom, string> = { desligado: "Sons desligados", discreto: "Sons discretos", claro: "Sons claros" };
  function trocarSom() { som = PROXIMO[som]; gravarNivelSom(som); }
</script>

<div class="topo">
  <button class="voltar-pagina" onclick={sair}><Icone nome="voltar" tamanho={18} /> {rotuloVoltar}</button>
  <button class="som" onclick={trocarSom} title="Sons de acerto e erro (o áudio em inglês não muda). Clique para trocar."
    aria-label="{ROTULO[som]}. Trocar o nível dos sons de acerto e erro">
    <Icone nome={som === "desligado" ? "sem-som" : "som"} tamanho={18} /><span>{ROTULO[som]}</span>
  </button>
</div>
<header class="pagina-cabeca">
  <h1 tabindex="-1" class="com-dica">{titulo}{#if dica}<Dica rotulo="Sobre {titulo}" texto={dica} />{/if}</h1>
  {#if progresso}<p class="progresso" aria-live="polite">{progresso}</p>{/if}
</header>
{#if fracao !== null}
  <div class="barra" aria-hidden="true"><span style="transform: scaleX({fracao})"></span></div>
{/if}
{#if lado}
  <div class="com-painel">
    <div class="coluna-ex">{@render children()}</div>
    <aside class="painel">{@render lado()}</aside>
  </div>
{:else}
  <div class="coluna-ex unica">{@render children()}</div>
{/if}

<style>
  .topo { display: flex; justify-content: space-between; align-items: center; gap: var(--e2); }
  .som { font: inherit; font-size: var(--t-1); display: inline-flex; align-items: center; gap: 6px; border: 0; background: none;
    color: var(--grafite); padding: 6px 8px; border-radius: var(--r-controle); cursor: pointer; min-height: 36px; }
  .som:hover { background: var(--superficie-2); color: var(--tinta); }
  @media (max-width: 32.5em) { .som span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  .progresso { margin: 0; color: var(--grafite); font-weight: 600; font-variant-numeric: tabular-nums; }
  .barra { height: 4px; border-radius: 2px; background: var(--linha); overflow: hidden; max-width: 820px; margin-top: calc(-1 * var(--e2)); }
  .barra span { display: block; height: 100%; background: var(--marca); transform-origin: left; transition: transform 240ms var(--curva); }
  .coluna-ex { display: grid; gap: var(--e4); align-content: start; min-width: 0; }
  .coluna-ex.unica { max-width: 820px; }
  /* no celular, com um exercício aberto, o título "Inglês" e as abas saem: o "voltar" basta, e a
     pergunta sobe ~100 px (a classe imersivo é da casca, ligada pelo imersao.entrar() acima) */
  @media (max-width: 44.9375em) { :global(.app.imersivo .ingles > .faixa) { display: none; } }
</style>
