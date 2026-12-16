<!--
  A casca de cada exercício da prática: o "voltar", o título com o "?" e o conteúdo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { parar } from "./audio";

  let { titulo, dica = "", voltar = "Praticar", onvoltar, progresso = "", children, lado }: {
    titulo: string; dica?: string; voltar?: string; onvoltar: () => void; progresso?: string;
    children: Snippet; lado?: Snippet;
  } = $props();
  function sair() { parar(); onvoltar(); }
</script>

<button class="voltar-pagina" onclick={sair}><Icone nome="voltar" tamanho={18} /> {voltar}</button>
<header class="pagina-cabeca">
  <h1 tabindex="-1" class="com-dica">{titulo}{#if dica}<Dica rotulo="Sobre {titulo}" texto={dica} />{/if}</h1>
  {#if progresso}<p class="progresso" aria-live="polite">{progresso}</p>{/if}
</header>
{#if lado}
  <div class="com-painel">
    <div class="coluna-ex">{@render children()}</div>
    <aside class="painel">{@render lado()}</aside>
  </div>
{:else}
  <div class="coluna-ex unica">{@render children()}</div>
{/if}

<style>
  .progresso { margin: 0; color: var(--grafite); font-weight: 600; font-variant-numeric: tabular-nums; }
  .coluna-ex { display: grid; gap: var(--e4); align-content: start; min-width: 0; }
  .coluna-ex.unica { max-width: 820px; }
</style>
