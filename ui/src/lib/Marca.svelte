<!-- A marca: a linha do ritmo em miniatura (três batidas, a pausa e o ponto de hoje), a mesma
     forma do ícone do app (casca/tauri/icone.svg), sem o ladrilho. -->
<script lang="ts">
  let { tamanho = 22 }: { tamanho?: number } = $props();
</script>

<svg width={Math.round(tamanho * 1.4)} height={tamanho} viewBox="6 14 56 40" aria-hidden="true">
  <rect x="8" y="28" width="8" height="20" rx="4" fill="currentColor" />
  <rect x="20" y="16" width="8" height="32" rx="4" fill="currentColor" />
  <rect x="32" y="32" width="8" height="16" rx="4" fill="currentColor" />
  <rect x="44" y="44" width="4" height="4" rx="2" fill="var(--ritmo)" opacity="0.7" />
  <circle cx="54" cy="46" r="6" fill="var(--ritmo)" />
</svg>
