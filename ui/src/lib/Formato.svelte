<!-- Os botões de formato de um campo (CampoRico), na linha do rótulo dele. Negrito, itálico e lista ficam sempre à mão;
     código, fórmula, imagem e som também, quando a linha tem largura, e num "Pôr" quando não tem. A lacuna fica na ponta
     e não troca de lugar: num cartão de lacunas, ou onde ela pode transformar o cartão em um (`onlacuna`). -->
<script lang="ts">
  import type CampoRico from "./CampoRico.svelte";
  import MenuContexto, { type Acao } from "./MenuContexto.svelte";
  let { campo, valor, lacunas = false, onlacuna }: {
    campo?: ReturnType<typeof CampoRico>; valor: string; lacunas?: boolean;
    /** antes de marcar a primeira lacuna de um cartão que ainda não é de lacunas */
    onlacuna?: () => void;
  } = $props();
  // o foco fica no campo: o botão age sobre o trecho escolhido nele
  const segurar = (e: Event) => e.preventDefault();
  let menu = $state<{ x: number; y: number } | null>(null);
  const POR: Acao[] = [
    { nome: "Lista", icone: "lista", fazer: () => campo?.lista() },
    { nome: "Imagem", icone: "imagem", fazer: () => campo?.imagem() },
    { nome: "Som", icone: "som", fazer: () => campo?.som() },
    { nome: "Fórmula", icone: "mais", fazer: () => campo?.formula() },
    { nome: "Código", icone: "lapis", fazer: () => campo?.codigo() },
  ];
  function abrir(e: MouseEvent & { currentTarget: HTMLElement }) {
    const r = e.currentTarget.getBoundingClientRect();
    menu = { x: r.right - 216, y: r.bottom + 4 };
  }
</script>

<span class="linha"><span class="formato">
  <button type="button" onpointerdown={segurar} onclick={() => campo?.negrito()} aria-label="Negrito" title="Negrito (Ctrl+B)"><b>N</b></button>
  <button type="button" onpointerdown={segurar} onclick={() => campo?.italico()} aria-label="Itálico" title="Itálico (Ctrl+I)"><i>I</i></button>
  <button type="button" class="lista" onpointerdown={segurar} onclick={() => campo?.lista()} aria-label="Lista" title="Lista">
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M8 5h9M8 10h9M8 15h9M3 5h.01M3 10h.01M3 15h.01" /></svg></button>
  <button type="button" class="largo" onpointerdown={segurar} onclick={() => campo?.codigo()} aria-label="Código" title="Código">
    <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="m7 5.5-4.5 4.5L7 14.5M13 5.5l4.5 4.5-4.5 4.5" /></svg></button>
  <button type="button" class="largo" onpointerdown={segurar} onclick={() => campo?.formula()} aria-label="Fórmula" title="Fórmula">
    <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M2.5 11h2.2l2.5 5L10 4h7.5M11.5 9l5 6M16.5 9l-5 6" /></svg></button>
  <button type="button" class="largo" onpointerdown={segurar} onclick={() => campo?.imagem()} aria-label="Imagem" title="Imagem (ou cole uma)">
    <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><path d="m3 14 4-4 3.5 3.5L13 11l4 3.5M12.8 7.3h.01" /></svg></button>
  <button type="button" class="largo" onpointerdown={segurar} onclick={() => campo?.som()} aria-label="Som" title="Som: gravar ou arquivo">
    <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><rect x="7.2" y="2.5" width="5.6" height="9.5" rx="2.8" /><path d="M4 9.5a6 6 0 0 0 12 0M10 15.5v2.5" /></svg></button>
  <button type="button" class="estreito" onpointerdown={segurar} onclick={abrir} aria-label="Pôr lista, imagem, som, fórmula ou código" aria-haspopup="menu" title="Pôr no cartão">
    <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg></button>
  {#if lacunas || onlacuna}
    {#if lacunas && /\{\{c\d+::/.test(valor)}<button type="button" class="borda" onpointerdown={segurar} onclick={() => campo?.lacuna(true)} title="Lacuna que some junto da última (Ctrl+Shift+Alt+C)">Junto da última</button>{/if}
    <button type="button" class="borda" onpointerdown={segurar} onclick={() => { if (!lacunas) onlacuna?.(); campo?.lacuna(); }} title="Nova lacuna (Ctrl+Shift+C)">Lacuna</button>
  {/if}
</span></span>
{#if menu}<MenuContexto x={menu.x} y={menu.y} itens={POR} rotulo="Pôr no cartão" onfechar={() => (menu = null)} />{/if}

<style>
  .linha { flex: 1; min-width: 0; container-type: inline-size; }
  .formato { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0 2px; margin: -10px 0 -6px; }
  /* com os botões da lacuna são duas linhas no celular: o texto não encosta neles */
  .formato:has(.borda + .borda) { margin-bottom: 6px; }
  .formato button { min-width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; font-size: 1rem; font-weight: 640; cursor: pointer; }
  .formato svg { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .formato b { font-weight: 820; }
  .formato i { font-family: Georgia, serif; font-size: 1.0625rem; }
  .formato .borda { padding: 0 11px; margin-left: 4px; border: 1.5px solid color-mix(in srgb, currentColor 50%, transparent); font-size: 0.875rem; font-weight: 700; }
  .formato .largo { display: none; }
  /* numa linha só no celular: com a lacuna ali, a lista vai para o "+" */
  @container (max-width: 270px) { .formato:has(.borda) .lista { display: none; } }
  @container (max-width: 185px) { .formato .lista { display: none; } }
  @container (min-width: 430px) { .formato .largo { display: grid; } .formato .estreito { display: none; } }
  @media (hover: hover) { .formato button:hover { background: color-mix(in srgb, currentColor 12%, transparent); } }
  /* com mouse, os botões se juntam: a linha é uma barra só */
  @media (hover: hover) and (pointer: fine) and (min-width: 68.75em) { .formato button { min-width: 36px; min-height: 36px; border-radius: 8px; } .formato { margin: -6px 0 -2px; } }
</style>
