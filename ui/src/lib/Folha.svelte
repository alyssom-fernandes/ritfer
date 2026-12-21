<!--
  A folha: sobe de baixo no celular e vira uma janela no computador. Para a ação do momento; fluxo
  comprido é página, e o que não volta fácil é diálogo. É um <dialog> modal: o Esc fecha, o foco
  fica preso dentro e volta para onde estava. No toque, puxar o topo para baixo também fecha.
-->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Icone from "./Icone.svelte";

  let { titulo, onfechar, children, rodape, alta = false }: {
    titulo: string;
    onfechar: () => void;
    children: Snippet;
    rodape?: Snippet;
    /** quase a tela toda no celular (formulários) */
    alta?: boolean;
  } = $props();

  let caixa: HTMLDialogElement;
  onMount(() => {
    caixa.showModal();
    return () => { if (caixa?.open) caixa.close(); };
  });

  let inicio = 0;
  let puxado = $state(0);
  let puxando = false;
  function pegar(e: PointerEvent) {
    if ((e.target as Element).closest("button")) return;
    inicio = e.clientY;
    puxando = true;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function puxar(e: PointerEvent) {
    if (puxando) puxado = Math.max(0, e.clientY - inicio);
  }
  function soltar() {
    if (!puxando) return;
    puxando = false;
    if (puxado > 90) caixa.close();
    else puxado = 0;
  }
</script>

<dialog bind:this={caixa} class="folha" class:alta aria-label={titulo} onclose={onfechar}
  onclick={(e) => { if (e.target === caixa) caixa.close(); }} style:translate={puxado ? `0 ${puxado}px` : undefined}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="cabeca" onpointerdown={pegar} onpointermove={puxar} onpointerup={soltar} onpointercancel={soltar}>
    <h2>{titulo}</h2>
    <button class="fecha" onclick={() => caixa.close()} aria-label="Fechar"><Icone nome="fechar" tamanho={22} /></button>
  </div>
  <div class="miolo">{@render children()}</div>
  {#if rodape}<div class="rodape">{@render rodape()}</div>{/if}
</dialog>

<style>
  .folha { position: fixed; inset: auto 0 0; width: 100%; max-width: 480px; max-height: 88dvh; margin: 0 auto; padding: 0; border: 0; border-radius: 22px 22px 0 0; color: var(--tinta); background: var(--folha); overflow: hidden; }
  .folha[open] { display: flex; flex-direction: column; animation: sobe 240ms var(--mola); }
  .folha::backdrop { background: var(--veu); animation: veu 200ms; }
  .alta { height: 94dvh; max-height: 94dvh; }
  @keyframes sobe { from { transform: translateY(60px); opacity: 0; } }
  @keyframes veu { from { opacity: 0; } }
  .cabeca { flex: none; position: relative; display: flex; align-items: center; gap: var(--e2); min-height: 70px; padding: 18px 8px 6px 22px; touch-action: none; }
  .cabeca::before { content: ""; position: absolute; top: 8px; left: 50%; width: 38px; height: 4px; margin-left: -19px; border-radius: 2px; background: var(--campo); }
  h2 { flex: 1; margin: 0; font-size: 20px; font-weight: 730; line-height: 1.2; }
  .fecha { width: 46px; height: 46px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .miolo { flex: 1; min-height: 0; overflow: auto; padding: 4px 22px 22px; overscroll-behavior: contain; }
  .miolo:last-child { padding-bottom: calc(22px + env(safe-area-inset-bottom)); }
  .rodape { flex: none; display: grid; gap: 4px; padding: 12px 22px calc(16px + env(safe-area-inset-bottom)); }
  /* a lista de ações dentro da folha */
  .miolo :global(.acoes-lista) { list-style: none; margin: 0; padding: 0; }
  .miolo :global(.acoes-lista button) { width: 100%; min-height: 62px; display: flex; align-items: center; gap: 16px; padding: 8px 0; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font-size: 16px; font-weight: 620; text-align: left; cursor: pointer; }
  .miolo :global(.acoes-lista li:last-child button) { border: 0; }
  .miolo :global(.acoes-lista button:disabled) { color: var(--nevoa); cursor: default; }
  .miolo :global(.acoes-lista .icone) { color: var(--grafite); }
  .miolo :global(.acoes-lista em) { display: block; font-style: normal; font-weight: 500; font-size: 14px; color: var(--grafite); }
  .miolo :global(.acoes-lista kbd) { margin-left: auto; }
  .miolo :global(.acoes-lista .perigo), .miolo :global(.acoes-lista .perigo .icone) { color: var(--erro); }
  @media (min-width: 45em) {
    .folha, .alta { inset: 0; margin: auto; height: fit-content; max-width: 520px; max-height: 86dvh; border-radius: 22px; }
    .cabeca { min-height: 60px; padding-top: 12px; touch-action: auto; }
    .cabeca::before { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .folha[open], .folha::backdrop { animation: none; } }
</style>
