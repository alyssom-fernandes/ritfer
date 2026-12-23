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
  import { camada } from "./voltar";

  let { onfechar }: { onfechar: () => void } = $props();
  let caixa = $state<HTMLDialogElement>();
  let titulo = $state<HTMLHeadingElement>();
  // o foco vai para o título, não para o primeiro rádio: com o anel de foco em "Ler" e a
  // seleção em "Um pouco de tudo", pareciam duas respostas marcadas
  onMount(() => { caixa?.showModal(); titulo?.focus(); return camada(() => caixa?.close()); });
  function fechar() { dispensarObjetivo(); caixa?.close(); }
</script>

<dialog bind:this={caixa} class="primeira v-ajustes" aria-labelledby="t-primeira" onclose={() => { dispensarObjetivo(); onfechar(); }}>
  <header>
    <h2 id="t-primeira" tabindex="-1" bind:this={titulo}>Qual é o seu objetivo?</h2>
    <p>Quatro perguntas rápidas para o app sugerir a prática certa. Dá para mudar depois em Ajustes.</p>
  </header>
  <ObjetivoForm rotulo="Começar" onsalvo={() => caixa?.close()} ondispensar={fechar} />
</dialog>

<style>
  .primeira {
    width: min(640px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto;
    padding: var(--e5); border: 0; border-radius: 24px;
    background: var(--folha); color: var(--tinta);
  }
  .primeira::backdrop { background: var(--veu); }
  header { margin-bottom: var(--e4); }
  h2 { margin: 0 0 var(--e2); font-size: 28px; line-height: 1.12; font-weight: 750; font-stretch: 111%; letter-spacing: -0.02em; }
  header p { margin: 0; color: var(--grafite); }
  h2:focus { outline: none; }
  /* os botões ficam presos ao pé do diálogo: no celular o conteúdo passa da tela, e o
     "Começar" ficava escondido embaixo */
  .primeira :global(.acoes) {
    position: sticky;
    bottom: calc(-1 * var(--e5));
    margin: 0 calc(-1 * var(--e5)) calc(-1 * var(--e5));
    padding: var(--e3) var(--e5) var(--e5);
    background: var(--folha);
    display: grid; grid-template-columns: 1fr auto; gap: 8px;
  }
</style>
