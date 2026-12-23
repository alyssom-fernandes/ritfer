<!--
  A folha: sobe de baixo no celular e vira uma janela no computador. Para a ação do momento; fluxo
  comprido é página, e o que não volta fácil é diálogo. É um <dialog> modal: o Esc fecha, o foco
  fica preso dentro e volta para onde estava. No toque, puxar o topo para baixo também fecha, e o
  voltar do navegador ou do sistema também (lib/voltar.ts).
  O foco começa em quem tiver `data-foco` (a ação principal, nunca a que apaga); sem ninguém, no Fechar.
-->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Icone from "./Icone.svelte";
  import { camada } from "./voltar";

  let { titulo, onfechar, children, rodape, topo, podeFechar, onvoltar, alta = false, larga = false }: {
    titulo: string;
    onfechar: () => void;
    children: Snippet;
    rodape?: Snippet;
    /** o que vai no lugar do título e do fechar (formulários: Cancelar, título, Salvar) */
    topo?: Snippet<[() => void]>;
    /** antes de fechar por Esc, toque fora, puxão ou pelo voltar do sistema (`porVoltar`): falso
     *  segura a folha aberta. No voltar, quem guarda rascunho deixa fechar sem perguntar */
    podeFechar?: (porVoltar: boolean) => boolean;
    /** a folha tem uma etapa antes desta: mostra o voltar ao lado do título */
    onvoltar?: () => void;
    /** quase a tela toda no celular (formulários) */
    alta?: boolean;
    /** no computador, uma janela larga, com a mesma altura em todas as etapas */
    larga?: boolean;
  } = $props();

  let caixa: HTMLDialogElement;
  onMount(() => {
    caixa.showModal();
    caixa.querySelector<HTMLElement>("[data-foco]")?.focus();
    const soltar = camada(() => {
      if (podeFechar && !podeFechar(true)) return false;
      caixa.close();
    });
    return () => { soltar(); if (caixa?.open) caixa.close(); };
  });

  const fechar = () => { if (podeFechar && !podeFechar(false)) { puxado = 0; return; } caixa.close(); };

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
    if (puxado > 90) fechar();
    else puxado = 0;
  }
</script>

<dialog bind:this={caixa} class="folha" class:alta class:larga aria-label={titulo} onclose={onfechar}
  oncancel={(e) => { if (e.target !== caixa) return; e.preventDefault(); fechar(); }}
  onclick={(e) => { if (e.target === caixa) fechar(); }} style:translate={puxado ? `0 ${puxado}px` : undefined}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="cabeca" onpointerdown={pegar} onpointermove={puxar} onpointerup={soltar} onpointercancel={soltar}>
    {#if topo}{@render topo(fechar)}{:else}
      {#if onvoltar}<button class="fecha volta" onclick={onvoltar} aria-label="Voltar"><Icone nome="voltar" tamanho={22} /></button>{/if}
      <h2>{titulo}</h2>
      <button class="fecha" onclick={fechar} aria-label="Fechar"><Icone nome="fechar" tamanho={22} /></button>
    {/if}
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
  .volta { margin: 0 -4px 0 -14px; }
  .fecha { flex: none; width: 46px; height: 46px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  /* o topo dos formulários: três partes, o título no meio */
  .cabeca :global(.texto), .cabeca :global(.acima) { min-height: 44px; border: 0; font: inherit; font-size: 1rem; cursor: pointer; }
  .cabeca :global(.texto) { padding: 0 8px 0 0; background: none; color: var(--grafite); font-weight: 620; }
  .cabeca :global(.acima) { margin-right: 14px; padding: 0 16px; border-radius: 12px; background: var(--marca); color: var(--marca-tinta); font-weight: 720; }
  .cabeca :global(.acima:disabled) { background: var(--superficie-2); color: var(--nevoa); cursor: default; }
  .cabeca :global(h2) { flex: 1; margin: 0; font-size: 1.25rem; font-weight: 730; line-height: 1.2; }
  .cabeca :global(.texto + h2) { text-align: center; font-size: 1.125rem; }
  .miolo { flex: 1; min-height: 0; overflow: auto; padding: 4px 22px 22px; overscroll-behavior: contain; }
  .miolo:last-child { padding-bottom: calc(22px + env(safe-area-inset-bottom)); }
  .rodape { flex: none; display: grid; gap: 4px; padding: 12px 22px calc(16px + env(safe-area-inset-bottom)); }
  /* a lista de ações dentro da folha */
  .miolo :global(.acoes-lista) { list-style: none; margin: 0; padding: 0; }
  .miolo :global(.acoes-lista button) { width: 100%; min-height: 62px; display: flex; align-items: center; gap: 16px; padding: 8px 0; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font-size: 1rem; font-weight: 620; text-align: left; cursor: pointer; }
  .miolo :global(.acoes-lista li:last-child button) { border: 0; }
  .miolo :global(.acoes-lista button:disabled) { color: var(--nevoa); cursor: default; }
  .miolo :global(.acoes-lista .icone) { color: var(--grafite); }
  .miolo :global(.acoes-lista em) { display: block; font-style: normal; font-weight: 500; font-size: 0.875rem; color: var(--grafite); }
  .miolo :global(.acoes-lista kbd) { margin-left: auto; }
  .miolo :global(.acoes-lista .perigo), .miolo :global(.acoes-lista .perigo .icone) { color: var(--erro); }
  @media (min-width: 45em) {
    .folha, .alta { inset: 0; margin: auto; height: fit-content; max-width: 520px; max-height: 86dvh; border-radius: 22px; }
    .larga { width: calc(100% - 64px); max-width: 1120px; height: min(86dvh, 780px); max-height: none; }
    .cabeca { min-height: 60px; padding-top: 12px; touch-action: auto; }
    .cabeca::before { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .folha[open], .folha::backdrop { animation: none; } }
</style>
