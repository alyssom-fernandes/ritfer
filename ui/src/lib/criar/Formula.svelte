<!-- Uma fórmula no cartão, sem precisar saber LaTeX: os botões põem o molde, com o cursor na primeira lacuna dele, e o
     desenho aparece embaixo enquanto se escreve. Grava \( … \) ou, em linha própria, \[ … \], que o Anki entende.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import Dialogo from "../Dialogo.svelte";
  import { comFormulas } from "../formulas";
  let { cru = "", onpronto, onfechar }: { cru?: string; onpronto: (cru: string) => void; onfechar: () => void } = $props();
  // svelte-ignore state_referenced_locally
  const de = cru.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  let tex = $state(de.slice(2, -2).trim());
  let bloco = $state(de.startsWith("\\["));
  let campo = $state<HTMLTextAreaElement>();
  let desenho = $state(""), ruim = $state(false);

  // "·" marca onde o cursor cai
  const MOLDES: [string, string, string][] = [
    ["a⁄b", "Fração", "\\frac{·}{}"], ["x²", "Potência", "^{·}"], ["x₁", "Índice", "_{·}"], ["√", "Raiz", "\\sqrt{·}"],
    ["×", "Vezes", "\\times "], ["±", "Mais ou menos", "\\pm "], ["≤", "Menor ou igual", "\\leq "], ["≥", "Maior ou igual", "\\geq "], ["≠", "Diferente", "\\neq "],
    ["π", "Pi", "\\pi "], ["Δ", "Delta", "\\Delta "], ["→", "Seta", "\\to "], ["∑", "Soma", "\\sum_{·}^{}"], ["∫", "Integral", "\\int_{·}^{}"], ["H₂O", "Fórmula química", "\\ce{·}"],
  ];
  function por(molde: string) {
    if (!campo) return;
    const { selectionStart: a, selectionEnd: b } = campo, dentro = tex.slice(a, b);
    const m = molde.replace("·", dentro), em = molde.indexOf("·");
    tex = tex.slice(0, a) + m + tex.slice(b);
    // com um trecho escolhido, ele já preencheu o primeiro lugar: o cursor vai para o seguinte
    const vazio = m.indexOf("{}"), cursor = a + (em < 0 ? m.length : dentro ? (vazio >= 0 ? vazio + 1 : m.length) : em);
    requestAnimationFrame(() => { campo?.focus(); campo?.setSelectionRange(cursor, cursor); });
  }
  // "}}" fecharia uma lacuna antes da hora: com espaço, a fórmula é a mesma
  const pronta = $derived.by(() => {
    const t = tex.trim().replace(/\}(?=\})/g, "} ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s*\n\s*/g, " ");
    return t ? (bloco ? `\\[${t}\\]` : `\\(${t}\\)`) : "";
  });
  $effect(() => {
    const p = pronta;
    let vale = true;
    const relogio = setTimeout(() => {
      if (!p) { desenho = ""; ruim = false; return; }
      void comFormulas(p).then((h) => { if (vale) { ruim = h.includes("ritfer-formula-crua"); if (!ruim) desenho = h; } });
    }, 90);
    return () => { vale = false; clearTimeout(relogio); };
  });
  const usar = () => { if (pronta && !ruim) onpronto(pronta); };
</script>

<Dialogo titulo="Fórmula" {onfechar}>
  <div class="moldes" role="group" aria-label="Pôr na fórmula">
    {#each MOLDES as [sinal, nome, molde] (nome)}<button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => por(molde)} aria-label={nome} title={nome}>{sinal}</button>{/each}
  </div>
  <!-- svelte-ignore a11y_autofocus -->
  <textarea bind:this={campo} bind:value={tex} data-foco rows="2" aria-label="Fórmula em LaTeX" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="E = mc^2"
    onkeydown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); usar(); } }}></textarea>
  <div class="desenho" class:ruim aria-live="polite">{#if desenho}{@html desenho}{/if}</div>
  {#if ruim}<p class="falta">Falta fechar alguma parte.</p>{/if}
  <button type="button" class="v-op" role="switch" aria-checked={bloco} onclick={() => (bloco = !bloco)}><span>Em linha própria</span><i class="v-chave"></i></button>
  <button type="button" class="v-grande" disabled={!pronta || ruim} onclick={usar}>Pôr no cartão</button>
  <button type="button" class="v-quieto" onclick={onfechar}>Cancelar</button>
</Dialogo>

<style>
  .moldes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin: 4px 0 12px; }
  .moldes button { min-height: 44px; border: 0; border-radius: 10px; background: var(--superficie-2); color: var(--tinta); font-size: 1.0625rem; font-weight: 620; cursor: pointer; }
  @media (hover: hover) { .moldes button:hover { background: color-mix(in srgb, var(--tinta) 14%, var(--superficie-2)); } }
  textarea { width: 100%; padding: 12px 14px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); color: var(--tinta); font: 500 1rem/1.45 ui-monospace, Consolas, monospace; resize: none; }
  textarea:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; }
  .desenho { min-height: 76px; display: grid; place-items: center; overflow: auto; padding: 12px 0; font-size: 1.4375rem; transition: opacity 140ms; }
  .desenho :global(svg) { max-width: 100%; }
  .ruim { opacity: 0.35; }
  .falta { margin: -4px 0 8px !important; font-size: 0.90625rem; text-align: center; }
  .v-op { margin-bottom: 14px; }
</style>
