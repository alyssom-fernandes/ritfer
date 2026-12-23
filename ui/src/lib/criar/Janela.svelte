<!-- A janela de criar: no celular, uma folha de quase a tela toda; no computador, larga, para o que se escreve e o cartão
     ficarem lado a lado. Fecha como lib/Folha.svelte: Esc, fora, puxão no topo e o voltar do sistema.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { camada } from "../voltar";
  let { titulo, onfechar, podeFechar, topo, children, rodape }: {
    titulo: string; onfechar: () => void;
    /** falso segura a janela; no voltar do sistema (`porVoltar`) quem guarda rascunho deixa fechar */
    podeFechar: (porVoltar: boolean) => boolean;
    topo: Snippet<[() => void]>; children: Snippet; rodape?: Snippet;
  } = $props();
  let caixa: HTMLDialogElement;
  onMount(() => {
    caixa.showModal();
    const soltar = camada(() => { if (!podeFechar(true)) return false; caixa.close(); });
    return () => { soltar(); if (caixa?.open) caixa.close(); };
  });
  const fechar = () => { if (!podeFechar(false)) { puxado = 0; return; } caixa.close(); };
  let inicio = 0, puxando = false, puxado = $state(0);
  function pegar(e: PointerEvent) {
    if (e.pointerType === "mouse" || (e.target as Element).closest("button")) return;
    inicio = e.clientY; puxando = true; (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function soltar() { if (!puxando) return; puxando = false; if (puxado > 90) fechar(); else puxado = 0; }
  // o clique que começa dentro (selecionar um texto) e termina fora não fecha
  let desceuFora = false;
</script>

<dialog bind:this={caixa} class="janela" aria-label={titulo} onclose={(e) => { if (e.target === caixa) onfechar(); }}
  oncancel={(e) => { if (e.target !== caixa) return; e.preventDefault(); fechar(); }}
  onpointerdown={(e) => (desceuFora = e.target === caixa)} onclick={(e) => { if (e.target === caixa && desceuFora) fechar(); }} style:translate={puxado ? `0 ${puxado}px` : undefined}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <header onpointerdown={pegar} onpointermove={(e) => { if (puxando) puxado = Math.max(0, e.clientY - inicio); }} onpointerup={soltar} onpointercancel={soltar}>{@render topo(fechar)}</header>
  <div class="corpo">{@render children()}</div>
  {#if rodape}<footer>{@render rodape()}</footer>{/if}
</dialog>

<style>
  .janela { position: fixed; inset: auto 0 0; width: 100%; max-width: 640px; height: 94dvh; max-height: 94dvh; margin: 0 auto; padding: 0; border: 0; border-radius: 22px 22px 0 0; color: var(--tinta); background: var(--folha); overflow: hidden; }
  .janela[open] { display: flex; flex-direction: column; animation: sobe 240ms var(--mola); }
  .janela::backdrop { background: var(--veu); animation: veu 200ms; }
  @keyframes sobe { from { transform: translateY(60px); opacity: 0; } }
  @keyframes veu { from { opacity: 0; } }
  header { flex: none; position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 70px; padding: 18px 14px 6px 10px; touch-action: none; }
  header::before { content: ""; position: absolute; top: 8px; left: 50%; width: 38px; height: 4px; margin-left: -19px; border-radius: 2px; background: var(--campo); }
  .corpo { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  footer { flex: none; }
  @media (min-width: 45em) { .janela { inset: 0; margin: auto; height: min(760px, 100dvh - 48px); max-height: none; border-radius: 22px; } header { min-height: 64px; padding: 12px 16px 4px; touch-action: auto; } header::before { display: none; } }
  @media (min-width: 68.75em) { .janela { width: min(1240px, 100vw - 72px); max-width: none; height: min(800px, 100dvh - 56px); } header { min-height: 68px; padding: 12px 18px 10px 26px; border-bottom: 1px solid var(--linha); } }
  @media (min-width: 120em) { .janela { width: 1420px; height: min(900px, 100dvh - 90px); } }
  @media (prefers-reduced-motion: reduce) { .janela[open], .janela::backdrop { animation: none; } }
</style>
