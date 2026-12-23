<!-- Uma pergunta curta antes do que não volta fácil. O Esc, o toque fora e o voltar do sistema valem
     como "não". O foco nunca começa no botão que apaga (.v-perigo): Enter sem querer não exclui. -->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { camada } from "./voltar";
  let { titulo, onfechar, children }: { titulo: string; onfechar: () => void; children: Snippet } = $props();
  let caixa: HTMLDialogElement;
  onMount(() => {
    caixa.showModal();
    (caixa.querySelector<HTMLElement>("[data-foco]") ?? caixa.querySelector<HTMLElement>(":is(button, input, select, textarea):not(.v-perigo):not(:disabled)"))?.focus();
    const soltar = camada(() => caixa.close());
    return () => { soltar(); if (caixa?.open) caixa.close(); };
  });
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
  h2 { margin: 0 0 10px; font-size: 1.4375rem; line-height: 1.15; font-weight: 750; font-stretch: 110%; letter-spacing: -0.015em; text-wrap: balance; }
  .dentro :global(p) { margin: 0 0 22px; color: var(--grafite); text-wrap: pretty; }
</style>
