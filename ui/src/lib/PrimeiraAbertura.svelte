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
  onMount(() => caixa?.showModal());
  function fechar() { dispensarObjetivo(); caixa?.close(); }
</script>

<dialog bind:this={caixa} class="primeira" aria-labelledby="t-primeira" onclose={() => { dispensarObjetivo(); onfechar(); }}>
  <header>
    <h2 id="t-primeira">Qual é o seu objetivo?</h2>
    <p>Três perguntas rápidas para o app sugerir a prática certa. Dá para mudar depois em Ajustes.</p>
  </header>
  <ObjetivoForm rotulo="Começar" onsalvo={() => caixa?.close()} />
  <button class="agora-nao" onclick={fechar}>Agora não</button>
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
  .agora-nao { margin-top: var(--e3); font: inherit; border: 0; background: none; color: var(--grafite); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 6px 0; }
</style>
