<!-- Ritfer: uma palavra do texto, com a leitura em kana em cima dos kanji (furigana) quando há.
     A leitura fica fora da seleção e da cópia: quem copia leva o texto como ele é. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { EM_LATINAS, vaos, type Token } from "./texto";
  /** `vao`: o espaço de cada pedaço, calculado com a frase inteira (texto.ts, vaos) */
  let { k, furigana = true, vao }: { k: Token; furigana?: boolean; vao?: [number, number][] } = $props();
  const meus = $derived(vao ?? vaos([k])[0]);
</script>

{#if k.leitura && furigana}{#each k.leitura as [base, leitura], i (i)}{#if leitura}<span class="kanji" style:margin-inline="{meus[i][0]}em {meus[i][1]}em">{base}<span class="leitura" class:latina={EM_LATINAS.test(leitura)} aria-hidden="true">{leitura}</span></span>{:else}{base}{/if}{/each}{:else}{k.t}{/if}

<style>
  /* Sem <ruby>: cada navegador o monta do seu jeito, e no Safari a leitura empurrava as linhas ou caía do lugar.
     A caixa do kanji tem a altura da letra, e a leitura fica encostada em cima dela, fora do fluxo da linha.
     O leitor de tela diz só o kanji, que a voz japonesa já lê: com a leitura junto, ele diria tudo duas vezes. */
  .kanji { display: inline-block; position: relative; line-height: 1; white-space: nowrap; }
  .leitura { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); display: block; white-space: nowrap; font-size: 0.5em; font-weight: 500; line-height: 1.15; letter-spacing: 0; color: var(--texto-2, currentColor); user-select: none; -webkit-user-select: none; }
  /* letras latinas são mais baixas que kana: um pouco maiores para se lerem igual (texto.ts, vaos) */
  .latina { font-size: 0.58em; line-height: 1; }
</style>
