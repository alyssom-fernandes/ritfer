<!-- A marca: um metrônomo (corpo em tinta, pêndulo e peso no vermelhão da marca), a mesma
     forma do ícone do app (casca/tauri/icone.svg), sem o ladrilho. Em quem prefere menos
     movimento, o pêndulo fica parado; nos outros, ele dá uma batida ao abrir. -->
<script lang="ts">
  let { tamanho = 22 }: { tamanho?: number } = $props();
</script>

<svg width={tamanho} height={tamanho} viewBox="12 9 40 46" aria-hidden="true" class="marca-ritfer">
  <path d="M25 11h14l11 42H14z" fill="currentColor" />
  <g class="pendulo">
    <path d="M32 47 42 18" stroke="var(--marca)" stroke-width="4.5" stroke-linecap="round" />
    <circle cx="38.6" cy="28" r="6" fill="var(--marca)" stroke="currentColor" stroke-width="1.5" />
  </g>
</svg>

<style>
  .pendulo { transform-origin: 32px 47px; }
  @media (prefers-reduced-motion: no-preference) {
    .pendulo { animation: batida 900ms cubic-bezier(0.45, 0, 0.25, 1) 1 both; }
    @keyframes batida {
      0% { transform: rotate(0deg); }
      35% { transform: rotate(-38deg); }
      70% { transform: rotate(4deg); }
      100% { transform: rotate(0deg); }
    }
  }
</style>
