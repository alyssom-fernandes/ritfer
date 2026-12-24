<!--
  Antes da primeira lição de japonês: a pessoa já lê alguma letra? Uma pergunta só, uma vez. A resposta decide que letras a
  lição ensina e se as palavras vêm com letras latinas em cima; dá para mudar em Ajustes, Línguas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { Le } from "../letras";
  import { letrasJa } from "../letrasJa.svelte";
  import { teclado } from "./tela";
  let { seguir }: { seguir: () => void } = $props();
  const OPCOES: { le: Le; t: string; sinais: string }[] = [
    { le: "nada", t: "Ainda não", sinais: "Cada lição ensina algumas" },
    { le: "hiragana", t: "Leio hiragana", sinais: "あ い う え お" },
    { le: "kana", t: "Leio hiragana e katakana", sinais: "あ い う ア イ ウ" },
  ];
  function escolher(le: Le) { letrasJa.dizer(le); seguir(); }
</script>

<svelte:window onkeydown={(e) => teclado(e, { numero: (n) => OPCOES[n] && escolher(OPCOES[n].le) })} />

<div>
  <h2 class="v-pergunta">Você já lê as letras do japonês?</h2>
  <p class="v-apoio">Dá para mudar depois, em Ajustes.</p>
  <ul class="v-linhas">
    {#each OPCOES as o, n (o.le)}<li><button onclick={() => escolher(o.le)}><span>{o.t}<em lang={n ? "ja" : undefined}>{o.sinais}</em></span></button></li>{/each}
  </ul>
</div>

<style>
  .v-apoio { margin: 8px 0 14px; }
</style>
