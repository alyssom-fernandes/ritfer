<!-- Os botões de formato de um campo (CampoRico), na linha do rótulo dele: negrito, itálico, lista e,
     num cartão de lacunas, a lacuna. "Lacuna" fica sempre na ponta: não troca de lugar. -->
<script lang="ts">
  import type CampoRico from "./CampoRico.svelte";
  let { campo, valor, lacunas = false }: { campo?: ReturnType<typeof CampoRico>; valor: string; lacunas?: boolean } = $props();
  // o foco fica no campo: o botão age sobre o trecho escolhido nele
  const segurar = (e: PointerEvent) => e.preventDefault();
</script>

<span class="formato">
  <button type="button" onpointerdown={segurar} onclick={() => campo?.negrito()} aria-label="Negrito" title="Negrito (Ctrl+B)"><b>N</b></button>
  <button type="button" onpointerdown={segurar} onclick={() => campo?.italico()} aria-label="Itálico" title="Itálico (Ctrl+I)"><i>I</i></button>
  <button type="button" onpointerdown={segurar} onclick={() => campo?.lista()} aria-label="Lista" title="Lista">
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 5h9M8 10h9M8 15h9M3 5h.01M3 10h.01M3 15h.01" /></svg></button>
  {#if lacunas}
    {#if /\{\{c\d+::/.test(valor)}<button type="button" class="borda" onpointerdown={segurar} onclick={() => campo?.lacuna(true)} title="Lacuna que some junto da última (Ctrl+Shift+Alt+C)">Junto da última</button>{/if}
    <button type="button" class="borda" onpointerdown={segurar} onclick={() => campo?.lacuna()} title="Nova lacuna (Ctrl+Shift+C)">Lacuna</button>
  {/if}
</span>

<style>
  .formato { flex: 1; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0 2px; margin: -10px 0 -6px; }
  /* com os botões da lacuna são duas linhas no celular: o texto não encosta neles */
  .formato:has(.borda) { margin-bottom: 6px; }
  .formato button { min-width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; font-size: 16px; font-weight: 640; cursor: pointer; }
  .formato b { font-weight: 820; }
  .formato i { font-family: Georgia, serif; font-size: 17px; }
  .formato .borda { padding: 0 11px; margin-left: 4px; border: 1.5px solid color-mix(in srgb, currentColor 50%, transparent); font-size: 14px; font-weight: 700; }
  @media (hover: hover) { .formato button:hover { background: color-mix(in srgb, currentColor 12%, transparent); } }
</style>
