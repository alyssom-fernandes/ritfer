<!-- Ritfer: uma frase da língua estudada, em qualquer escrita. As palavras podem ser tocáveis, a leitura fica em
     cima dos kanji, e a quebra de linha nunca separa a pontuação, a partícula ou o "J'" da palavra. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { LINGUAS } from "./linguas";
  import { tokensDe, type ApoioLingua } from "./conteudo";
  import { grupos, pedaco, vaos, type Token } from "./texto";
  import Leitura from "./Leitura.svelte";
  import { letrasJa } from "./letrasJa.svelte";

  let { a, t, de, furigana = true, tocar, classe, descreve }: {
    a: ApoioLingua; t: string; /** a frase de onde `t` saiu: o corte e a leitura são os de lá */ de?: string; furigana?: boolean;
    /** com ela, cada palavra vira um botão; `n` é a posição da palavra na frase */
    tocar?: (k: Token, n: number, botao: HTMLElement) => void;
    /** a classe de cada palavra (nova, em estudo, a escolhida) */
    classe?: (k: Token, n: number) => string;
    /** o id do texto que o leitor de tela junta à palavra */
    descreve?: (k: Token) => string | undefined;
  } = $props();
  $effect(() => { if (a.l === "ja") void letrasJa.carregar(); });
  const partes = $derived.by(() => {
    let n = 0, m = 0;
    const ts = (de && a.l === "ja" && pedaco(tokensDe(a, de), t)) || tokensDe(a, t), gs = grupos(a.l, a.l === "ja" ? ts.map(letrasJa.emCima) : ts), espaco = furigana ? vaos(gs.flat()) : [];
    return gs.map((g) => ({ g: g.map((k) => ({ k, vao: espaco[m++], n: k.palavra ? n++ : -1 })), solto: g.length === 1 && g[0].t === " ", longa: g.reduce((s, k) => s + k.t.length, 0) > (a.l === "ja" ? 12 : 24) }));
  });
</script>

<span class="tl" class:lida={furigana && partes.some((p) => p.g.some((x) => x.k.leitura))} lang={LINGUAS[a.l].tag}>{#each partes as p, i (i)}{#if p.solto}{" "}{:else}<span class="g" class:longa={p.longa}>{#each p.g as { k, n, vao } (k)}{#if k.palavra && tocar}<button type="button" class="palavra {classe?.(k, n) ?? ''}" aria-describedby={descreve?.(k)} onclick={(e) => tocar(k, n, e.currentTarget)}><Leitura {k} {furigana} {vao} /></button>{:else if k.palavra && classe}<span class={classe(k, n)}><Leitura {k} {furigana} {vao} /></span>{:else}<Leitura {k} {furigana} {vao} />{/if}{/each}</span>{/if}{/each}</span>

<style>
  /* a leitura mora no vão de cima: sem ele, cai sobre a linha anterior. Onde a linha já é mais alta, vale a de lá */
  .lida { line-height: var(--linha-lida, 1.9); }
  .g { white-space: nowrap; }
  /* composto alemão ou frase sem espaço, maior que a linha do celular: parte com hífen onde a língua deixa */
  .longa, .longa button { white-space: normal; overflow-wrap: anywhere; hyphens: auto; }
  button { appearance: none; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-align: inherit; line-height: inherit; cursor: pointer; max-width: 100%; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
</style>
