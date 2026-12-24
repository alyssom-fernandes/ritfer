<!-- Ritfer: embaixo do campo onde se escreve em japonês, o que foi digitado em letras latinas aparece em kana. Quem não
     tem teclado japonês responde assim mesmo; quem tem não vê nada aqui. O campo não é tocado: mudar o texto no meio da
     composição do teclado do Android come letras. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import type { IdLingua } from "./linguas";
  import { paraKana, temLatina } from "./romaji";
  let { l, t }: { l: IdLingua; t: string } = $props();
</script>

{#if l === "ja" && (!t.trim() || temLatina(t))}
  <p class="em-kana" class:dica={!t.trim()}>{#if t.trim()}<span lang="ja">{paraKana(t, false).replace(/ /g, "")}</span>{:else}Sem teclado japonês, escreva com letras latinas: <b>arigatou</b> vira <span lang="ja">ありがとう</span>.{/if}</p>
{/if}

<style>
  .em-kana { margin: 0; min-height: 1.75rem; font-size: 1.1875rem; line-height: 1.75rem; font-weight: 640; overflow-wrap: anywhere; }
  .dica { font-size: 0.9375rem; font-weight: 500; line-height: 1.4; color: var(--grafite); }
  .dica b { font-weight: 680; }
</style>
