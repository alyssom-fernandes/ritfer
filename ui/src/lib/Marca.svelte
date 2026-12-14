<!-- A marca: um compasso de quatro batidas, a última mais alta (o acento). -->
<script lang="ts">
  let { tamanho = 22 }: { tamanho?: number } = $props();
</script>

<svg width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="11" width="3" height="8" rx="1.5" fill="currentColor" opacity="0.35" />
  <rect x="8.5" y="8" width="3" height="11" rx="1.5" fill="currentColor" opacity="0.55" />
  <rect x="14" y="13" width="3" height="6" rx="1.5" fill="currentColor" opacity="0.75" />
  <rect x="19.5" y="4" width="3" height="15" rx="1.5" fill="var(--ritmo)" />
</svg>
