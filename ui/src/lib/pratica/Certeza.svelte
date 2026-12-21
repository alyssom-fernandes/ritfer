<!--
  "Tenho certeza": confiança antes da resposta, opcional (tecla C). Errar com certeza é o erro
  que mais vale rever; o resumo da rodada mostra quantas certezas bateram.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { certeza = $bindable(false), travado = false, semTecla = false }: { certeza?: boolean; travado?: boolean; semTecla?: boolean } = $props();
  function tecla(e: KeyboardEvent) {
    if (travado || semTecla || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === "c" || e.key === "C") && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); certeza = !certeza; }
  }
</script>

<svelte:window onkeydown={tecla} />
<button class="certeza" role="switch" aria-checked={certeza} disabled={travado} onclick={() => (certeza = !certeza)}
  title="Marque antes de responder quando tiver certeza (tecla C). Errar com certeza mostra o que mais vale rever."><i class="v-marca"></i>Tenho certeza</button>

<style>
  .certeza { justify-self: center; min-height: 48px; padding: 0 14px; display: inline-flex; align-items: center; gap: 10px; border: 0; background: none; color: var(--grafite); font: inherit; font-size: 16px; font-weight: 640; cursor: pointer; }
  .certeza[aria-checked="true"] { color: var(--tinta); }
</style>
