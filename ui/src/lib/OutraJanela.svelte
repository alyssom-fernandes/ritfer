<!--
  Ritfer: a janela que espera a vez (PWA). O app funciona em uma janela por vez: duas gravariam
  uma por cima da outra (lib/wasm.ts, "uma janela por vez"). main.ts mostra esta tela no lugar do app.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { abrirMesmoAssim, acompanharVez, usarAqui, type Vez } from "./wasm";
  let vez = $state<Vez>("espera");
  $effect(() => acompanharVez((v) => (vez = v)));
  const passando = $derived(vez === "passando" || vez === "minha");
</script>

<main class="v-pagina outra-janela">
  <h1>O Ritfer está aberto em outra janela</h1>
  <p class="v-intro" role="status">
    {#if passando}Salvando o que está na outra janela…
    {:else if vez === "nao-gravou"}A outra janela não conseguiu salvar. Volte a ela e toque em Tentar salvar.
    {:else if vez === "sem-resposta"}A outra janela não respondeu. O que ela não salvou se perde.
    {:else}Ele funciona em uma janela por vez, para nada se perder.{/if}
  </p>
  {#if vez === "sem-resposta"}
    <button class="v-grande" onclick={abrirMesmoAssim}>Abrir aqui mesmo assim</button>
    <button class="v-quieto" onclick={usarAqui}>Tentar de novo</button>
  {:else}
    <button class="v-grande" onclick={usarAqui} disabled={passando} aria-busy={passando}>Usar aqui</button>
  {/if}
</main>

<style>
  .outra-janela { min-height: 100dvh; display: grid; align-content: center; }
</style>
