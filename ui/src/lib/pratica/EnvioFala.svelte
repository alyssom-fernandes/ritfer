<!--
  A linha da Privacidade (Ajustes) sobre "O que a máquina entendeu": diz que a gravação sai do
  aparelho e deixa desligar o envio (o aviso volta na próxima gravação). Fica num componente
  para que Dados.svelte, de outro pacote, só precise de uma linha.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { avisoAceito, desligarEnvio } from "./entendeu";

  let ligado = $state(avisoAceito());
</script>

<li>
  <strong>O que a máquina entendeu</strong>: a gravação de voz da prática vai para o Groq (Whisper), com a sua chave, para virar texto. Só depois de você aceitar o aviso na primeira vez; a frase esperada não vai junto.
  {#if ligado}
    <br /><button class="botao desligar" onclick={() => { desligarEnvio(); ligado = false; }}>Desligar o envio</button>
  {:else}
    <span class="estado">Desligado: o app pergunta antes de enviar.</span>
  {/if}
</li>

<style>
  .desligar { font-size: var(--t-1); margin-top: var(--e1); padding: 6px 12px; }
  .estado { display: block; margin-top: 4px; font-size: 14px; }
</style>
