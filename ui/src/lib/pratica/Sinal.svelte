<!--
  O sinal de um retorno, no vocabulário do app: a peça cheia, com o visto, é certo; a vazada ainda
  volta. A cor e a frase ao lado dizem o mesmo; nunca só a forma.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { certo }: { certo: boolean } = $props();
</script>

<svg class="sinal" width="18" height="25" viewBox="0 0 18 25" aria-hidden="true">
  <rect x="1.4" y="1.4" width="15.2" height="22.2" rx="4" fill={certo ? "currentColor" : "none"} stroke="currentColor" stroke-width="2.6" />
  {#if certo}<path d="m5 12.800 2.800 2.800L13 9.600" fill="none" stroke="var(--verso)" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" />{/if}
</svg>

<style>
  .sinal { flex: none; display: block; }
</style>
