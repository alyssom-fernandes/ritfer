<!-- O que estava escrito voltou (lib/rascunho.ts): diz isso, com como jogar fora. -->
<script lang="ts">
  let { ondescartar, texto = "Você tinha começado a escrever." }: { ondescartar: () => void; texto?: string } = $props();
</script>

<p class="rascunho" role="status"><span>{texto}</span> <button type="button" class="v-elo" onclick={ondescartar}>Descartar</button></p>

<style>
  .rascunho { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 14px; margin: 0 0 10px; font-size: 0.9375rem; color: var(--grafite); }
</style>
