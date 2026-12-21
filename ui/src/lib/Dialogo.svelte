<!-- Uma pergunta curta antes do que não volta fácil. O Esc e o toque fora valem como "não". -->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  let { titulo, onfechar, children }: { titulo: string; onfechar: () => void; children: Snippet } = $props();
  let caixa: HTMLDialogElement;
  onMount(() => { caixa.showModal(); return () => { if (caixa?.open) caixa.close(); }; });
</script>

<dialog bind:this={caixa} aria-label={titulo} onclose={onfechar} onclick={(e) => { if (e.target === caixa) caixa.close(); }}>
  <div class="dentro"><h2>{titulo}</h2>{@render children()}</div>
</dialog>

<style>
  dialog { width: min(350px, calc(100% - 32px)); max-height: 88dvh; margin: auto; padding: 0; border: 0; border-radius: 22px; background: var(--folha); color: var(--tinta); }
  dialog[open] { animation: chega 180ms var(--mola); }
  dialog::backdrop { background: var(--veu); }
  @keyframes chega { from { transform: scale(0.96); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { dialog[open] { animation: none; } }
  .dentro { padding: 26px 24px 20px; }
  h2 { margin: 0 0 10px; font-size: 23px; line-height: 1.15; font-weight: 750; font-stretch: 110%; letter-spacing: -0.015em; text-wrap: balance; }
  .dentro :global(p) { margin: 0 0 22px; color: var(--grafite); text-wrap: pretty; }
</style>
