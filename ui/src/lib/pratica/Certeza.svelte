<!--
  "Tenho certeza": confiança antes da resposta, opcional (tecla C). Errar com certeza é o erro
  que mais vale rever; o resumo da rodada mostra quantas certezas bateram.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { certeza = $bindable(false), travado = false }: { certeza?: boolean; travado?: boolean } = $props();
  function tecla(e: KeyboardEvent) {
    if (travado || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === "c" || e.key === "C") && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); certeza = !certeza; }
  }
</script>

<svelte:window onkeydown={tecla} />
<button class="certeza" aria-pressed={certeza} disabled={travado} onclick={() => (certeza = !certeza)}
  title="Marque antes de responder quando tiver certeza (tecla C). Errar com certeza mostra o que mais vale rever.">{certeza ? "✓ Tenho certeza" : "Tenho certeza"}</button>

<style>
  .certeza { justify-self: start; align-self: start; font: inherit; font-size: var(--t-1); font-weight: 600; border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); border-radius: 999px; padding: 6px 14px; min-height: 36px; cursor: pointer; }
  .certeza[aria-pressed="true"] { background: var(--marca); border-color: var(--marca); color: var(--marca-tinta); }
  .certeza:disabled { cursor: default; }
</style>
