<!-- Ritfer: uma frase da língua estudada, em qualquer escrita. As palavras podem ser tocáveis, a leitura fica em
     cima dos kanji, e a quebra de linha nunca separa a pontuação, a partícula ou o "J'" da palavra. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { LINGUAS } from "./linguas";
  import { tokensDe, type ApoioLingua } from "./conteudo";
  import { grupos, vaos, type Token } from "./texto";
  import Leitura from "./Leitura.svelte";

  let { a, t, furigana = true, tocar, classe, descreve }: {
    a: ApoioLingua; t: string; furigana?: boolean;
    /** com ela, cada palavra vira um botão; `n` é a posição da palavra na frase */
    tocar?: (k: Token, n: number, botao: HTMLElement) => void;
    /** a classe de cada palavra (nova, em estudo, a escolhida) */
    classe?: (k: Token, n: number) => string;
    /** o id do texto que o leitor de tela junta à palavra */
    descreve?: (k: Token) => string | undefined;
  } = $props();
  const partes = $derived.by(() => {
    let n = 0, m = 0;
    const gs = grupos(a.l, tokensDe(a, t)), espaco = furigana ? vaos(gs.flat()) : [];
    return gs.map((g) => ({ g: g.map((k) => ({ k, vao: espaco[m++], n: k.palavra ? n++ : -1 })), solto: g.length === 1 && g[0].t === " ", longa: g.reduce((s, k) => s + k.t.length, 0) > (a.l === "ja" ? 12 : 24) }));
  });
</script>

<span class="tl" lang={LINGUAS[a.l].tag}>{#each partes as p, i (i)}{#if p.solto}{" "}{:else}<span class="g" class:longa={p.longa}>{#each p.g as { k, n, vao } (k)}{#if k.palavra && tocar}<button type="button" class="palavra {classe?.(k, n) ?? ''}" aria-describedby={descreve?.(k)} onclick={(e) => tocar(k, n, e.currentTarget)}><Leitura {k} {furigana} {vao} /></button>{:else if k.palavra && classe}<span class={classe(k, n)}><Leitura {k} {furigana} {vao} /></span>{:else}<Leitura {k} {furigana} {vao} />{/if}{/each}</span>{/if}{/each}</span>

<style>
  .g { white-space: nowrap; }
  /* composto alemão ou frase sem espaço, maior que a linha do celular: parte com hífen onde a língua deixa */
  .longa, .longa button { white-space: normal; overflow-wrap: anywhere; hyphens: auto; }
  button { appearance: none; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-align: inherit; line-height: inherit; cursor: pointer; max-width: 100%; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
</style>
