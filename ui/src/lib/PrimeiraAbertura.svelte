<!--
  Ritfer: a pergunta da primeira abertura (o objetivo). Aparece uma vez; "Agora não" também
  conta. Muda depois em Ajustes, Objetivo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import ObjetivoForm from "./ObjetivoForm.svelte";
  import { dispensarObjetivo } from "./objetivo";

  let { onfechar }: { onfechar: () => void } = $props();
  let caixa = $state<HTMLDialogElement>();
  let titulo = $state<HTMLHeadingElement>();
  // o foco vai para o título, não para o primeiro rádio: com o anel de foco em "Ler" e a
  // seleção em "Um pouco de tudo", pareciam duas respostas marcadas
  onMount(() => { caixa?.showModal(); titulo?.focus(); });
  function fechar() { dispensarObjetivo(); caixa?.close(); }
</script>

<dialog bind:this={caixa} class="primeira" aria-labelledby="t-primeira" onclose={() => { dispensarObjetivo(); onfechar(); }}>
  <header>
    <h2 id="t-primeira" tabindex="-1" bind:this={titulo}>Qual é o seu objetivo?</h2>
    <p>Três perguntas rápidas para o app sugerir a prática certa. Dá para mudar depois em Ajustes.</p>
  </header>
  <ObjetivoForm rotulo="Começar" onsalvo={() => caixa?.close()} ondispensar={fechar} />
</dialog>

<style>
  .primeira {
    width: min(640px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto;
    padding: var(--e5); border: 0; border-radius: var(--r-palco);
    background: var(--superficie); color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
  }
  .primeira::backdrop { background: rgb(12 11 30 / 0.5); backdrop-filter: blur(3px); }
  header { margin-bottom: var(--e4); }
  h2 { margin: 0 0 var(--e2); }
  header p { margin: 0; color: var(--grafite); }
  h2:focus { outline: none; }
  /* os botões ficam presos ao pé do diálogo: no celular o conteúdo passa da tela, e o
     "Começar" ficava escondido embaixo */
  .primeira :global(.acoes) {
    position: sticky;
    bottom: calc(-1 * var(--e5));
    margin: 0 calc(-1 * var(--e5)) calc(-1 * var(--e5));
    padding: var(--e3) var(--e5) var(--e5);
    background: var(--superficie);
    box-shadow: 0 -1px 0 var(--linha);
  }
</style>
